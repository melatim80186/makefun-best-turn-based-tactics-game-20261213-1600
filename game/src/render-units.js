// Glassharbor Tactics — unit figures.
// Every fighter is a drawn vector silhouette with a signature prop:
// the Warden's tower shield, the Lancer's long spear, the Arbalist's
// crossbow, the Tidecaller's staff, the Sapper's bomb pack, the
// Skirmisher's twin knives; husks, spitters, brutes, wraiths, acolytes
// and the crowned Captain on the reef side. Team rings and HP bars
// keep the board readable at screenshot size.

import { TILE } from './classes-and-enemies.js';

function poly(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fill();
}

function circle(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function line(ctx, x0, y0, x1, y1, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}

// Draw one figure centred at (cx, cy) with feet near cy+22*s.
// `s` scales the whole figure (1 = board size, ~1.4 = portrait).
export function drawFigure(ctx, unit, cx, cy, s) {
  const def = unit.def;
  const c = def.color, d = def.dark;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // soft shadow
  ctx.fillStyle = 'rgba(10,30,40,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 23, 19, 6, 0, 0, Math.PI * 2); ctx.fill();

  if (unit.side === 'crew' && unit.kind !== 'cart') {
    const skin = '#f2c79b';
    // legs + body tunic
    poly(ctx, [[-8, 22], [-3, 22], [-4, 8], [-9, 8]], '#37474f');
    poly(ctx, [[3, 22], [8, 22], [9, 8], [4, 8]], '#37474f');
    poly(ctx, [[-11, 10], [11, 10], [8, -12], [-8, -12]], c);
    poly(ctx, [[-11, 10], [11, 10], [10, 4], [-10, 4]], d);
    circle(ctx, 0, -19, 8, skin);
    switch (unit.kind) {
      case 'warden': {
        // helmet + tower shield with a wave crest
        ctx.fillStyle = '#90a4ae';
        ctx.beginPath(); ctx.arc(0, -20, 8.5, Math.PI, 0); ctx.fill();
        poly(ctx, [[-17, -8], [3, -12], [3, 14], [-7, 22], [-17, 14]], '#607d8b');
        poly(ctx, [[-14, -5], [0, -8], [0, 12], [-7, 18], [-14, 12]], c);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(-7, 2, 5, Math.PI * 0.15, Math.PI * 0.95); ctx.stroke();
        line(ctx, 12, -6, 19, 8, '#cfd8dc', 3.4); // short sword
        break;
      }
      case 'lancer': {
        poly(ctx, [[-3, -30], [3, -30], [1, -22], [-1, -22]], '#ffecb3'); // plume
        line(ctx, -16, 16, 20, -30, '#8d6e63', 3.6); // the long lance
        poly(ctx, [[20, -30], [15, -24], [23, -22]], '#eceff1');
        poly(ctx, [[-15, -2], [-6, -6], [-6, 8], [-15, 10]], d); // buckler
        break;
      }
      case 'arbalist': {
        poly(ctx, [[-9, -14], [0, -29], [9, -14], [5, -12], [-5, -12]], d); // hood
        line(ctx, -2, -4, 20, -8, '#6d4c41', 4);   // crossbow stock
        line(ctx, 17, -19, 19, 3, '#6d4c41', 3.4); // bow arms
        line(ctx, 17, -19, 19, 3, '#eceff1', 1.2); // string
        line(ctx, 2, -5, 22, -8, '#ffe082', 2);    // bolt
        break;
      }
      case 'tidecaller': {
        poly(ctx, [[-10, -16], [10, -16], [6, -24], [-6, -24]], '#bbdefb'); // circlet band
        line(ctx, 13, 20, 16, -28, '#5d4037', 3.4); // staff
        circle(ctx, 16, -31, 5.5, '#4fc3f7');
        ctx.strokeStyle = '#b3e5fc'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(-4, 0, 11, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
        ctx.beginPath(); ctx.arc(-4, 6, 8, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
        break;
      }
      case 'sapper': {
        circle(ctx, -11, -4, 9, d);                 // bomb pack
        circle(ctx, -14, -13, 4.5, '#263238');
        circle(ctx, -8, -15, 4, '#37474f');
        line(ctx, -14, -17, -12, -22, '#ffc94d', 2); // fuse spark
        circle(ctx, 13, -2, 7, '#263238');           // bomb in hand
        ctx.strokeStyle = '#eceff1'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(13, -2, 7, Math.PI * 1.1, Math.PI * 1.7); ctx.stroke();
        poly(ctx, [[-8, -22], [8, -22], [8, -17], [-8, -17]], '#ffecb3'); // cap
        break;
      }
      case 'skirmisher': {
        poly(ctx, [[-9, -13], [9, -13], [4, -25], [-6, -25]], d); // hood
        poly(ctx, [[-12, -8], [-22, 2], [-10, 0]], '#ffecb3');    // scarf tail
        line(ctx, -9, 0, -20, 10, '#eceff1', 3);   // twin knives
        line(ctx, 9, 0, 20, 10, '#eceff1', 3);
        poly(ctx, [[-20, 10], [-16, 4], [-13, 9]], '#cfd8dc');
        poly(ctx, [[20, 10], [16, 4], [13, 9]], '#cfd8dc');
        break;
      }
      default: break;
    }
  } else if (unit.kind === 'cart') {
    // lantern cart: wooden bed, big glowing lantern, spoked wheels
    poly(ctx, [[-20, 6], [20, 6], [16, 16], [-16, 16]], '#8d6e63');
    poly(ctx, [[-20, 6], [20, 6], [19, 0], [-19, 0]], '#a1887f');
    line(ctx, -14, 0, -14, -22, '#5d4037', 3.4);
    line(ctx, 14, 0, 14, -22, '#5d4037', 3.4);
    line(ctx, -16, -22, 16, -22, '#5d4037', 3.4);
    const glow = ctx.createRadialGradient(0, -13, 2, 0, -13, 20);
    glow.addColorStop(0, 'rgba(255,236,179,0.95)');
    glow.addColorStop(1, 'rgba(255,201,77,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, -13, 20, 0, Math.PI * 2); ctx.fill();
    poly(ctx, [[-7, -21], [7, -21], [9, -6], [-9, -6]], '#ffc94d');
    poly(ctx, [[-4, -18], [4, -18], [5, -9], [-5, -9]], '#fff8e1');
    for (const wx of [-14, 14]) {
      circle(ctx, wx, 19, 7, '#4e342e');
      circle(ctx, wx, 19, 3, '#bcaaa4');
      line(ctx, wx - 6, 19, wx + 6, 19, '#bcaaa4', 1.8);
      line(ctx, wx, 13, wx, 25, '#bcaaa4', 1.8);
    }
  } else {
    // ---- reef side ----
    switch (unit.kind) {
      case 'husk': {
        poly(ctx, [[-14, 20], [14, 20], [10, -6], [-10, -6]], d);
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(0, -8, 14, Math.PI, 0); ctx.fill(); // shell dome
        ctx.strokeStyle = d; ctx.lineWidth = 2.2;
        for (const off of [-8, 0, 8]) {
          ctx.beginPath(); ctx.arc(off, -8, 6, Math.PI, 0); ctx.stroke();
        }
        circle(ctx, -4, -4, 2.2, '#311b92');
        circle(ctx, 4, -4, 2.2, '#311b92');
        line(ctx, -12, 8, -20, 16, d, 4);  // claws
        line(ctx, 12, 8, 20, 16, d, 4);
        break;
      }
      case 'spitter': {
        poly(ctx, [[-10, 20], [10, 20], [7, -2], [-7, -2]], d);
        circle(ctx, 0, 4, 13, c);            // acid sac belly
        circle(ctx, -4, 0, 4, '#e1bee7');
        circle(ctx, 5, 8, 3, '#e1bee7');
        circle(ctx, 0, -14, 8, c);           // head
        poly(ctx, [[2, -12], [20, -16], [20, -10], [4, -8]], d); // spit tube
        circle(ctx, 20, -13, 3, '#aeea00');
        circle(ctx, -3, -16, 2, '#311b92');
        break;
      }
      case 'brute': {
        poly(ctx, [[-17, 22], [17, 22], [14, -14], [-14, -14]], d);
        poly(ctx, [[-17, 22], [17, 22], [16, 10], [-16, 10]], c);
        circle(ctx, -15, -12, 8, c);         // shoulder boulders
        circle(ctx, 15, -12, 8, c);
        circle(ctx, 0, -20, 8.5, '#b39ddb');
        poly(ctx, [[-8, -26], [-14, -34], [-4, -29]], '#eceff1'); // horns
        poly(ctx, [[8, -26], [14, -34], [4, -29]], '#eceff1');
        circle(ctx, -3, -20, 1.8, '#311b92');
        circle(ctx, 3, -20, 1.8, '#311b92');
        line(ctx, -16, -4, -23, 14, d, 7);   // tree-trunk arms
        line(ctx, 16, -4, 23, 14, d, 7);
        break;
      }
      case 'wraith': {
        poly(ctx, [[0, -30], [13, 20], [5, 14], [0, 21], [-5, 14], [-13, 20]], d);
        poly(ctx, [[0, -30], [9, 8], [-9, 8]], c);
        circle(ctx, 0, -18, 7, '#1a1033');
        circle(ctx, -2.6, -18, 1.7, '#80deea'); // glowing eyes
        circle(ctx, 2.6, -18, 1.7, '#80deea');
        line(ctx, -8, 2, -18, 12, '#eceff1', 2.6);
        line(ctx, 8, 2, 18, 12, '#eceff1', 2.6);
        break;
      }
      case 'acolyte': {
        poly(ctx, [[-11, 21], [11, 21], [7, -12], [-7, -12]], d);
        poly(ctx, [[-11, 21], [11, 21], [9, 8], [-9, 8]], c);
        circle(ctx, 0, -18, 8, '#d1c4e9');
        poly(ctx, [[-8, -20], [0, -32], [8, -20], [4, -17], [-4, -17]], d); // cowl
        circle(ctx, -2.6, -17, 1.6, '#311b92');
        circle(ctx, 2.6, -17, 1.6, '#311b92');
        line(ctx, 12, 18, 15, -24, '#4a2a8a', 3.2); // staff
        circle(ctx, 15, -27, 5, '#ce93d8');
        break;
      }
      case 'boss': {
        poly(ctx, [[-16, 22], [16, 22], [12, -14], [-12, -14]], d);
        poly(ctx, [[-16, 22], [16, 22], [14, 6], [-14, 6]], c);
        poly(ctx, [[-18, -10], [-24, 20], [-14, 20], [-12, -6]], '#311b92'); // cape
        poly(ctx, [[18, -10], [24, 20], [14, 20], [12, -6]], '#311b92');
        circle(ctx, 0, -21, 9, '#b39ddb');
        poly(ctx, [[-9, -27], [-9, -36], [-4, -30], [0, -38], [4, -30], [9, -36], [9, -27]], '#ffc94d'); // crown
        circle(ctx, -3, -21, 1.9, '#311b92');
        circle(ctx, 3, -21, 1.9, '#311b92');
        line(ctx, 16, 20, 19, -26, '#90a4ae', 3.6); // trident shaft
        line(ctx, 13, -26, 13, -36, '#cfd8dc', 2.6);
        line(ctx, 19, -26, 19, -38, '#cfd8dc', 2.6);
        line(ctx, 25, -26, 25, -36, '#cfd8dc', 2.6);
        line(ctx, 13, -26, 25, -26, '#cfd8dc', 2.6);
        break;
      }
      default: break;
    }
  }
  ctx.restore();
}

const STATUS_GLYPHS = [
  ['burn', 'B', '#e2571e'], ['stun', 'S', '#b8860b'], ['marked', 'M', '#c2185b'],
  ['slowed', '~', '#00838f'], ['buff', 'F', '#6a1b9a'],
];

// Draw all units with team rings, HP bars, status pips, overwatch eye,
// active/hover rings and name labels. ui: { activeId, hoverUnit, time }
export function drawUnits(ctx, state, ui) {
  const sorted = state.units.filter(u => u.alive)
    .sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) {
    const cx = unit.drawX * TILE + TILE / 2;
    const cy = unit.drawY * TILE + TILE / 2 - 2;
    const isActive = unit.id === ui.activeId;
    const isHover = ui.hoverUnit === unit;
    // team ring
    ctx.strokeStyle = unit.side === 'crew' ? '#ff6b4a' : '#7c4dff';
    ctx.lineWidth = isActive ? 4 : 2.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 23, 21, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (isActive) {
      const pulse = 24 + Math.sin(ui.time * 5) * 2.5;
      ctx.strokeStyle = '#ffc94d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 23, pulse, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      // bouncing chevron
      const bob = Math.sin(ui.time * 5) * 3;
      poly(ctx, [[cx - 8, cy - 52 + bob], [cx + 8, cy - 52 + bob], [cx, cy - 42 + bob]], '#ffc94d');
    }
    if (isHover && !isActive) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 23, 24, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const lungeX = unit.lunge > 0 ? Math.sin(unit.lunge * Math.PI) * 6 : 0;
    drawFigure(ctx, unit, cx + lungeX, cy, unit.kind === 'boss' || unit.kind === 'brute' ? 1.12 : 1);
    if (unit.flash > 0) {
      ctx.globalAlpha = unit.flash * 0.55;
      circle(ctx, cx, cy - 4, 24, '#ffffff');
      ctx.globalAlpha = 1;
    }
    // HP bar
    const bw = 46, bx = cx - bw / 2, by = cy - 40;
    ctx.fillStyle = 'rgba(8,30,40,0.75)';
    ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, 9);
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = unit.side === 'crew'
      ? (frac > 0.5 ? '#37b878' : frac > 0.25 ? '#ffb020' : '#e53935')
      : '#9575cd';
    ctx.fillRect(bx, by, bw * frac, 6);
    if (unit.status.shield > 0) {
      const sf = Math.min(1, unit.status.shield / unit.maxHp);
      ctx.fillStyle = '#64b5f6';
      ctx.fillRect(bx, by, bw * sf, 2.6);
    }
    ctx.font = '900 10.5px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8,30,40,0.85)';
    const hpText = unit.hp + '/' + unit.maxHp;
    ctx.strokeText(hpText, cx, by - 3);
    ctx.fillStyle = '#fff';
    ctx.fillText(hpText, cx, by - 3);
    // status pips
    let px = cx - 22;
    for (const [name, glyph, color] of STATUS_GLYPHS) {
      if (unit.status[name] > 0) {
        circle(ctx, px + 7, cy + 14, 7.5, color);
        ctx.fillStyle = '#fff';
        ctx.font = '900 9.5px "Trebuchet MS", sans-serif';
        ctx.fillText(glyph, px + 7, cy + 17.5);
        px += 16;
      }
    }
    if (unit.status.overwatch > 0) {
      // drawn eye icon
      const ex = cx + 22, ey = cy - 26;
      ctx.fillStyle = '#263238';
      ctx.beginPath(); ctx.ellipse(ex, ey, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
      circle(ctx, ex, ey, 3.6, '#ffc94d');
      circle(ctx, ex, ey, 1.7, '#263238');
    }
    if (isActive) {
      ctx.font = '900 13px "Trebuchet MS", sans-serif';
      const label = unit.name === unit.def.name ? unit.name
        : unit.name + ' · ' + unit.def.name;
      const w = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(8,30,40,0.82)';
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, cy + 30, w, 19, 6);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(label, cx, cy + 44);
    }
  }
}
