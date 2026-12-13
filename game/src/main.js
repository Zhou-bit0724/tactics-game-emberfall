// main.js — Emberfall Tactics orchestration: screens, input, the player
// phase (select → move → attack / ability / wait), the animated enemy
// phase, effects, and victory/defeat. Rules live in combat/ai/state;
// drawing lives in render.js; panels live in ui.js.

import { TILE, BOARD_W, BOARD_H, CLASSES } from './config.js';
import { MISSIONS } from './maps.js';
import { createBattle, living, log, phaseUpkeep, checkBattleEnd, makeUnit } from './state.js';
import { reachableTiles, pathTo, tilesInRange, terrainAt, unitAt, canReach, key, manhattan } from './pathfinding.js';
import { forecast, resolveAttack, attackTargetsFrom, healTargets, gainXp } from './combat.js';
import { planEnemyActivation, threatTiles } from './ai.js';
import { drawBoard } from './render.js';
import { $, unitCardHTML, forecastHTML, terrainHTML, renderTurnStrip, renderLog,
  showBanner, titleScreenHTML, helpScreenHTML, resultScreenHTML } from './ui.js';
import { ensureAudio, sfx, toggleMute, isMuted } from './audio.js';

const canvas = $('board');
const ctx = canvas.getContext('2d');

let battle = createBattle(MISSIONS[0], 0);
let screen = 'title';            // 'title' | 'battle'
let helpReturn = 'title';
const completed = new Set();
let selected = null;             // selected player unit
let inspect = null;              // unit shown in the sidebar when none selected
let reachable = null;            // Map of move tiles for the selected unit
let mode = 'idle';               // idle | selected | moved | target-attack | target-ability | forecast
let pending = null;              // { defender, opts, ability } awaiting confirmation
let hover = null;                // {x, y} tile under the mouse
let pathPreview = null;
let activeEnemy = null;
let busy = false;                // animations / enemy phase lock input
let dangerOn = false;
let effects = [];
let lastFrame = performance.now();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hoverUnit = () => (hover ? unitAt(battle, hover.x, hover.y) : null);

/* ---------------- effects ---------------- */

function floatText(unit, text, color = '#fff8e6', big = false) {
  effects.push({ kind: 'text', x: unit.x, y: unit.y, text, color, big, t: 0 });
}
function burst(x, y, color = '#ff7a3c') {
  effects.push({ kind: 'burst', x, y, color, t: 0 });
}
async function projectile(from, to, color) {
  effects.push({ kind: 'projectile', fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, color, t: 0 });
  await sleep(340);
}

/** Turn combat events into floating text and sound. */
function playEvents(events) {
  for (const ev of events) {
    if (ev.type === 'hit') { floatText(ev.unit, ev.text, '#ffb09a'); sfx('hit'); }
    if (ev.type === 'crit') { floatText(ev.unit, ev.text, '#ffd23c', true); sfx('crit'); burst(ev.unit.x, ev.unit.y, '#ffd23c'); }
    if (ev.type === 'miss') { floatText(ev.unit, 'MISS', '#bfefff'); sfx('miss'); }
    if (ev.type === 'death') { floatText(ev.unit, ev.text, '#e9d5ff', true); sfx('death'); burst(ev.unit.x, ev.unit.y, '#9b7ac8'); }
  }
}

/* ---------------- screens & mission flow ---------------- */

function showTitle() {
  screen = 'title';
  selected = null; reachable = null; mode = 'idle'; pending = null; activeEnemy = null;
  battle = createBattle(MISSIONS[0], 0);
  $('overlay').innerHTML = titleScreenHTML(MISSIONS, completed);
  refreshUI();
}

function startMission(index) {
  screen = 'battle';
  battle = createBattle(MISSIONS[index], index);
  selected = null; inspect = null; reachable = null; mode = 'idle';
  pending = null; activeEnemy = null; effects = []; dangerOn = false;
  $('overlay').innerHTML = '';
  log(battle, battle.mission.intro, 'note');
  log(battle, battle.mission.objective.text, '');
  showBanner('PLAYER PHASE');
  sfx('turn');
  refreshUI();
}

