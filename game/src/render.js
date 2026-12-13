// render.js — drawing the parchment battlefield: terrain with hand-inked
// detail, move/range overlays that never hide the board, and a distinct
// silhouette for every class (shield, bow, hat, halo, cloak; horns, sac,
// ghost, brute, crowned herald).

import { BOARD_W, BOARD_H, TILE, CLASSES } from './config.js';
import { key } from './pathfinding.js';

/** Deterministic per-tile randomness so the map never shimmers. */
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

const INK = '#2b2118';

function tileBase(ctx, ch, x, y) {
  const px = x * TILE, py = y * TILE;
  const checker = (x + y) % 2 === 0;
  const fills = {
    '.': checker ? '#d9c98e' : '#d2bf82', '=': '#c8a76a', 'F': checker ? '#9db877' : '#93ad6c',
    'H': '#cdb279', '~': '#5d8fa8', 'B': '#b98d5a', '#': '#a99a86', 'S': '#e3cd94', 'V': '#8a6f5c',
  };
  ctx.fillStyle = fills[ch] || fills['.'];
  ctx.fillRect(px, py, TILE, TILE);
  // parchment grain
  ctx.fillStyle = 'rgba(90,64,32,0.10)';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(px + hash(x, y, i) * 50, py + hash(y, x, i + 9) * 52, 3, 2);
  }
}

