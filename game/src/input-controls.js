// Glassharbor Tactics — mouse and keyboard input.
// Click to move/attack, hover for previews, right-click or Esc to
// cancel targeting, arrows/WASD move a keyboard cursor, Enter confirms
// at the cursor, Tab cycles attackable targets, 1-5 pick actions,
// O overwatch, D defend, Space ends the activation, H help, M mute.

import { TILE, COLS, ROWS } from './classes-and-enemies.js';

export function attachInput(canvas, handlers) {
  function tileFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / rect.width * COLS);
    const y = Math.floor((event.clientY - rect.top) / rect.height * ROWS);
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
    return { x, y };
  }

  canvas.addEventListener('mousemove', event => {
    handlers.onHover(tileFromEvent(event));
  });
  canvas.addEventListener('mouseleave', () => handlers.onHover(null));
  canvas.addEventListener('click', event => {
    const tile = tileFromEvent(event);
    if (tile) handlers.onTileClick(tile.x, tile.y);
  });
  canvas.addEventListener('contextmenu', event => {
    event.preventDefault();
    handlers.onCancel();
  });

  window.addEventListener('keydown', event => {
    const k = event.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') { handlers.onCursorMove(0, -1); event.preventDefault(); }
    else if (k === 'arrowdown' || k === 's') { handlers.onCursorMove(0, 1); event.preventDefault(); }
    else if (k === 'arrowleft' || k === 'a') { handlers.onCursorMove(-1, 0); event.preventDefault(); }
    else if (k === 'arrowright' || k === 'd' && event.shiftKey) { handlers.onCursorMove(1, 0); event.preventDefault(); }
    else if (k === 'enter') handlers.onConfirmCursor();
    else if (k === 'tab') { handlers.onCycleTarget(); event.preventDefault(); }
    else if (k === ' ') { handlers.onEndActivation(); event.preventDefault(); }
    else if (k === 'escape') handlers.onCancel();
    else if (k === 'o') handlers.onAction('overwatch');
    else if (k === 'd') handlers.onAction('defend');
    else if (k === 'r') handlers.onAction('rewind');
    else if (k === 'h') handlers.onHelp();
    else if (k === 'm') handlers.onMute();
    else if (['1', '2', '3', '4', '5'].includes(k)) handlers.onAction('slot' + k);
  });

  return { tileSize: TILE };
}