function finishBattle() {
  const victory = battle.result === 'victory';
  if (victory) completed.add(battle.mission.id);
  sfx(victory ? 'victory' : 'defeat');
  showBanner(victory ? 'VICTORY' : 'DEFEAT', !victory, 1600);
  selected = null; reachable = null; mode = 'idle'; pending = null;
  refreshUI();
  setTimeout(() => {
    $('overlay').innerHTML = resultScreenHTML(battle, battle.missionIndex >= MISSIONS.length - 1);
  }, 1100);
}

function checkEnd() {
  if (checkBattleEnd(battle)) { finishBattle(); return true; }
  return false;
}

/* ---------------- selection & actions ---------------- */

function selectUnit(unit) {
  selected = unit; inspect = null; pending = null;
  mode = unit.moved ? 'moved' : 'selected';
  reachable = unit.moved ? null : reachableTiles(battle, unit);
  sfx('select');
  refreshUI();
}

function deselect() {
  selected = null; reachable = null; mode = 'idle'; pending = null; pathPreview = null;
  refreshUI();
}

async function animateMove(unit, path) {
  if (path.length < 2) return;
  sfx('move');
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const start = performance.now();
    while (performance.now() - start < 150) {
      const t = (performance.now() - start) / 150;
      unit.px = from.x + (to.x - from.x) * t;
      unit.py = from.y + (to.y - from.y) * t;
      await new Promise((r) => requestAnimationFrame(r));
    }
    unit.px = to.x; unit.py = to.y;
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
}

async function moveSelectedTo(tile) {
  const unit = selected;
  const path = pathTo(reachable, tile.x, tile.y);
  unit.movedFrom = { x: unit.x, y: unit.y };
  busy = true; pathPreview = null;
  await animateMove(unit, path);
  unit.moved = true;
  reachable = null; mode = 'moved'; busy = false;
  refreshUI();
}

async function performAttack(attacker, defender, opts = {}) {
  const ranged = manhattan(attacker.x, attacker.y, defender.x, defender.y) > 1;
  if (ranged) { sfx(attacker.cls === 'archer' || attacker.cls === 'spitter' ? 'bow' : 'magic'); await projectile(attacker, defender, attacker.side === 'player' ? '#ffd98a' : '#c89aff'); }
  else sfx('sword');
  const before = defender.hp;
  const events = resolveAttack(battle, attacker, defender, opts);
  playEvents(events);
  if (opts.venom && defender.hp > 0 && defender.hp < before) {
    defender.statuses.poison = 3;
    floatText(defender, 'POISONED', '#a8e85a');
    log(battle, `${defender.name} is poisoned by cinder venom!`, 'bad');
  }
  await sleep(520);
}

async function afterPlayerAction(unit) {
  unit.acted = true;
  selected = null; reachable = null; mode = 'idle'; pending = null;
  refreshUI();
  if (checkEnd()) return;
  if (living(battle, 'player').every((u) => u.acted)) {
    log(battle, 'Every knight has acted — the ash stirs…', 'note');
    refreshUI();
    await sleep(650);
    enemyPhase();
  }
}

async function confirmPending() {
  if (!pending || !selected || busy) return;
  const attacker = selected;
  const { defender, opts, ability } = pending;
  pending = null; busy = true;
  if (ability) attacker.cooldown = CLASSES[attacker.cls].ability.cooldown;
  await performAttack(attacker, defender, opts);
  busy = false;
  afterPlayerAction(attacker);
}

