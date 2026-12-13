// ui.js — the DOM panels around the board: unit card, damage forecast,
// action buttons, terrain readout, turn-order strip, and the full screens
// (title / mission select, help, victory, defeat).

import { CLASSES } from './config.js';
import { living, victoryStars } from './state.js';

export const $ = (id) => document.getElementById(id);

const STATUS_NAMES = {
  burn: '🔥 Burning', poison: '☠ Poisoned', shield: '🛡 Aegis +3 def',
  blessed: '✚ Blessed +2 atk', smoked: '💨 Smoke +30 evasion',
};

export function unitCardHTML(unit, terrain) {
  if (!unit) {
    return `<div class="card"><h3>THE LANTERN KNIGHTS</h3>
      <p class="terrain-desc">Click a knight to see their <b>blue movement range</b>.
      Hover an enemy for a <b>damage forecast</b> before you commit.
      Forest and hills protect you — make the ash come to you.</p></div>`;
  }
  const c = CLASSES[unit.cls];
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const statuses = Object.keys(unit.statuses).map((s) => STATUS_NAMES[s]).join(' · ');
  return `<div class="card">
    <div class="unit-head">
      <div class="unit-portrait ${unit.side}">${c.glyph}</div>
      <div><div class="unit-name">${unit.name}</div>
      <div class="unit-class">${c.name}${unit.side === 'player' ? ` · Lv ${unit.level}` : ''} · ${c.weapon}</div></div>
    </div>
    <div class="hpbar ${frac <= 0.3 ? 'low' : ''}"><div style="width:${frac * 100}%"></div></div>
    <div class="hp-text"><span>HP <b>${Math.max(0, unit.hp)} / ${unit.maxHp}</b></span>
      <span>${terrain ? `on ${terrain.name}` : ''}${unit.side === 'player' ? ` · XP ${unit.xp}/100` : ''}</span></div>
    <div class="stat-grid">
      <div><b>${unit.atk}</b><span>ATTACK</span></div>
      <div><b>${unit.def}</b><span>DEFENCE</span></div>
      <div><b>${unit.move}</b><span>MOVE</span></div>
      <div><b>${c.range[0] === c.range[1] ? c.range[0] : `${c.range[0]}–${c.range[1]}`}</b><span>RANGE</span></div>
    </div>
    ${c.ability.id !== 'none' ? `<div class="ability-line">✦ <b>${c.ability.name}</b>${unit.cooldown ? ` <span class="kill-tag">(ready in ${unit.cooldown})</span>` : ''} — ${c.ability.desc}</div>` : ''}
    ${statuses ? `<div class="status-line">${statuses}</div>` : ''}
  </div>`;
}

export function forecastHTML(attacker, defender, fc) {
  const counter = fc.counter
    ? `<div class="big">${fc.counter.dmg}</div><div class="sub">counter · ${fc.counter.hit}% hit</div>`
    : `<div class="big">—</div><div class="sub">no counter</div>`;
  return `<div class="card">
    <h3>DAMAGE FORECAST</h3>
    <div class="forecast-vs">
      <div class="forecast-side"><div class="who">${attacker.name}</div>
        <div class="big">${fc.dmg}</div>
        <div class="sub">damage · ${fc.hit}% hit<br>crit ${fc.crit}%${fc.lethal ? ' · <span class="kill-tag">LETHAL</span>' : ''}</div></div>
      <div class="vs">⚔</div>
      <div class="forecast-side foe"><div class="who">${defender.name}</div>
        <div class="sub">HP ${Math.max(0, defender.hp)} → <b>${Math.max(0, defender.hp - fc.dmg)}</b></div>
        ${counter}</div>
    </div>
    ${fc.notes.length ? `<p class="forecast-notes">${fc.notes.map((n) => `• ${n}`).join('<br>')}</p>` : ''}
  </div>`;
}

export function terrainHTML(terrain, x, y) {
  if (!terrain) return '';
  return `<div class="card"><h3>TERRAIN · ${String.fromCharCode(65 + x)}${y + 1}</h3>
    <div class="terrain-name">${terrain.name}</div>
    <p class="terrain-desc">${terrain.desc}</p></div>`;
}

export function renderTurnStrip(state, selectedId, activeEnemyId) {
  const chip = (u) => `<div class="turn-chip ${u.side} ${u.acted ? 'acted' : ''} ${u.id === selectedId || u.id === activeEnemyId ? 'active' : ''}"
      title="${u.name} — ${CLASSES[u.cls].name}, HP ${Math.max(0, u.hp)}/${u.maxHp}">
      <span class="glyph">${CLASSES[u.cls].glyph}</span><span>${u.name.split(' ').pop()}</span></div>`;
  const players = living(state, 'player').map(chip).join('');
  const enemies = living(state, 'enemy').map(chip).join('');
  $('turn-strip').innerHTML =
    `<span class="turn-arrow">☀</span>${players}<span class="turn-arrow">➜</span>${enemies}<span class="turn-arrow">☾</span>`;
}

