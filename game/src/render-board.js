// Glassharbor Tactics — the harbor board.
// Detailed terrain (plank grain, tide foam, kelp fronds, gantry rails,
// stone blocks, braced crates, steaming vents, a glowing beacon) drawn
// under crisp grid lines, then tactical overlays that never hide the
// board: translucent move tiles, attack rings, ability areas, hover
// path, and the dashed enemy-intent line.

import { TILE, COLS, ROWS } from './classes-and-enemies.js';
import { key } from './terrain-and-sight.js';

// Stable per-tile pseudo-random for decoration that never flickers.
function tileRand(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 1274126177) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function drawTerrainTile(ctx, state, x, y, time) {
  const px = x * TILE, py = y * TILE;
  const t = state.tiles[y][x];
  const checker = (x + y) % 2 === 0;
  // base dock planks
  ctx.fillStyle = checker ? '#e3c491' : '#dcb87e';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(146,110,60,0.55)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(px, py + i * TILE / 3);
    ctx.lineTo(px + TILE, py + i * TILE / 3);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(120,88,44,0.5)';
  for (let i = 0; i < 3; i++) {
    const nx = px + 6 + tileRand(x, y, i) * (TILE - 12);
    const ny = py + 6 + tileRand(x, y, i + 9) * (TILE - 12);
    ctx.beginPath(); ctx.arc(nx, ny, 1.6, 0, Math.PI * 2); ctx.fill();
  }

  if (t === '~') {
    // shallow tide over the boards
    ctx.fillStyle = 'rgba(23,112,138,0.78)';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(224,247,250,0.8)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 20 + Math.sin(time * 2 + x + i) * 2;
      ctx.beginPath();
      for (let wx = 0; wx <= TILE; wx += 8) {
        const yy = wy + Math.sin((wx / TILE) * Math.PI * 2 + time * 3 + i * 2) * 2.4;
        if (wx === 0) ctx.moveTo(px + wx, yy); else ctx.lineTo(px + wx, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '800 10px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TIDE 2', px + 4, py + TILE - 5);
  } else if (t === 'k') {
    // kelp grove: teal pool with fronds
    ctx.fillStyle = 'rgba(18,110,96,0.55)';
    ctx.fillRect(px, py, TILE, TILE);
    for (let i = 0; i < 7; i++) {
      const fx = px + 8 + tileRand(x, y, i + 20) * (TILE - 16);
      const fh = 24 + tileRand(x, y, i + 30) * 30;
      const sway = Math.sin(time * 1.6 + i + x) * 3;
      ctx.strokeStyle = i % 2 ? '#1b8a5a' : '#27ae60';
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx, py + TILE - 4);
      ctx.quadraticCurveTo(fx + sway, py + TILE - fh * 0.6, fx + sway * 1.6, py + TILE - fh);
      ctx.stroke();
      ctx.fillStyle = '#58d68d';
      ctx.beginPath(); ctx.arc(fx + sway * 1.6, py + TILE - fh, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(8,60,44,0.9)';
    ctx.font = '900 10px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('COVER', px + 4, py + 13);
  } else if (t === 'g') {
    // high gantry: raised platform with rails and a height marker
    ctx.fillStyle = '#a1887f';
    ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = '#bcaaa4';
    ctx.fillRect(px + 7, py + 7, TILE - 14, TILE - 14);
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10);
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 5 + i * (TILE - 10) / 4, py + 5);
      ctx.lineTo(px + 5 + i * (TILE - 10) / 4, py + 13);
      ctx.stroke();
    }
    ctx.fillStyle = '#4e342e';
    ctx.font = '900 11px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('HIGH +1', px + 6, py + TILE - 7);
  } else if (t === '#') {
    // stone wall block
    ctx.fillStyle = '#546e7a';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = '#78909c';
    ctx.fillRect(px + 2, py + 2, TILE - 4, 18);
    ctx.strokeStyle = '#37474f';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.beginPath();
    ctx.moveTo(px + 2, py + 24); ctx.lineTo(px + TILE - 2, py + 24);
    ctx.moveTo(px + 2, py + 46); ctx.lineTo(px + TILE - 2, py + 46);
    ctx.moveTo(px + TILE / 2, py + 2); ctx.lineTo(px + TILE / 2, py + 24);
    ctx.moveTo(px + TILE / 3, py + 24); ctx.lineTo(px + TILE / 3, py + 46);
    ctx.moveTo(px + TILE * 2 / 3, py + 46); ctx.lineTo(px + TILE * 2 / 3, py + TILE - 2);
    ctx.stroke();
  } else if (t === 'c' && state.crates[key(x, y)]) {
    // glass crate with cross brace and HP pips
    const hp = state.crates[key(x, y)];
    ctx.fillStyle = '#b2dfdb';
    ctx.fillRect(px + 7, py + 7, TILE - 14, TILE - 14);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(px + 11, py + 11, 16, TILE - 22);
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 4;
    ctx.strokeRect(px + 7, py + 7, TILE - 14, TILE - 14);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 7, py + 7); ctx.lineTo(px + TILE - 7, py + TILE - 7);
    ctx.moveTo(px + TILE - 7, py + 7); ctx.lineTo(px + 7, py + TILE - 7);
    ctx.stroke();
    if (hp < 12) {
      ctx.strokeStyle = 'rgba(38,50,56,0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px + 18, py + 12); ctx.lineTo(px + 30, py + 30); ctx.lineTo(px + 24, py + 46);
      ctx.stroke();
    }
    ctx.fillStyle = '#4e342e';
    ctx.font = '900 10.5px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CRATE ' + hp, px + TILE / 2, py + TILE - 9);
  } else if (t === 'v') {
    // steam vent
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4e342e';
    ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7043';
    ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 7 + Math.sin(time * 6 + x) * 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 3; i++) {
      const rise = ((time * 0.7 + i / 3 + tileRand(x, y, 40)) % 1);
      ctx.globalAlpha = 0.65 * (1 - rise);
      ctx.beginPath();
      ctx.arc(px + TILE / 2 + Math.sin(time * 3 + i * 2) * 5,
        py + TILE / 2 - 8 - rise * 30, 5 + rise * 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#bf360c';
    ctx.font = '900 10px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('VENT 3', px + 4, py + 13);
  } else if (t === 'b') {
    // tide beacon: glowing pillar of light
    const pulse = 0.5 + Math.sin(time * 3) * 0.18;
    const glow = ctx.createRadialGradient(px + TILE / 2, py + TILE / 2, 4,
      px + TILE / 2, py + TILE / 2, 44);
    glow.addColorStop(0, 'rgba(255,213,79,' + (0.75 * pulse + 0.3) + ')');
    glow.addColorStop(1, 'rgba(255,213,79,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 10, py - 10, TILE + 20, TILE + 20);
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + TILE - 12, 18, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(px + TILE / 2 - 4, py + 22, 8, TILE - 34);
    ctx.fillStyle = '#ffc94d';
    ctx.beginPath(); ctx.arc(px + TILE / 2, py + 18, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff8e1';
    ctx.beginPath(); ctx.arc(px + TILE / 2, py + 18, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffb300';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px + TILE / 2, py + 18, 15 + Math.sin(time * 3) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#7a5200';
    ctx.font = '900 10.5px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BEACON', px + TILE / 2, py + TILE - 3);
  }
}

// ui: { reachable:Map, attackIds:Set, abilityTiles:[{x,y}], hover,
//       hoverPath:[{x,y}], cursor:{x,y}, intent:{from,to}, time,
//       overwatchTiles:[{x,y}] }
export function drawBoard(ctx, state, ui) {
  // water backdrop around the dock
  const grad = ctx.createLinearGradient(0, 0, 0, ROWS * TILE);
  grad.addColorStop(0, '#12647e');
  grad.addColorStop(1, '#0b4258');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, state, x, y, ui.time);
  }
  // grid lines stay crisp over everything
  ctx.strokeStyle = 'rgba(62,44,20,0.4)';
  ctx.lineWidth = 1.2;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath(); ctx.moveTo(x * TILE, 0); ctx.lineTo(x * TILE, ROWS * TILE); ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * TILE); ctx.lineTo(COLS * TILE, y * TILE); ctx.stroke();
  }

  // overwatch watched tiles (faint amber) under move tiles
  if (ui.overwatchTiles) {
    ctx.fillStyle = 'rgba(255,201,77,0.08)';
    for (const t of ui.overwatchTiles) ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
  }
  // move range
  if (ui.reachable) {
    for (const t of ui.reachable.values()) {
      ctx.fillStyle = 'rgba(41,182,246,0.27)';
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(2,119,189,0.75)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(1,60,90,0.85)';
      ctx.font = '900 12px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(t.cost), t.x * TILE + TILE - 5, t.y * TILE + 15);
    }
  }
  // ability area preview
  if (ui.abilityTiles && ui.abilityTiles.length) {
    for (const t of ui.abilityTiles) {
      ctx.fillStyle = 'rgba(255,82,82,0.38)';
      ctx.fillRect(t.x * TILE + 1, t.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#c62828';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(t.x * TILE + 1.5, t.y * TILE + 1.5, TILE - 3, TILE - 3);
    }
  }
  // heal / ally target tiles
  if (ui.allyTiles) {
    for (const t of ui.allyTiles) {
      ctx.strokeStyle = '#2e9e6b';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2, 27, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // attackable enemies: red rings with corner ticks
  if (ui.attackIds) {
    for (const unit of state.units) {
      if (!unit.alive || !ui.attackIds.has(unit.id)) continue;
      const cx = unit.drawX * TILE + TILE / 2, cy = unit.drawY * TILE + TILE / 2;
      ctx.strokeStyle = '#e53935';
      ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.arc(cx, cy - 2, 29, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#e53935';
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.fillRect(cx + dx * 29 - 3, cy - 2 + dy * 29 - 3, 6, 6);
      }
    }
  }
  // hover path
  if (ui.hoverPath && ui.hoverPath.length && ui.activeUnit) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.setLineDash([2, 9]);
    ctx.beginPath();
    ctx.moveTo(ui.activeUnit.drawX * TILE + TILE / 2, ui.activeUnit.drawY * TILE + TILE / 2);
    for (const p of ui.hoverPath) ctx.lineTo(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // enemy intent dashed line
  if (ui.intent && ui.intent.from && ui.intent.to) {
    const a = ui.intent.from, b = ui.intent.to;
    const ax = a.x * TILE + TILE / 2, ay = a.y * TILE + TILE / 2;
    const bx = b.x * TILE + TILE / 2, by = b.y * TILE + TILE / 2;
    ctx.strokeStyle = 'rgba(255,82,82,0.95)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -ui.time * 26;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.setLineDash([]);
    // arrowhead
    const ang = Math.atan2(by - ay, bx - ax);
    ctx.fillStyle = '#ff5252';
    ctx.beginPath();
    ctx.moveTo(bx - Math.cos(ang) * 24, by - Math.sin(ang) * 24);
    ctx.lineTo(bx - Math.cos(ang - 0.45) * 40, by - Math.sin(ang - 0.45) * 40);
    ctx.lineTo(bx - Math.cos(ang + 0.45) * 40, by - Math.sin(ang + 0.45) * 40);
    ctx.closePath(); ctx.fill();
    // intent marker over the planner
    ctx.fillStyle = '#4a2a8a';
    ctx.beginPath(); ctx.arc(ax + 24, ay - 30, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd54f';
    ctx.font = '900 14px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', ax + 24, ay - 25);
  }
  // hover / keyboard cursor
  const cursor = ui.hover || ui.cursor;
  if (cursor) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(cursor.x * TILE + 2, cursor.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(16,34,43,0.7)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cursor.x * TILE + 5, cursor.y * TILE + 5, TILE - 10, TILE - 10);
  }
}