/** Signature abilities. Targeted ones enter a targeting mode first. */
async function useAbility() {
  const unit = selected;
  const ability = CLASSES[unit.cls].ability;
  if (!unit || unit.cooldown > 0 || busy) { sfx('error'); return; }
  if (ability.id === 'aegis') {
    busy = true;
    unit.cooldown = ability.cooldown;
    const shielded = living(battle, 'player')
      .filter((u) => manhattan(u.x, u.y, unit.x, unit.y) <= 1);
    for (const ally of shielded) { ally.statuses.shield = true; floatText(ally, '🛡 AEGIS', '#8fe3c0'); burst(ally.x, ally.y, '#57c46a'); }
    log(battle, `${unit.name} raises the Aegis of Embers over ${shielded.map((u) => u.name).join(', ')}.`, 'good');
    sfx('heal'); gainXp(battle, unit, 10);
    await sleep(550); busy = false;
    afterPlayerAction(unit);
    return;
  }
  mode = 'target-ability';
  refreshUI();
}

async function applyAbilityAt(tile, targetUnit) {
  const unit = selected;
  const ability = CLASSES[unit.cls].ability;
  busy = true;
  if (ability.id === 'mend' && targetUnit && targetUnit.side === 'player') {
    unit.cooldown = ability.cooldown;
    const healed = Math.min(11, targetUnit.maxHp - targetUnit.hp);
    targetUnit.hp += healed;
    targetUnit.statuses.blessed = true;
    floatText(targetUnit, `+${healed} ✚`, '#8fe3c0', true);
    burst(targetUnit.x, targetUnit.y, '#ffd98a');
    log(battle, `${unit.name} mends ${targetUnit.name} for ${healed} HP and blesses their weapon (+2 atk).`, 'good');
    sfx('heal'); gainXp(battle, unit, 16);
    await sleep(550); busy = false;
    afterPlayerAction(unit);
  } else if (ability.id === 'emberfall') {
    unit.cooldown = ability.cooldown;
    sfx('magic');
    await projectile(unit, { x: tile.x, y: tile.y }, '#ff7a3c');
    const area = [{ x: tile.x, y: tile.y }, { x: tile.x + 1, y: tile.y }, { x: tile.x - 1, y: tile.y },
      { x: tile.x, y: tile.y + 1 }, { x: tile.x, y: tile.y - 1 }];
    let hitAny = false;
    for (const spot of area) {
      burst(spot.x, spot.y, '#ff7a3c');
      const victim = unitAt(battle, spot.x, spot.y);
      if (victim && victim.side === 'enemy') {
        hitAny = true;
        victim.hp -= 7; victim.flash = 1; victim.statuses.burn = 3;
        battle.stats.dealt += 7;
        floatText(victim, '−7 🔥', '#ffb09a', true);
        if (victim.hp <= 0) {
          battle.stats.kills++;
          log(battle, `${victim.name} is consumed by Emberfall!`, 'good');
          gainXp(battle, unit, 34);
        }
      }
    }
    log(battle, `${unit.name} calls Emberfall${hitAny ? ' — the ash burns!' : ' on empty ground.'}`, hitAny ? 'good' : 'bad');
    if (hitAny) gainXp(battle, unit, 14);
    await sleep(600); busy = false;
    afterPlayerAction(unit);
  } else if (ability.id === 'smoke') {
    unit.cooldown = ability.cooldown;
    burst(unit.x, unit.y, '#9fb4c0');
    unit.x = tile.x; unit.y = tile.y; unit.px = tile.x; unit.py = tile.y;
    unit.statuses.smoked = true; unit.moved = true;
    burst(tile.x, tile.y, '#9fb4c0');
    floatText(unit, '💨 SMOKE STEP', '#bfefff');
    log(battle, `${unit.name} vanishes in smoke and reappears — still free to strike.`, 'good');
    sfx('move'); gainXp(battle, unit, 8);
    await sleep(420); busy = false;
    mode = 'moved'; reachable = null;
    refreshUI();
  } else {
    busy = false;
  }
}

/* ---------------- enemy phase ---------------- */

