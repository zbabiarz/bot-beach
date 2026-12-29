// The Easter egg: click a bot while it's surfing, and ride the wave yourself.
import * as THREE from 'three';
import type { Bot } from '../state';
import { bestAt, setBest } from '../records';
import { Character, poseFor } from '../world/character';
import { surfGame, type Rider } from './game.js';
import look from './game.css?inline';
import stage from './stage.html?raw';

const saved = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key: string, v: string) => { try { localStorage.setItem(key, v); } catch { /* private window */ } };

/** The bot itself, standing sideways on its own board. The game's boards point along x, the beach's along z. */
function rider(c: Character): Rider {
  const body = new THREE.Group(), board = new THREE.Group();
  board.add(c.board);
  c.board.visible = true;
  body.add(c.root);
  for (const g of [body, board]) { g.scale.setScalar(0.95); g.children[0].rotation.y = Math.PI / 2; }
  let last = 0;
  return {
    body, board,
    pose(crouch, armsUp, grab, lean, t, flail) {
      const p = poseFor('surf', t, 0), s = Math.sin;
      p.legOut = 0.42 + crouch * 0.4;
      // As the feet slide apart the hips come down, so the feet stay on the deck.
      p.y = 0.5 * (Math.cos(p.legOut) - 1) + 0.08;
      p.rx = 0.1 + crouch * 0.3 + grab * 0.35;
      p.rz += lean;
      // Looking back at the camera, so you can see who it is.
      p.hy = -0.65 + s(t * 0.7) * 0.25;
      p.aLz = 1.0 + armsUp * 1.0;
      p.aRz = 1.0 + armsUp * 1.0 * (1 - grab) - grab * 0.8;
      p.aRx -= grab * 0.9;
      if (flail) { p.legL += s(t * 9) * 0.8; p.legR += s(t * 8 + 1) * 0.8; p.aLz += s(t * 11) * 0.8; p.aRz += s(t * 12) * 0.8; p.aLx += s(t * 10); p.aRx -= s(t * 10); }
      const dt = Math.min(0.05, Math.max(0, t - last));
      last = t;
      c.animate(p, 0, 'surf', dt);
    },
  };
}

/** Opens the game over the beach. `done` runs once it has gone, however it was closed. */
export function paddleOut(bot: Bot, seed: number, done: () => void) {
  const box = document.createElement('dialog'), host = document.createElement('div'), root = host.attachShadow({ mode: 'open' });
  box.id = 'surf-game';
  box.setAttribute('aria-label', `Surf game with ${bot.name}`);
  root.innerHTML = `<style>${look}</style>${stage}`;
  root.getElementById('who')!.textContent = `${bot.name} is paddling out`;
  box.append(host);
  document.body.append(box);
  box.showModal();
  const c = new Character(bot.shape, bot.color, seed);
  let game: ReturnType<typeof surfGame> | null = null;
  const end = () => { game?.stop(); c.dispose(); box.remove(); done(); };
  try {
    game = surfGame(root, {
      rider: rider(c), best: bestAt('surf', bot.id), muted: saved('beach-surf-quiet') === '1',
      onMute: (off) => save('beach-surf-quiet', off ? '1' : '0'),
      onScore: (n) => setBest('surf', bot.id, n),
      onLeave: () => box.close(),
    });
  } catch (e) { end(); throw e; }
  // Also covers the phone's own back button, which closes a dialog by itself.
  box.addEventListener('close', end, { once: true });
  root.getElementById('surf-stage')!.focus();
  return game;
}