export function renderLog(state) {
  const last = state.log.slice(-2);
  $('log').innerHTML = last.map((l) => `<div class="${l.kind}">${l.text}</div>`).join('')
    || '<div>The vale holds its breath…</div>';
}

export function showBanner(text, enemy = false, ms = 1250) {
  const banner = $('banner');
  banner.textContent = text;
  banner.className = enemy ? 'enemy' : '';
  banner.style.opacity = '1';
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => { banner.style.opacity = '0'; }, ms);
}

/* ---------------- full screens ---------------- */

export function titleScreenHTML(missions, completed) {
  const cards = missions.map((m, i) => `
    <button class="mission-card" data-mission="${i}">
      <div class="num">MISSION ${['I', 'II', 'III'][i]} ${completed.has(m.id) ? '<span class="done">★ CLEARED</span>' : ''}</div>
      <h4>${m.name.split('· ')[1]}</h4>
      <p>${m.subtitle}</p>
      <div class="obj">${m.objective.text.replace('Objective: ', '⚑ ')}</div>
    </button>`).join('');
  return `<div class="screen">
    <h2>EMBERFALL TACTICS</h2>
    <p class="tagline">Five lantern knights. One dusk valley. An army of ash.
      Command the squad tile by tile — forest cover, high ground and a well-timed
      shield wall will see the vale through to dawn.</p>
    <div class="mission-cards">${cards}</div>
    <div class="howto">
      <div><b>1 · Move</b>Click a knight — blue tiles are their reach. Roads are fast, pinewood and hills cost 2 but protect you.</div>
      <div><b>2 · Forecast</b>Hover an enemy to preview damage, hit chance and their counterattack. Red brackets mark targets in range.</div>
      <div><b>3 · Combine</b>Knight shields, cleric mends, mage burns clusters, rogue slips through smoke. Then End Turn.</div>
    </div>
    <div class="squad-row">
      <span class="squad-chip">♞ Ser Branna · Knight</span><span class="squad-chip">➶ Wren · Archer</span>
      <span class="squad-chip">✦ Old Tam · Mage</span><span class="squad-chip">☀ Sister Lio · Cleric</span>
      <span class="squad-chip">♟ Pip · Rogue</span>
    </div>
  </div>`;
}

export function helpScreenHTML() {
  return `<div class="screen">
    <h2 style="font-size:36px">HOW TO PLAY</h2>
    <div class="howto" style="flex-wrap:wrap;justify-content:center">
      <div><b>Your phase</b>Each knight may move once and take one action: attack, use their ✦ ability, or Wait. Tab cycles knights; Enter ends the turn.</div>
      <div><b>Terrain matters</b>Pinewood −20% to be hit. High ground +10% hit, +1 damage. Rivers and walls block; bridges are chokepoints. Shrines heal, ash vents burn.</div>
      <div><b>Counterattacks</b>A defender who survives and has you in range strikes back. The forecast card always shows the counter before you commit.</div>
      <div><b>Support</b>Allies standing beside an attacker add +5% hit each. Focus fire, shield the front, mend the wounded, burn the clusters.</div>
      <div><b>Abilities</b>Each knight has a signature skill on cooldown — Aegis, Piercing Shot, Emberfall, Mend &amp; Bless, Smoke Step.</div>
      <div><b>Winning</b>Rout the host, fell the Herald, or survive to dawn — each mission states its objective. Knights level up as they fight.</div>
    </div>
    <button class="big-btn" data-action="close-help">Back to battle</button>
  </div>`;
}

export function resultScreenHTML(state, isLastMission) {
  const victory = state.result === 'victory';
  const s = state.stats;
  const accuracy = s.shots ? Math.round((s.hits / s.shots) * 100) : 100;
  const stars = victory ? '★'.repeat(victoryStars(state)) + '☆'.repeat(3 - victoryStars(state)) : '';
  return `<div class="screen">
    <h2>${victory ? 'DAWN BREAKS' : 'THE LANTERNS FALL'}</h2>
    ${victory ? `<div class="stars">${stars}</div>` : ''}
    <p class="tagline">${victory
      ? `“${state.mission.name}” is won in ${state.turn} turns. The vale keeps its light — for tonight.`
      : 'Ash settles over the vale. But lanterns can always be relit, knight.'}</p>
    <div class="result-stats">
      <div><b>${state.turn}</b><span>TURNS</span></div>
      <div><b>${s.kills}</b><span>FOES FELLED</span></div>
      <div><b>${accuracy}%</b><span>ACCURACY</span></div>
      <div><b>${s.dealt}</b><span>DAMAGE DEALT</span></div>
      <div><b>${s.lost}</b><span>KNIGHTS LOST</span></div>
    </div>
    <div class="btn-row">
      ${victory && !isLastMission ? '<button class="big-btn" data-action="next">Next Mission ➜</button>' : ''}
      <button class="big-btn ${victory && !isLastMission ? 'plain' : ''}" data-action="retry">${victory ? 'Replay' : 'Try Again'}</button>
      <button class="big-btn plain" data-action="menu">Mission Select</button>
    </div>
  </div>`;
}