async function enemyPhase() {
  if (battle.phase !== 'player' || checkEnd()) return;
  battle.phase = 'enemy';
  selected = null; reachable = null; mode = 'idle'; pending = null;
  busy = true;
  showBanner('ENEMY PHASE', true);
  sfx('enemyturn');
  log(battle, `— Turn ${battle.turn}: the Ashen Host moves —`, 'bad');
  const upkeep = phaseUpkeep(battle, 'enemy', terrainAt);
  for (const ev of upkeep) floatText(ev.unit, ev.text, ev.kind === 'heal' ? '#8fe3c0' : '#ffb09a');
  refreshUI();
  await sleep(900);
  if (checkEnd()) { busy = false; return; }

  for (const foe of living(battle, 'enemy')) {
    if (foe.hp <= 0 || battle.result) continue;
    activeEnemy = foe;
    refreshUI();
    await sleep(380);
    const plan = planEnemyActivation(battle, foe);
    if (plan.tile && (plan.tile.x !== foe.x || plan.tile.y !== foe.y)) {
      await animateMove(foe, pathTo(plan.reachable, plan.tile.x, plan.tile.y));
    }
    if (plan.ability === 'nova') {
      foe.cooldown = CLASSES.herald.ability.cooldown;
      sfx('magic'); burst(foe.x, foe.y, '#ff5a3c');
      for (const knight of living(battle, 'player')) {
        if (manhattan(knight.x, knight.y, foe.x, foe.y) === 1) {
          knight.hp -= 8; knight.flash = 1; battle.stats.taken += 8;
          floatText(knight, '−8 NOVA', '#ffb09a', true);
          if (knight.hp <= 0) { battle.stats.lost++; log(battle, `${knight.name} falls to the Ash Nova!`, 'bad'); }
        }
      }
      log(battle, 'The Ashen Herald unleashes an Ash Nova!', 'bad');
      await sleep(650);
    } else if (plan.target && plan.target.hp > 0) {
      if (plan.ability === 'venom') foe.cooldown = CLASSES.spitter.ability.cooldown;
      await performAttack(foe, plan.target, plan.ability === 'venom' ? { venom: true } : {});
    }
    foe.acted = true;
    refreshUI();
    if (checkEnd()) { busy = false; activeEnemy = null; return; }
    await sleep(240);
  }
  activeEnemy = null;
  battle.turn++;
  battle.phase = 'player';
  const playerUpkeep = phaseUpkeep(battle, 'player', terrainAt);
  for (const ev of playerUpkeep) floatText(ev.unit, ev.text, ev.kind === 'heal' ? '#8fe3c0' : '#ffb09a');
  spawnReinforcements();
  busy = false;
  if (checkEnd()) return;
  showBanner(`TURN ${battle.turn} — PLAYER PHASE`);
  sfx('turn');
  log(battle, `— Turn ${battle.turn}: your move, knights —`, 'note');
  refreshUI();
}

function spawnReinforcements() {
  const wave = battle.mission.reinforcements;
  if (!wave || battle.reinforced || battle.turn < wave.turn) return;
  battle.reinforced = true;
  for (const spot of wave.units) {
    if (!unitAt(battle, spot.x, spot.y)) {
      const unit = makeUnit(spot.cls, spot.name, 'enemy', spot.x, spot.y);
      battle.units.push(unit);
      burst(spot.x, spot.y, '#9b7ac8');
    }
  }
  showBanner('REINFORCEMENTS!', true, 1400);
  log(battle, 'More ash pours in from the dark — reinforcements!', 'bad');
  sfx('enemyturn');
}

/* ---------------- input ---------------- */

function abilityTargetTiles() {
  const unit = selected;
  const ability = CLASSES[unit.cls].ability;
  if (ability.id === 'mend') {
    return living(battle, 'player')
      .filter((u) => manhattan(unit.x, unit.y, u.x, u.y) <= 2)
      .map((u) => ({ x: u.x, y: u.y }));
  }
  if (ability.id === 'pierce') {
    return attackTargetsFrom(battle, unit, unit.x, unit.y, ability.range)
      .map((u) => ({ x: u.x, y: u.y }));
  }
  if (ability.id === 'smoke') {
    return tilesInRange(unit.x, unit.y, 1, 3)
      .filter((t) => terrainAt(battle, t.x, t.y).cost < 99 && !unitAt(battle, t.x, t.y));
  }
  return tilesInRange(unit.x, unit.y, ability.range[0], ability.range[1]);
}