function drawTerrainDetail(ctx, ch, x, y, time) {
  const px = x * TILE, py = y * TILE, cx = px + TILE / 2, cy = py + TILE / 2;
  ctx.save();
  if (ch === '.' || ch === '=') {
    ctx.strokeStyle = ch === '=' ? 'rgba(90,64,32,0.35)' : 'rgba(90,110,50,0.5)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const gx = px + 8 + hash(x, y, i + 20) * 42, gy = py + 12 + hash(y, x, i + 30) * 38;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7); ctx.stroke();
    }
    if (ch === '=') { // road stones
      ctx.fillStyle = 'rgba(120,90,50,0.4)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(px + 10 + hash(x, y, i + 40) * 38, py + 10 + hash(y, x, i + 50) * 38, 6, 4, 0, 0, 7);
        ctx.fill();
      }
    }
  } else if (ch === 'F') {
    const pines = [[-13, 6, 1], [12, 2, 0.85], [0, -11, 1.1]];
    for (const [ox, oy, s] of pines) {
      const tx = cx + ox, ty = cy + oy;
      ctx.fillStyle = '#5d4226'; ctx.fillRect(tx - 2, ty + 8 * s, 4, 8 * s);
      for (let layer = 0; layer < 3; layer++) {
        const w = (17 - layer * 4) * s, top = ty - 20 * s + layer * 9 * s;
        ctx.fillStyle = ['#2e5d3a', '#35704a', '#3f8557'][layer];
        ctx.beginPath(); ctx.moveTo(tx - w, top + 14 * s); ctx.lineTo(tx, top); ctx.lineTo(tx + w, top + 14 * s);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(20,40,24,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
    }
  } else if (ch === 'H') {
    ctx.fillStyle = '#bfa066';
    ctx.beginPath(); ctx.ellipse(cx, cy + 12, 26, 15, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(110,80,40,0.65)'; ctx.lineWidth = 1.8;
    for (const r of [20, 13, 6]) {
      ctx.beginPath(); ctx.ellipse(cx, cy + 12, r + 5, r * 0.62, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
    ctx.fillStyle = '#8a6a35';
    ctx.beginPath(); ctx.moveTo(cx - 3, cy - 16); ctx.lineTo(cx + 1, cy - 22); ctx.lineTo(cx + 5, cy - 15); ctx.closePath(); ctx.fill();
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(230,245,255,0.75)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let row = 0; row < 3; row++) {
      const wy = py + 13 + row * 16, drift = Math.sin(time / 700 + x + row) * 3;
      ctx.beginPath();
      ctx.moveTo(px + 6 + drift, wy); ctx.quadraticCurveTo(px + 17 + drift, wy - 5, px + 28 + drift, wy);
      ctx.quadraticCurveTo(px + 39 + drift, wy + 5, px + 50 + drift, wy); ctx.stroke();
    }
  } else if (ch === 'B') {
    ctx.fillStyle = '#8a5f36';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 3, py + 4 + i * 11, TILE - 6, 8);
    ctx.strokeStyle = 'rgba(60,38,18,0.7)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) ctx.strokeRect(px + 3, py + 4 + i * 11, TILE - 6, 8);
    ctx.fillStyle = '#6d4a26'; ctx.fillRect(px, py, 5, TILE); ctx.fillRect(px + TILE - 5, py, 5, TILE);
  } else if (ch === '#') {
    ctx.fillStyle = '#8d7d68'; ctx.fillRect(px + 3, py + 8, TILE - 6, TILE - 14);
    ctx.strokeStyle = 'rgba(50,40,28,0.75)'; ctx.lineWidth = 1.6;
    for (let row = 0; row < 3; row++) {
      const wy = py + 8 + row * 15;
      ctx.beginPath(); ctx.moveTo(px + 3, wy); ctx.lineTo(px + TILE - 3, wy); ctx.stroke();
      for (let col = 0; col < 3; col++) {
        const wx = px + 8 + col * 17 + (row % 2) * 8;
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx, wy + 15); ctx.stroke();
      }
    }
    ctx.fillStyle = '#77664f';
    ctx.beginPath(); ctx.moveTo(px + 3, py + 10); ctx.lineTo(px + 18, py + 2); ctx.lineTo(px + 34, py + 9);
    ctx.lineTo(px + TILE - 3, py + 4); ctx.lineTo(px + TILE - 3, py + 10); ctx.closePath(); ctx.fill();
  } else if (ch === 'S') {
    const glow = 0.55 + Math.sin(time / 420 + x) * 0.16;
    const grad = ctx.createRadialGradient(cx, cy - 6, 2, cx, cy - 6, 30);
    grad.addColorStop(0, `rgba(255,190,70,${glow})`); grad.addColorStop(1, 'rgba(255,190,70,0)');
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#5d4226'; ctx.fillRect(cx - 2.5, cy - 2, 5, 20);
    ctx.fillStyle = '#3a2c1c'; ctx.fillRect(cx - 9, cy - 22, 18, 5);
    ctx.fillStyle = '#ffb52e'; ctx.fillRect(cx - 6, cy - 17, 12, 14);
    ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(cx, cy - 10, 3.6, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.strokeRect(cx - 6, cy - 17, 12, 14);
  } else if (ch === 'V') {
    ctx.strokeStyle = '#4a3527'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 44); ctx.lineTo(px + 22, py + 30); ctx.lineTo(px + 30, py + 38); ctx.lineTo(px + 46, py + 20);
    ctx.moveTo(px + 22, py + 30); ctx.lineTo(px + 18, py + 14); ctx.stroke();
    const pulse = 0.6 + Math.sin(time / 300 + y) * 0.3;
    ctx.fillStyle = `rgba(255,110,30,${pulse})`;
    for (const [ox, oy] of [[22, 30], [34, 33], [18, 18]]) {
      ctx.beginPath(); ctx.arc(px + ox, py + oy, 3.4, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}

/* ---------------- unit silhouettes ---------------- */

function body(ctx, cx, cy, s, robe, trim) {
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(cx - 13 * s, cy + 20 * s);
  ctx.quadraticCurveTo(cx - 14 * s, cy - 4 * s, cx - 7 * s, cy - 10 * s);
  ctx.lineTo(cx + 7 * s, cy - 10 * s);
  ctx.quadraticCurveTo(cx + 14 * s, cy - 4 * s, cx + 13 * s, cy + 20 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = trim; ctx.fillRect(cx - 8 * s, cy + 4 * s, 16 * s, 3.4 * s);
}
function head(ctx, cx, cy, s, skin = '#f2c894') {
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(cx, cy - 16 * s, 8 * s, 0, 7); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(cx - 3 * s, cy - 16 * s, 1.3 * s, 0, 7); ctx.arc(cx + 3 * s, cy - 16 * s, 1.3 * s, 0, 7); ctx.fill();
}

const PAINTERS = {
  knight(ctx, cx, cy, s, time) {
    body(ctx, cx, cy, s, '#14635d', '#f6b73c'); head(ctx, cx, cy, s);
    ctx.fillStyle = '#c7d3d8'; // helmet + plume
    ctx.beginPath(); ctx.arc(cx, cy - 17 * s, 8.6 * s, Math.PI, 0); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#e8930c'; ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy - 25 * s); ctx.quadraticCurveTo(cx + 8 * s, cy - 30 * s, cx + 11 * s, cy - 21 * s); ctx.stroke();
    ctx.fillStyle = '#1b8a7d'; // shield
    ctx.beginPath();
    ctx.moveTo(cx - 20 * s, cy - 8 * s); ctx.lineTo(cx - 5 * s, cy - 8 * s);
    ctx.lineTo(cx - 5 * s, cy + 8 * s); ctx.quadraticCurveTo(cx - 12 * s, cy + 17 * s, cx - 20 * s, cy + 8 * s);
    ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#f6b73c'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(cx - 12.5 * s, cy, 3.4 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#dfe9ec'; ctx.lineWidth = 3.2 * s; // sword
    ctx.beginPath(); ctx.moveTo(cx + 13 * s, cy + 6 * s); ctx.lineTo(cx + 22 * s, cy - 12 * s); ctx.stroke();
    const glow = 0.5 + Math.sin(time / 380) * 0.18; // lantern
    ctx.fillStyle = `rgba(255,181,46,${glow})`;
    ctx.beginPath(); ctx.arc(cx + 17 * s, cy + 13 * s, 8 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb52e'; ctx.fillRect(cx + 13.5 * s, cy + 9 * s, 7 * s, 9 * s);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.strokeRect(cx + 13.5 * s, cy + 9 * s, 7 * s, 9 * s);
  },
  archer(ctx, cx, cy, s) {
    body(ctx, cx, cy, s, '#2e6b46', '#f6b73c'); head(ctx, cx, cy, s);
    ctx.fillStyle = '#1f4d30'; // hood
    ctx.beginPath(); ctx.moveTo(cx - 10 * s, cy - 12 * s); ctx.quadraticCurveTo(cx, cy - 32 * s, cx + 10 * s, cy - 12 * s);
    ctx.quadraticCurveTo(cx, cy - 18 * s, cx - 10 * s, cy - 12 * s); ctx.fill(); ctx.strokeStyle = INK; ctx.stroke();
    ctx.strokeStyle = '#7a4a20'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round'; // bow
    ctx.beginPath(); ctx.arc(cx + 15 * s, cy - 2 * s, 17 * s, -1.15, 1.15); ctx.stroke();
    ctx.strokeStyle = '#f7ead0'; ctx.lineWidth = 1.2;
    const bx = cx + 15 * s + Math.cos(1.15) * 17 * s;
    ctx.beginPath(); ctx.moveTo(bx, cy - 2 * s - Math.sin(1.15) * 17 * s);
    ctx.lineTo(cx + 12 * s, cy - 2 * s); ctx.lineTo(bx, cy - 2 * s + Math.sin(1.15) * 17 * s); ctx.stroke();
    ctx.strokeStyle = '#8a5f36'; ctx.lineWidth = 2.4 * s; // quiver arrows
    ctx.beginPath(); ctx.moveTo(cx - 13 * s, cy - 4 * s); ctx.lineTo(cx - 18 * s, cy - 16 * s);
    ctx.moveTo(cx - 10 * s, cy - 4 * s); ctx.lineTo(cx - 13 * s, cy - 17 * s); ctx.stroke();
  },
  mage(ctx, cx, cy, s, time) {
    body(ctx, cx, cy, s, '#5a3d8f', '#ffd98a'); head(ctx, cx, cy, s, '#e8b88a');
    ctx.fillStyle = '#f2ede2'; // beard
    ctx.beginPath(); ctx.moveTo(cx - 6 * s, cy - 11 * s); ctx.lineTo(cx, cy + 2 * s); ctx.lineTo(cx + 6 * s, cy - 11 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3d2a63'; // tall hat
    ctx.beginPath(); ctx.moveTo(cx - 13 * s, cy - 21 * s); ctx.lineTo(cx + 3 * s, cy - 42 * s);
    ctx.quadraticCurveTo(cx + 8 * s, cy - 34 * s, cx + 13 * s, cy - 21 * s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(cx - 13 * s, cy - 23 * s, 26 * s, 3.6 * s);
    ctx.strokeStyle = '#7a4a20'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round'; // staff
    ctx.beginPath(); ctx.moveTo(cx + 16 * s, cy + 18 * s); ctx.lineTo(cx + 18 * s, cy - 18 * s); ctx.stroke();
    const pulse = 0.65 + Math.sin(time / 300) * 0.3;
    ctx.fillStyle = `rgba(255,140,40,${pulse})`;
    ctx.beginPath(); ctx.arc(cx + 18 * s, cy - 22 * s, 8.5 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb52e'; ctx.beginPath(); ctx.arc(cx + 18 * s, cy - 22 * s, 5 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(cx + 18 * s, cy - 22 * s, 2.2 * s, 0, 7); ctx.fill();
  },
  cleric(ctx, cx, cy, s) {
    body(ctx, cx, cy, s, '#f3e5c3', '#e8930c'); head(ctx, cx, cy, s);
    ctx.strokeStyle = '#f6b73c'; ctx.lineWidth = 3 * s; // halo
    ctx.beginPath(); ctx.ellipse(cx, cy - 29 * s, 10 * s, 3.6 * s, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#6d4a26'; // hair
    ctx.beginPath(); ctx.arc(cx, cy - 18 * s, 8.4 * s, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
    ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round'; // sun staff
    ctx.beginPath(); ctx.moveTo(cx + 16 * s, cy + 18 * s); ctx.lineTo(cx + 16 * s, cy - 14 * s); ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(cx + 16 * s, cy - 19 * s, 6.5 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8930c'; ctx.lineWidth = 2.2 * s;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + 16 * s + Math.cos(a) * 7.5 * s, cy - 19 * s + Math.sin(a) * 7.5 * s);
      ctx.lineTo(cx + 16 * s + Math.cos(a) * 11 * s, cy - 19 * s + Math.sin(a) * 11 * s); ctx.stroke();
    }
    ctx.fillStyle = '#e8930c'; // dawn cross on robe
    ctx.fillRect(cx - 1.8 * s, cy - 4 * s, 3.6 * s, 12 * s); ctx.fillRect(cx - 5 * s, cy, 10 * s, 3.4 * s);
  },
  rogue(ctx, cx, cy, s) {
    body(ctx, cx, cy, s, '#2e3440', '#9fb4c0'); head(ctx, cx, cy, s, '#e8b88a');
    ctx.fillStyle = '#1d222b'; // deep hood + mask
    ctx.beginPath(); ctx.moveTo(cx - 11 * s, cy - 10 * s); ctx.quadraticCurveTo(cx - 2 * s, cy - 31 * s, cx + 11 * s, cy - 11 * s);
    ctx.quadraticCurveTo(cx, cy - 16 * s, cx - 11 * s, cy - 10 * s); ctx.fill();
    ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#39424f'; ctx.fillRect(cx - 7 * s, cy - 14 * s, 14 * s, 5 * s);
    ctx.strokeStyle = '#dfe9ec'; ctx.lineWidth = 2.8 * s; ctx.lineCap = 'round'; // daggers
    ctx.beginPath(); ctx.moveTo(cx + 12 * s, cy + 4 * s); ctx.lineTo(cx + 21 * s, cy - 6 * s);
    ctx.moveTo(cx - 12 * s, cy + 6 * s); ctx.lineTo(cx - 20 * s, cy - 2 * s); ctx.stroke();
    ctx.fillStyle = '#f6b73c'; ctx.beginPath(); ctx.arc(cx, cy + 6 * s, 2.6 * s, 0, 7); ctx.fill();
  },
  husk(ctx, cx, cy, s) {
    body(ctx, cx, cy, s, '#4b2a63', '#7a5a8f'); head(ctx, cx, cy, s, '#b8a8c8');
    ctx.strokeStyle = '#d8cdb8'; ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round'; // horns
    ctx.beginPath(); ctx.moveTo(cx - 7 * s, cy - 22 * s); ctx.quadraticCurveTo(cx - 16 * s, cy - 26 * s, cx - 17 * s, cy - 34 * s);
    ctx.moveTo(cx + 7 * s, cy - 22 * s); ctx.quadraticCurveTo(cx + 16 * s, cy - 26 * s, cx + 17 * s, cy - 34 * s); ctx.stroke();
    ctx.fillStyle = '#ff5a3c'; // ember eyes
    ctx.beginPath(); ctx.arc(cx - 3 * s, cy - 16 * s, 1.7 * s, 0, 7); ctx.arc(cx + 3 * s, cy - 16 * s, 1.7 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#9a8a7a'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(cx + 13 * s, cy + 8 * s); ctx.lineTo(cx + 21 * s, cy - 10 * s); ctx.stroke();
  },
  spitter(ctx, cx, cy, s, time) {
    ctx.fillStyle = '#5d7a3a'; // bulbous sac body
    ctx.beginPath(); ctx.ellipse(cx, cy + 4 * s, 16 * s, 17 * s, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#7a9a4a';
    ctx.beginPath(); ctx.ellipse(cx - 4 * s, cy - 2 * s, 9 * s, 11 * s, 0, 0, 7); ctx.fill();
    const swell = 1 + Math.sin(time / 500) * 0.12;
    ctx.fillStyle = '#a8c85a'; // throat sac
    ctx.beginPath(); ctx.arc(cx + 8 * s, cy - 12 * s, 8 * s * swell, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3d2158'; ctx.beginPath(); ctx.arc(cx + 13 * s, cy - 15 * s, 3 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath(); ctx.arc(cx + 5 * s, cy - 18 * s, 1.8 * s, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(168,200,90,0.8)';
    for (const [ox, oy] of [[-10, 8], [2, 14], [-4, -8]]) {
      ctx.beginPath(); ctx.arc(cx + ox * s, cy + oy * s, 2.6 * s, 0, 7); ctx.fill();
    }
  },
  wraith(ctx, cx, cy, s, time) {
    const bob = Math.sin(time / 450 + cx) * 2.4;
    cy += bob;
    ctx.fillStyle = 'rgba(90,60,140,0.92)'; // tattered ghost robe
    ctx.beginPath();
    ctx.moveTo(cx - 13 * s, cy + 20 * s);
    for (let i = 0; i < 4; i++) {
      ctx.lineTo(cx - 13 * s + (i * 2 + 1) * 3.4 * s, cy + 13 * s);
      ctx.lineTo(cx - 13 * s + (i * 2 + 2) * 3.4 * s, cy + 20 * s);
    }
    ctx.quadraticCurveTo(cx + 14 * s, cy - 6 * s, cx + 7 * s, cy - 12 * s);
    ctx.lineTo(cx - 7 * s, cy - 12 * s);
    ctx.quadraticCurveTo(cx - 14 * s, cy - 6 * s, cx - 13 * s, cy + 20 * s);
    ctx.fill(); ctx.strokeStyle = '#2a1745'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#241233'; // hollow hood
    ctx.beginPath(); ctx.arc(cx, cy - 16 * s, 9 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#bfefff'; // pale eyes
    ctx.beginPath(); ctx.arc(cx - 3.4 * s, cy - 16 * s, 1.9 * s, 0, 7); ctx.arc(cx + 3.4 * s, cy - 16 * s, 1.9 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#cbb8e8'; ctx.lineWidth = 2.2 * s; ctx.lineCap = 'round'; // claws
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + side * 13 * s, cy + (2 + i * 3) * s);
        ctx.lineTo(cx + side * 20 * s, cy + (-2 + i * 4) * s); ctx.stroke();
      }
    }
  },
  brute(ctx, cx, cy, s) {
    s *= 1.18;
    body(ctx, cx, cy, s, '#3d2158', '#ff7a3c'); head(ctx, cx, cy, s, '#a890b8');
    ctx.fillStyle = '#2a1745'; // massive pauldrons
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(cx + side * 15 * s, cy - 8 * s, 9 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.strokeStyle = '#ff7a3c'; ctx.lineWidth = 2 * s; // ember cracks
    ctx.beginPath(); ctx.moveTo(cx - 6 * s, cy - 2 * s); ctx.lineTo(cx - 2 * s, cy + 6 * s); ctx.lineTo(cx - 7 * s, cy + 13 * s);
    ctx.moveTo(cx + 5 * s, cy); ctx.lineTo(cx + 8 * s, cy + 9 * s); ctx.stroke();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath(); ctx.arc(cx - 3 * s, cy - 16 * s, 1.8 * s, 0, 7); ctx.arc(cx + 3 * s, cy - 16 * s, 1.8 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7a4a20'; ctx.lineWidth = 4 * s; ctx.lineCap = 'round'; // maul
    ctx.beginPath(); ctx.moveTo(cx + 16 * s, cy + 12 * s); ctx.lineTo(cx + 22 * s, cy - 12 * s); ctx.stroke();
    ctx.fillStyle = '#5a4632'; ctx.fillRect(cx + 15 * s, cy - 22 * s, 15 * s, 12 * s);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.strokeRect(cx + 15 * s, cy - 22 * s, 15 * s, 12 * s);
  },
  herald(ctx, cx, cy, s, time) {
    s *= 1.14;
    ctx.fillStyle = 'rgba(61,33,88,0.9)'; // ash wings / cape
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 6 * s, cy - 10 * s);
      ctx.quadraticCurveTo(cx + side * 30 * s, cy - 26 * s, cx + side * 26 * s, cy + 4 * s);
      ctx.quadraticCurveTo(cx + side * 18 * s, cy - 2 * s, cx + side * 20 * s, cy + 16 * s);
      ctx.quadraticCurveTo(cx + side * 10 * s, cy + 8 * s, cx + side * 8 * s, cy + 18 * s);
      ctx.closePath(); ctx.fill();
    }
    body(ctx, cx, cy, s, '#2a1745', '#ff7a3c'); head(ctx, cx, cy, s, '#c8b4d8');
    ctx.fillStyle = '#1d102e'; // cinder crown
    ctx.beginPath();
    ctx.moveTo(cx - 9 * s, cy - 21 * s);
    for (let i = 0; i < 5; i++) {
      ctx.lineTo(cx - 9 * s + (i * 2 + 1) * 1.9 * s, cy - (i === 2 ? 38 : 32) * s);
      ctx.lineTo(cx - 9 * s + (i * 2 + 2) * 1.9 * s, cy - 21 * s);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath(); ctx.arc(cx - 3 * s, cy - 16 * s, 1.9 * s, 0, 7); ctx.arc(cx + 3 * s, cy - 16 * s, 1.9 * s, 0, 7); ctx.fill();
    const pulse = 0.6 + Math.sin(time / 280) * 0.35; // burning brand
    ctx.strokeStyle = `rgba(255,110,30,${pulse})`; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + 15 * s, cy + 8 * s); ctx.lineTo(cx + 24 * s, cy - 18 * s); ctx.stroke();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.moveTo(cx + 15 * s, cy + 8 * s); ctx.lineTo(cx + 24 * s, cy - 18 * s); ctx.stroke();
  },
};

function drawUnit(ctx, unit, view) {
  const cx = (unit.px + 0.5) * TILE;
  const cy = (unit.py + 0.5) * TILE + 4;
  const s = 1;
  ctx.save();
  // ground shadow + side ring
  ctx.fillStyle = 'rgba(40,26,14,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 21, 19, 6.5, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#14635d' : '#7a2e8f';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 21, 19, 6.5, 0, 0, 7); ctx.stroke();
  if (unit.side === 'player' && unit.acted && view.phase === 'player') ctx.globalAlpha = 0.55;
  if (unit.flash > 0) { ctx.shadowColor = '#ff4a30'; ctx.shadowBlur = 18 * unit.flash; }
  PAINTERS[unit.cls](ctx, cx, cy, s, view.time);
  ctx.restore();

  // HP bar + numbers (always readable, even shrunk)
  const w = 44, hx = cx - w / 2, hy = cy - 40;
  ctx.fillStyle = 'rgba(30,20,12,0.88)';
  ctx.beginPath(); ctx.roundRect(hx - 2, hy - 2, w + 4, 11, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57c46a' : frac > 0.25 ? '#f0a03c' : '#e04a35';
  if (frac > 0) { ctx.beginPath(); ctx.roundRect(hx, hy, w * frac, 7, 3); ctx.fill(); }
  ctx.fillStyle = '#fff8e6'; ctx.font = 'bold 10.5px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(`${Math.max(0, unit.hp)}`, cx, hy + 6.5);
  // class glyph badge
  ctx.fillStyle = unit.side === 'player' ? '#14635d' : '#4b2a63';
  ctx.beginPath(); ctx.arc(cx + 21, cy + 17, 9.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#fff8e6'; ctx.font = '12px Georgia, serif';
  ctx.fillText(CLASSES[unit.cls].glyph, cx + 21, cy + 21.5);
  // status pips
  const statuses = Object.keys(unit.statuses);
  statuses.forEach((st, i) => {
    const icons = { burn: '🔥', poison: '☠', shield: '🛡', blessed: '✚', smoked: '💨' };
    ctx.font = '11px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText(icons[st] || '•', cx - 26 + i * 13, cy + 24);
  });
  if (unit.side === 'player' && unit.acted && view.phase === 'player') {
    ctx.fillStyle = '#2b2118'; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('✓', cx - 21, cy - 30);
  }
}

/* ---------------- the board ---------------- */

export function drawBoard(ctx, state, view) {
  const { time } = view;
  ctx.clearRect(0, 0, BOARD_W * TILE, BOARD_H * TILE);
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      tileBase(ctx, state.grid[y][x], x, y);
      drawTerrainDetail(ctx, state.grid[y][x], x, y, time);
    }
  }

  // danger overlay (enemy threat) — faint red wash under everything else
  if (view.danger) {
    ctx.fillStyle = 'rgba(200,50,40,0.13)';
    for (const k of view.danger) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    }
  }
  // movement range — translucent teal with a dotted edge, board stays visible
  if (view.reachable) {
    for (const tile of view.reachable.values()) {
      ctx.fillStyle = 'rgba(27,138,125,0.34)';
      ctx.beginPath(); ctx.roundRect(tile.x * TILE + 2.5, tile.y * TILE + 2.5, TILE - 5, TILE - 5, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(15,79,73,0.85)'; ctx.lineWidth = 1.8; ctx.setLineDash([5, 4]); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // attack / ability target tiles — red corner brackets, never a solid wash
  if (view.targetTiles) {
    ctx.strokeStyle = '#d84a35'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    for (const t of view.targetTiles) {
      const px = t.x * TILE, py = t.y * TILE, c = 13, m = 4;
      for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(px + sx * TILE + (sx ? -m : m) + dx * c, py + sy * TILE + (sy ? -m : m));
        ctx.lineTo(px + sx * TILE + (sx ? -m : m), py + sy * TILE + (sy ? -m : m));
        ctx.lineTo(px + sx * TILE + (sx ? -m : m), py + sy * TILE + (sy ? -m : m) + dy * c);
        ctx.stroke();
      }
    }
  }
  // path preview arrows
  if (view.pathPreview && view.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,248,230,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.setLineDash([1, 9]);
    ctx.beginPath();
    view.pathPreview.forEach((t, i) => {
      const cx = (t.x + 0.5) * TILE, cy = (t.y + 0.5) * TILE;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // grid ink
  ctx.strokeStyle = 'rgba(70,50,28,0.28)'; ctx.lineWidth = 1;
  for (let x = 0; x <= BOARD_W; x++) { ctx.beginPath(); ctx.moveTo(x * TILE, 0); ctx.lineTo(x * TILE, BOARD_H * TILE); ctx.stroke(); }
  for (let y = 0; y <= BOARD_H; y++) { ctx.beginPath(); ctx.moveTo(0, y * TILE); ctx.lineTo(BOARD_W * TILE, y * TILE); ctx.stroke(); }

  // units, back row first
  const sorted = state.units.filter((u) => u.hp > 0).sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, unit, view);

  // selection ring / active enemy ring / forecast crosshair / hover
  const ring = (unit, color, width) => {
    const cx = (unit.px + 0.5) * TILE, cy = (unit.py + 0.5) * TILE + 4;
    const pulse = 1 + Math.sin(time / 220) * 0.05;
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.ellipse(cx, cy + 21, 24 * pulse, 9 * pulse, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = color;
    const bobY = cy - 52 + Math.sin(time / 260) * 3;
    ctx.beginPath(); ctx.moveTo(cx - 7, bobY); ctx.lineTo(cx + 7, bobY); ctx.lineTo(cx, bobY + 9); ctx.closePath(); ctx.fill();
  };
  if (view.selected) ring(view.selected, '#ffb52e', 3.6);
  if (view.activeEnemy) ring(view.activeEnemy, '#ff5a8a', 3.6);
  if (view.forecastTarget && view.forecastTarget.hp > 0) {
    const cx = (view.forecastTarget.px + 0.5) * TILE, cy = (view.forecastTarget.py + 0.5) * TILE;
    ctx.strokeStyle = '#d84a35'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 27, 0, 7); ctx.stroke();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 30, cy + dy * 30); ctx.lineTo(cx + dx * 38, cy + dy * 38); ctx.stroke();
    }
  }
  if (view.hover) {
    ctx.strokeStyle = 'rgba(255,248,230,0.95)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(view.hover.x * TILE + 2, view.hover.y * TILE + 2, TILE - 4, TILE - 4, 7); ctx.stroke();
  }

  // drifting embers over the dusk field
  ctx.fillStyle = 'rgba(255,170,60,0.75)';
  for (let i = 0; i < 26; i++) {
    const ex = (hash(i, 7) * BOARD_W * TILE + time / (26 + i * 3)) % (BOARD_W * TILE);
    const ey = (hash(i, 13) * BOARD_H * TILE - time / (60 + i * 5)) % (BOARD_H * TILE);
    ctx.beginPath(); ctx.arc(ex, ey < 0 ? ey + BOARD_H * TILE : ey, 1.7, 0, 7); ctx.fill();
  }

  // floating combat text + projectiles
  for (const fx of view.effects) {
    if (fx.kind === 'projectile') {
      const t = Math.min(1, fx.t);
      const x = (fx.fromX + (fx.toX - fx.fromX) * t + 0.5) * TILE;
      const y = (fx.fromY + (fx.toY - fx.fromY) * t + 0.5) * TILE - Math.sin(t * Math.PI) * 26;
      ctx.fillStyle = fx.color || '#ffd98a';
      ctx.shadowColor = fx.color || '#ffb52e'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    } else if (fx.kind === 'burst') {
      const cx = (fx.x + 0.5) * TILE, cy = (fx.y + 0.5) * TILE;
      ctx.strokeStyle = fx.color || '#ff7a3c'; ctx.lineWidth = 3.4;
      ctx.globalAlpha = Math.max(0, 1 - fx.t);
      ctx.beginPath(); ctx.arc(cx, cy, 8 + fx.t * 34, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      const cx = (fx.x + 0.5) * TILE;
      const cy = fx.y * TILE - 6 - fx.t * 34;
      ctx.globalAlpha = Math.max(0, 1 - fx.t * 0.85);
      ctx.font = `bold ${fx.big ? 25 : 19}px Georgia, serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(30,20,12,0.9)';
      ctx.strokeText(fx.text, cx, cy);
      ctx.fillStyle = fx.color || '#fff8e6';
      ctx.fillText(fx.text, cx, cy);
      ctx.globalAlpha = 1;
    }
  }

  // dusk vignette
  const grad = ctx.createRadialGradient(406, 290, 320, 406, 290, 640);
  grad.addColorStop(0, 'rgba(40,20,60,0)');
  grad.addColorStop(1, 'rgba(40,20,60,0.30)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, BOARD_W * TILE, BOARD_H * TILE);
}