function targetTilesForView() {
  if (!selected) return null;
  if (mode === 'target-attack') {
    return attackTargetsFrom(battle, selected).map((u) => ({ x: u.x, y: u.y }));
  }
  if (mode === 'target-ability') return abilityTargetTiles();
  if (mode === 'selected' || mode === 'moved') {
    // Red brackets on every foe already in weapon range — targets at a glance.
    return attackTargetsFrom(battle, selected).map((u) => ({ x: u.x, y: u.y }));
  }
  return null;
}

async function onTileClick(x, y) {
  ensureAudio();
  if (screen !== 'battle' || busy || battle.phase !== 'player' || battle.result) return;
  const clicked = unitAt(battle, x, y);

  if (mode === 'target-ability' && selected) {
    const valid = abilityTargetTiles().some((t) => t.x === x && t.y === y);
    if (valid) {
      if (CLASSES[selected.cls].ability.id === 'pierce' && clicked) {
        pending = { defender: clicked, opts: { pierce: true, mult: 1.3 }, ability: true };
        mode = 'forecast'; refreshUI();
      } else {
        await applyAbilityAt({ x, y }, clicked);
      }
    } else { sfx('error'); }
    return;
  }
  if (mode === 'forecast') return; // confirm via the Strike button

  if (selected && clicked && clicked.side === 'enemy') {
    if (canReach(battle, selected.x, selected.y, clicked, CLASSES[selected.cls].range)) {
      pending = { defender: clicked, opts: {}, ability: false };
      mode = 'forecast'; sfx('select'); refreshUI();
    } else {
      inspect = clicked;
      log(battle, `${clicked.name} is out of ${selected.name}’s range — move closer (range ${CLASSES[selected.cls].range.join('–')}).`, 'bad');
      sfx('error'); refreshUI();
    }
    return;
  }
  if (clicked && clicked.side === 'player') {
    if (selected && selected.moved && clicked !== selected) {
      log(battle, `${selected.name} has moved — attack, use an ability, Wait, or Undo.`, 'bad');
      sfx('error'); return;
    }
    if (clicked.acted) { inspect = clicked; selected = null; reachable = null; mode = 'idle'; refreshUI(); return; }
    selectUnit(clicked);
    return;
  }
  if (selected && !selected.moved && reachable && reachable.has(key(x, y))) {
    if (x === selected.x && y === selected.y) {
      selected.movedFrom = { x, y }; selected.moved = true;
      reachable = null; mode = 'moved'; refreshUI();
    } else {
      await moveSelectedTo({ x, y });
    }
    return;
  }
  if (clicked) { inspect = clicked; if (!selected) refreshUI(); return; }
  if (selected && !selected.moved) deselect();
}

canvas.addEventListener('click', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((ev.clientX - rect.left) / rect.width) * BOARD_W);
  const y = Math.floor(((ev.clientY - rect.top) / rect.height) * BOARD_H);
  if (x >= 0 && x < BOARD_W && y >= 0 && y < BOARD_H) onTileClick(x, y);
});

canvas.addEventListener('mousemove', (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((ev.clientX - rect.left) / rect.width) * BOARD_W);
  const y = Math.floor(((ev.clientY - rect.top) / rect.height) * BOARD_H);
  const changed = !hover || hover.x !== x || hover.y !== y;
  hover = { x, y };
  pathPreview = (selected && reachable && reachable.has(key(x, y)))
    ? pathTo(reachable, x, y) : null;
  const tip = $('tooltip');
  const unit = hoverUnit();
  if (unit && screen === 'battle') {
    const c = CLASSES[unit.cls];
    tip.innerHTML = `<b>${unit.name}</b> · ${c.name}<br>HP ${Math.max(0, unit.hp)}/${unit.maxHp} · Atk ${unit.atk} · Def ${unit.def} · Move ${unit.move} · Range ${c.range.join('–')}`;
    tip.classList.remove('hidden');
    tip.style.left = `${Math.min(560, x * TILE + 44)}px`;
    tip.style.top = `${Math.max(6, y * TILE - 8)}px`;
  } else tip.classList.add('hidden');
  if (changed && screen === 'battle') refreshUI();
});
canvas.addEventListener('mouseleave', () => {
  hover = null; pathPreview = null;
  $('tooltip').classList.add('hidden');
  refreshUI();
});

document.addEventListener('keydown', (ev) => {
  ensureAudio();
  if (ev.key === 'm' || ev.key === 'M') { updateSoundButton(); return; }
  if (screen !== 'battle' || busy) return;
  if (ev.key === 'Tab') {
    ev.preventDefault();
    const ready = living(battle, 'player').filter((u) => !u.acted);
    if (ready.length && !(selected && selected.moved)) {
      const idx = selected ? ready.indexOf(selected) : -1;
      selectUnit(ready[(idx + 1) % ready.length]);
    }
  } else if (ev.key === 'Enter') {
    if (mode === 'forecast') confirmPending();
    else if (battle.phase === 'player') enemyPhase();
  } else if (ev.key === 'Escape') {
    if (mode === 'forecast' || mode.startsWith('target')) { pending = null; mode = selected.moved ? 'moved' : 'selected'; refreshUI(); }
    else if (selected && !selected.moved) deselect();
  } else if ((ev.key === 'w' || ev.key === 'W') && selected) {
    afterPlayerAction(selected);
  } else if (ev.key === 'h' || ev.key === 'H') {
    openHelp();
  } else if (ev.key === 'd' || ev.key === 'D') {
    dangerOn = !dangerOn; refreshUI();
  }
});

/* ---------------- sidebar & buttons ---------------- */

function objectiveCardHTML() {
  const foes = living(battle, 'enemy').length;
  const knights = living(battle, 'player').length;
  const obj = battle.mission.objective;
  const progress = obj.type === 'survive'
    ? `Dawn in <b>${Math.max(0, obj.turns - battle.turn + 1)}</b> turn(s)`
    : obj.type === 'boss' ? 'Fell the ♚ Herald' : `<b>${foes}</b> foe(s) remain`;
  return `<div class="card"><h3>OBJECTIVE</h3>
    <p class="terrain-desc">${obj.text.replace('Objective: ', '⚑ ')}</p>
    <p class="terrain-desc" style="margin-top:5px">${progress} · <b>${knights}/5</b> knights standing · Turn <b>${battle.turn}</b></p></div>`;
}

function actionPanelHTML() {
  if (screen !== 'battle' || battle.result) return '';
  if (battle.phase === 'enemy') {
    return `<div class="card"><h3>ENEMY PHASE</h3><p class="terrain-desc">The Ashen Host is moving… watch who they hunt, and plan your counter.</p></div>`;
  }
  if (!selected) {
    const ready = living(battle, 'player').filter((u) => !u.acted);
    return `<div class="card"><h3>YOUR MOVE</h3>
      <p class="terrain-desc">${ready.length
        ? `<b>${ready.length}</b> knight(s) ready. Click one (or press Tab) — blue tiles show where they can go, red brackets who they can hit.`
        : 'All knights have acted.'}</p>
      <div class="action-row" style="margin-top:8px">
        <button class="act-btn plain" data-action="danger">${dangerOn ? 'Hide' : 'Show'} enemy threat (D)</button>
        <button class="act-btn plain" data-action="restart">Restart</button>
      </div></div>`;
  }
  const c = CLASSES[selected.cls];
  const targets = attackTargetsFrom(battle, selected);
  if (mode === 'forecast' && pending) {
    return `<div class="card"><h3>CONFIRM</h3>
      <p class="terrain-desc">${selected.name} strikes ${pending.defender.name} with ${pending.ability ? c.ability.name : c.weapon}. The forecast above is exact — no hidden numbers.</p>
      <div class="action-row" style="margin-top:8px">
        <button class="act-btn primary" data-action="strike">⚔ Strike!</button>
        <button class="act-btn plain" data-action="back">Back</button>
      </div></div>`;
  }
  if (mode === 'target-attack') {
    return `<div class="card"><h3>CHOOSE A TARGET</h3>
      <p class="terrain-desc">Click a foe in the red brackets. Hovering previews the forecast first.</p>
      <div class="action-row" style="margin-top:8px"><button class="act-btn plain" data-action="back">Back</button></div></div>`;
  }
  if (mode === 'target-ability') {
    return `<div class="card"><h3>${c.ability.name.toUpperCase()}</h3>
      <p class="terrain-desc">${c.ability.desc} Click a highlighted tile.</p>
      <div class="action-row" style="margin-top:8px"><button class="act-btn plain" data-action="back">Back</button></div></div>`;
  }
  return `<div class="card"><h3>${selected.name.toUpperCase()} — ${selected.moved ? 'CHOOSE AN ACTION' : 'MOVE, THEN ACT'}</h3>
    <p class="terrain-desc">${selected.moved
      ? 'Attack, unleash an ability, or Wait to hold this ground.'
      : 'Click a blue tile to move (hover shows the path), click a red-bracketed foe to strike now, or act from here.'}</p>
    <div class="action-row" style="margin-top:8px">
      <button class="act-btn primary" data-action="attack" ${targets.length ? '' : 'disabled'}>⚔ Attack${targets.length ? ` (${targets.length})` : ''}</button>
      <button class="act-btn teal" data-action="ability" ${selected.cooldown ? 'disabled' : ''}>✦ ${c.ability.name}${selected.cooldown ? ` (${selected.cooldown})` : ''}</button>
      <button class="act-btn plain" data-action="wait">Wait</button>
      ${selected.moved && selected.movedFrom ? '<button class="act-btn plain" data-action="undo">Undo move</button>' : ''}
    </div></div>`;
}

function refreshUI() {
  $('mission-name').textContent = battle.mission.name;
  $('objective-text').textContent = battle.mission.objective.text;
  const pill = $('phase-pill');
  pill.textContent = battle.result
    ? (battle.result === 'victory' ? '★ VICTORY' : '☾ DEFEAT')
    : `${battle.phase === 'player' ? '☀ PLAYER PHASE' : '☾ ENEMY PHASE'} · TURN ${battle.turn}`;
  pill.className = battle.phase === 'enemy' ? 'enemy' : '';
  pill.id = 'phase-pill';
  renderTurnStrip(battle, selected?.id, activeEnemy?.id);
  renderLog(battle);

  const shown = selected || activeEnemy || inspect || hoverUnit();
  $('unit-panel').innerHTML = unitCardHTML(shown, shown ? terrainAt(battle, shown.x, shown.y) : null);

  // Forecast: a pending strike first, else hovering a foe in range.
  let forecastTarget = null;
  if (selected && pending) {
    forecastTarget = pending.defender;
    $('forecast-panel').innerHTML = forecastHTML(selected, pending.defender,
      forecast(battle, selected, pending.defender, pending.opts));
  } else if (selected && hoverUnit() && hoverUnit().side === 'enemy'
      && canReach(battle, selected.x, selected.y, hoverUnit(), CLASSES[selected.cls].range)) {
    forecastTarget = hoverUnit();
    $('forecast-panel').innerHTML = forecastHTML(selected, hoverUnit(),
      forecast(battle, selected, hoverUnit()));
  } else {
    $('forecast-panel').innerHTML = objectiveCardHTML();
  }
  refreshUI.forecastTarget = forecastTarget;

  $('action-panel').innerHTML = actionPanelHTML();
  $('terrain-panel').innerHTML = hover
    ? terrainHTML(terrainAt(battle, hover.x, hover.y), hover.x, hover.y) : '';
  const endBtn = $('btn-end-turn');
  endBtn.disabled = screen !== 'battle' || battle.phase !== 'player' || busy || !!battle.result;
  endBtn.classList.toggle('pulse',
    screen === 'battle' && battle.phase === 'player' && !busy
    && living(battle, 'player').every((u) => u.acted));
}

document.addEventListener('click', async (ev) => {
  const missionBtn = ev.target.closest('[data-mission]');
  if (missionBtn) { ensureAudio(); startMission(Number(missionBtn.dataset.mission)); return; }
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  ensureAudio();
  const action = btn.dataset.action;
  if (action === 'close-help') {
    if (helpReturn === 'title') showTitle();
    else { $('overlay').innerHTML = ''; screen = 'battle'; refreshUI(); }
  } else if (action === 'next') startMission(Math.min(MISSIONS.length - 1, battle.missionIndex + 1));
  else if (action === 'retry' || action === 'restart') startMission(battle.missionIndex);
  else if (action === 'menu') showTitle();
  else if (action === 'danger') { dangerOn = !dangerOn; refreshUI(); }
  else if (action === 'attack' && selected) { mode = 'target-attack'; refreshUI(); }
  else if (action === 'ability' && selected) useAbility();
  else if (action === 'wait' && selected) { log(battle, `${selected.name} waits, lantern raised.`, ''); afterPlayerAction(selected); }
  else if (action === 'undo' && selected && selected.movedFrom) {
    selected.x = selected.movedFrom.x; selected.y = selected.movedFrom.y;
    selected.px = selected.x; selected.py = selected.y;
    selected.moved = false; selectUnit(selected);
  } else if (action === 'back' && selected) {
    pending = null; mode = selected.moved ? 'moved' : 'selected'; refreshUI();
  } else if (action === 'strike') confirmPending();
});

function openHelp() {
  helpReturn = screen;
  $('overlay').innerHTML = helpScreenHTML();
}
function updateSoundButton() {
  ensureAudio();
  const mutedNow = toggleMute();
  $('btn-sound').textContent = mutedNow ? '♪ Muted' : '♪ Sound';
}
$('btn-sound').addEventListener('click', updateSoundButton);
$('btn-help').addEventListener('click', () => { ensureAudio(); openHelp(); });
$('btn-menu').addEventListener('click', () => { ensureAudio(); showTitle(); });
$('btn-end-turn').addEventListener('click', () => { ensureAudio(); if (!busy) enemyPhase(); });

/* ---------------- render loop ---------------- */

function frame(now) {
  const dt = Math.min(50, now - lastFrame);
  lastFrame = now;
  for (const unit of battle.units) if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt / 380);
  effects = effects.filter((fx) => (fx.t += dt / (fx.kind === 'projectile' ? 340 : 1050)) < 1.05);
  drawBoard(ctx, battle, {
    time: now,
    phase: battle.phase,
    selected,
    activeEnemy,
    reachable: mode === 'selected' ? reachable : null,
    targetTiles: screen === 'battle' ? targetTilesForView() : null,
    hover: screen === 'battle' ? hover : null,
    pathPreview,
    danger: dangerOn ? threatTiles(battle) : null,
    forecastTarget: refreshUI.forecastTarget || null,
    effects,
  });
  requestAnimationFrame(frame);
}

showTitle();
requestAnimationFrame(frame);

// A small handle for automated play-testing and screenshots: it only calls
// the same functions a player's clicks call.
window.Emberfall = {
  get state() { return battle; },
  startMission, showTitle,
  select(name) {
    const unit = living(battle, 'player').find((u) => u.name === name);
    if (unit) selectUnit(unit);
    return unit;
  },
  hoverTile(x, y) { hover = { x, y }; refreshUI(); },
  clickTile: onTileClick,
  endTurn: () => enemyPhase(),
  setDanger(on) { dangerOn = on; refreshUI(); },
  isMuted,
};
