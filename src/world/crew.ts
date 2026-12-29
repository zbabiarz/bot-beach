// Turns each bot's activity into walking, sitting, surfing and waving.
import * as THREE from 'three';
import { activityOf, isResearch, type Activity, type Beach } from '../state';
import { Character, poseFor, punchAt, type Move } from './character';
import type { PoseName } from './layout';
import type { Play } from './props';
import { BLOCKED, roomFor, SAND, sandSpot, SEATS, SPOTS, waveSpot, type Room, type Spot } from './layout';
import { Nav, type P } from './nav';
import { groundHeight } from './scenery';
import { seaHeight } from './sea';
import { inTheWay, newSession, surf, type Session } from './surf';

type Fun = 'surf' | 'volley' | 'chill' | 'gym' | 'stroll' | 'dance' | 'drink';
/** Being called to the table comes before everything else. */
type Doing = Activity | 'huddle';
const SPEED = 2.7, PADDLE = 3.4;
/** Past this line they float instead of wade. */
const DEEP = -6.7;
const UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, 1);
/** What people do on open sand, once the usual places are taken. */
const ON_SAND = { work: 'type', nap: 'nap' } as const;

export interface Surfer {
  id: string;
  body: Character;
  pos: THREE.Vector3;
  yaw: number;
  activity: Doing;
  /** At a job right now, even while sitting in a huddle. */
  typing: boolean;
  spot: Spot | null;
  path: P[];
  phase: 'walk' | 'step' | 'there';
  step: number;
  stepFrom: THREE.Vector3;
  fun: Fun;
  funLeft: number;
  /** The owner sent it here, so pick someone else for the next thing. */
  sent: boolean;
  /** Woken from a nap to play. It goes back to sleep after. */
  awake: boolean;
  wave: Session;
  lean: number;
  seed: number;
  cheered: boolean;
  research: boolean;
  /** How many skills it has shared. More skills, more weight on the bar. */
  skills: number;
}

export class Crew {
  readonly group = new THREE.Group();
  readonly surfers = new Map<string, Surfer>();
  private nav = new Nav(BLOCKED);
  private ball: THREE.Mesh;
  /** Someone has the barbell, so it isn't on the rack. */
  benching = false;
  /** The owner is spotting this one. The bar goes where the game says, and nothing calls the bot away. */
  press: { id: string; bar: number; discs: number } | null = null;
  /** 0 to 1 as a punch lands on the bag. */
  jab = 0;
  /** How many are dancing right now. */
  dancing = 0;
  /** Called where a board throws water. */
  onSplash: (x: number, z: number) => void = () => {};
  private table = new Set<string>();
  /** How much beach there is for a crew this size. */
  room: Room = roomFor(0, 1.6);
  /** The shape of the screen: wide or tall. */
  aspect = 1.6;
  private rally = 0;
  private confetti: THREE.InstancedMesh;
  private bits: { p: THREE.Vector3; v: THREE.Vector3; life: number; r: number }[] = [];
  private count = 0;

  constructor() {
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 14), new THREE.MeshStandardMaterial({ color: '#fff3da', roughness: 0.6 }));
    this.ball.castShadow = true;
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.1, 0.07), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 160);
    const colors = ['#ff5d73', '#ffd166', '#2ec4b6', '#7b45e0', '#ffffff'].map((c) => new THREE.Color(c));
    for (let i = 0; i < 160; i++) { this.confetti.setColorAt(i, colors[i % 5]); this.bits.push({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), life: 0, r: Math.random() * 6 }); }
    this.confetti.frustumCulled = false;
    this.group.add(this.ball, this.confetti);
  }

  private taken(s: Spot, me: Surfer) {
    // By place as well as name: a huddle seat and a work seat can be the same chair.
    for (const o of this.surfers.values()) if (o !== me && o.spot && (o.spot.id === s.id || (o.spot.x === s.x && o.spot.z === s.z))) return true;
    return false;
  }
  /** How far this place is from the nearest other bot's, up to a comfortable distance. */
  private space(p: P, me: Surfer) {
    let d = 7;
    for (const o of this.surfers.values()) if (o !== me && o.spot) d = Math.min(d, Math.hypot(o.spot.x - p.x, (o.spot.z - p.z) * 0.8));
    return d;
  }
  /** The open sand with the most room around it, on the part of the beach this crew has. */
  private sand(pose: PoseName, me: Surfer): Spot | null {
    let best: Spot | null = null, most = 0;
    for (let n = 0; n < SAND.length; n++) {
      if (Math.abs(SAND[n].x) > this.room.side) break;
      // Nearer the camera there's less beach in view.
      if (SAND[n].z > this.room.front || Math.abs(SAND[n].x) > this.room.view(SAND[n].z)) continue;
      const s = sandSpot(n, pose), d = this.space(s, me);
      if (d > most + 0.01 && !this.taken(s, me)) { best = s; most = d; }
    }
    return best;
  }
  private pick(kind: keyof typeof SPOTS, me: Surfer): Spot | null {
    const free = SPOTS[kind].filter((s) => !this.taken(s, me) && !(this.table.size && s.id.startsWith('table')));
    if (this.roomy && kind === 'work') {
      // A real seat is nicer than the sand, until it means sitting elbow to elbow.
      const open = this.sand('type', me), value = (s: Spot) => this.space(s, me) + (s === open ? 0 : 0.8);
      if (open) free.push(open);
      if (free.length) return free.reduce((a, b) => (value(b) > value(a) + 0.01 ? b : a));
    }
    if (this.roomy && kind !== 'work' && kind !== 'needs') {
      const open = kind === 'chill' ? this.sand('chill', me) : null;
      if (open) free.push(open);
      if (free.length) return free.reduce((a, b) => (this.space(b, me) > this.space(a, me) + 0.01 ? b : a));
    }
    if (free.length) return free[0];
    if (kind === 'work' || kind === 'nap') {
      const s = this.sand(ON_SAND[kind], me);
      if (s) return s;
    }
    if (kind !== 'needs' && kind !== 'work' && kind !== 'nap') return null;
    for (let n = 0; ; n++) { const s = waveSpot(n); if (this.space(s, me) > 1.2 || n > 90) return { ...s, pose: kind === 'needs' ? 'wave' : ON_SAND[kind], desk: kind === 'work' ? 0.36 : undefined }; }
  }
  /** A crew big enough that people should look for room instead of taking the first place. */
  private get roomy() { return this.room.back > 1; }
  private stroll(me: Surfer): Spot {
    for (let i = 0; i < 40; i++) {
      const w = this.room.side - 2, p = { x: (Math.random() * 2 - 1) * w, z: -4.6 + Math.random() * (this.roomy ? this.room.front + 3.6 : 12.5) };
      if (this.nav.isFree(p) && (!this.roomy || i > 25 || this.space(p, me) > 3)) return { id: `walk-${me.id}`, ...p, face: Math.random() * 6.28, pose: 'stand', seat: 0, from: p };
    }
    return { id: `walk-${me.id}`, x: 0, z: 3, face: 0, pose: 'stand', seat: 0, from: { x: 0, z: 3 } };
  }

  /** Sends a bot to do something: this one, or whoever is free. Says who went, or why nobody could. */
  play(what: Play, who: string | null): { id: string; already?: boolean } | { no: 'busy' | 'full' } {
    const ready = (s: Surfer) => s.activity === 'free' || s.activity === 'napping';
    const gym = what === 'bench' || what === 'curl' || what === 'punch', spots = gym ? SPOTS.gym.filter((s) => s.id === what) : SPOTS[what];
    const here = (s: Surfer) => spots.some((p) => p.id === s.spot?.id);
    const all = [...this.surfers.values()].filter((s) => (who ? s.id === who : true) && ready(s));
    if (!all.length) return { no: 'busy' };
    const far = (s: Surfer) => Math.hypot(s.pos.x - spots[0].from.x, s.pos.z - spots[0].from.z);
    const s = all.filter((o) => !here(o)).sort((a, b) => +a.sent - +b.sent || +(a.activity === 'napping') - +(b.activity === 'napping') || far(a) - far(b))[0];
    if (!s) { const o = all[0]; o.funLeft = Math.max(o.funLeft, 40); return { id: o.id, already: true }; }
    let spot = spots.find((p) => !this.taken(p, s)), out: Surfer | undefined;
    if (!spot) {
      // Full: whoever has had the longest go makes room, but not one the owner just sent if there's a choice.
      out = [...this.surfers.values()].filter((o) => o !== s && here(o) && ready(o)).sort((a, b) => +a.sent - +b.sent || a.funLeft - b.funLeft)[0];
      if (!out) return { no: 'full' };
      spot = out.spot!;
    }
    s.awake ||= s.activity === 'napping';
    s.activity = 'free';
    s.fun = gym ? 'gym' : what;
    s.funLeft = what === 'surf' ? 60 : 40;
    this.send(s, spot);
    if (out) this.goFun(out);
    s.sent = true;
    return { id: s.id };
  }

  /** Out on the water, on a board. */
  surfing(id: string) {
    const s = this.surfers.get(id);
    return !!s && s.activity === 'free' && s.spot?.pose === 'surf' && s.phase === 'there';
  }
  onBench(id: string) {
    const s = this.surfers.get(id);
    return !!s && s.activity === 'free' && s.spot?.id === 'bench' && s.phase === 'there';
  }
  /** Confetti over this one. */
  cheer(id: string) {
    const s = this.surfers.get(id);
    if (s) this.burst(s.pos);
  }
  /** Keeps someone at what they're doing a little longer, while the owner is looking at them. */
  linger(id: string) {
    const s = this.surfers.get(id);
    if (s) s.funLeft = Math.max(s.funLeft, 10);
  }

  private goFun(s: Surfer) {
    s.sent = false;
    if (s.awake) { s.awake = false; return this.react(s, 'napping'); }
    const all: Fun[] = ['surf', 'volley', 'chill', 'gym', 'gym', 'dance', 'drink', 'stroll'];
    const order = all.filter((f) => f !== s.fun).sort(() => Math.random() - 0.5);
    // Two make a game: join someone already at the net.
    const waiting = [...this.surfers.values()].filter((o) => o !== s && o.spot?.pose === 'volley').length === 1;
    if (waiting && s.fun !== 'volley') order.unshift('volley');
    // A walk always has room, even when everything else is taken.
    order.push('stroll');
    const found = order.map((f) => ({ f, spot: f === 'stroll' ? this.stroll(s) : this.pick(f, s) }));
    // A big crew goes where there's room, with a little chance in it so everyone still moves around.
    if (this.roomy && !(waiting && order[0] === 'volley')) {
      const score = new Map(found.map((o) => [o, o.spot ? this.space(o.spot, s) + Math.random() * 2.5 : 0]));
      found.sort((a, b) => score.get(b)! - score.get(a)!);
    }
    for (const { f, spot } of found) {
      if (!spot) continue;
      s.fun = f;
      s.funLeft = f === 'stroll' ? 3 + Math.random() * 5 : (f === 'surf' ? 45 : 24) + Math.random() * 22;
      return this.send(s, spot);
    }
  }

  private send(s: Surfer, spot: Spot) {
    // Same place, maybe a different thing to do there: a towel is for sitting, sleeping or working.
    if (s.spot?.id === spot.id && s.phase !== 'walk' && !spot.id.startsWith('walk')) { s.spot = spot; return; }
    // Already in that chair: no need to get up and sit down again.
    if (s.spot && s.phase === 'there' && s.spot.x === spot.x && s.spot.z === spot.z) { s.spot = spot; return; }
    const at = { x: s.pos.x, z: s.pos.z };
    const leaving = s.spot && s.phase !== 'walk' ? s.spot.from : null;
    s.path = [];
    if (leaving && (leaving.x !== at.x || leaving.z !== at.z)) s.path.push(leaving);
    s.path.push(...this.nav.path(leaving ?? at, spot.from));
    s.spot = spot;
    s.phase = 'walk';
    s.wave = newSession();
  }

  /** Calls these bots to the table, and lets everyone else go. Call sync() afterwards. */
  gather(ids: string[]) {
    if (ids.length === this.table.size && ids.every((id) => this.table.has(id))) return;
    this.table = new Set(ids);
    if (!ids.length) return;
    // Anyone using the table for a job, or still cheering from the last huddle, moves somewhere else.
    for (const s of this.surfers.values()) if (!this.table.has(s.id) && /^(table|seat)/.test(s.spot?.id ?? '')) this.send(s, this.pick('work', s)!);
  }

  private react(s: Surfer, a: Doing) {
    s.activity = a;
    if (a === 'huddle') this.send(s, SEATS.find((c) => ![...this.surfers.values()].some((o) => o !== s && this.table.has(o.id) && o.spot?.id === c.id)) ?? this.stroll(s));
    else if (a === 'working') this.send(s, this.pick('work', s)!);
    else if (a === 'needs') this.send(s, this.pick('needs', s)!);
    else if (a === 'napping') this.send(s, this.pick('nap', s)!);
    else if (a === 'celebrating') s.cheered = false;
    else this.goFun(s);
  }

  /** Adds and removes surfers to match the beach. First arrivals start in place. */
  sync(beach: Beach, now: number, settle: boolean) {
    this.room = roomFor(beach.size, this.aspect);
    for (const [id, s] of this.surfers) if (!beach.has(id)) { s.body.dispose(); this.surfers.delete(id); }
    for (const bot of beach.values()) {
      let s = this.surfers.get(bot.id);
      const key = bot.shape + bot.color;
      if (s && s.body.root.userData.key !== key) {
        s.body.dispose();
        s.body = new Character(bot.shape, bot.color, s.seed);
        this.dress(s, bot.id, key);
      }
      if (!s) {
        const seed = this.count++;
        s = {
          id: bot.id, body: new Character(bot.shape, bot.color, seed), pos: new THREE.Vector3((seed % 2 ? 1 : -1) * (this.room.side + 2), 0, 11.4), yaw: 0,
          activity: 'free', typing: false, spot: null, path: [], phase: 'walk', step: 0, stepFrom: new THREE.Vector3(), fun: 'stroll', funLeft: 0, sent: false, awake: false, wave: newSession(), lean: 0, seed, cheered: true, research: false, skills: 0,
        };
        this.surfers.set(bot.id, s);
        this.dress(s, bot.id, key);
        this.react(s, this.table.has(bot.id) ? 'huddle' : activityOf(bot, now));
        if (settle && s.spot) { s.path = []; s.phase = 'there'; s.pos.set(s.spot.x, 0, s.spot.z); s.yaw = s.spot.face; }
      }
      if (this.press?.id === bot.id) { s.funLeft = Math.max(s.funLeft, 10); continue; }
      const doing = activityOf(bot, now), a: Doing = this.table.has(bot.id) ? 'huddle' : doing === 'napping' && s.awake ? 'free' : doing;
      if (a !== 'free') s.awake = s.sent = false;
      s.typing = doing === 'working';
      s.skills = bot.skills?.length ?? 0;
      s.research = a === 'working' && isResearch(bot.task ?? bot.done[0]?.title);
      if (a !== s.activity) this.react(s, a);
    }
  }
  private dress(s: Surfer, id: string, key: string) {
    s.body.root.userData = { id, key };
    s.body.hit.userData.id = id;
    this.group.add(s.body.root);
  }

  update(dt: number, t: number) {
    const players = SPOTS.volley.map((v) => [...this.surfers.values()].find((s) => s.spot?.id === v.id && s.phase === 'there' && s.activity === 'free'));
    this.rally = (this.rally + dt / 1.25) % 2;
    const half = Math.floor(this.rally), u = this.rally - half, pair = players[0] && players[1];
    const solo = players[0] ?? players[1];
    this.ball.visible = !!solo;
    if (pair) {
      const [a, b] = half ? [players[1]!, players[0]!] : [players[0]!, players[1]!], d = Math.sign(b.pos.x - a.pos.x);
      this.ball.position.set(THREE.MathUtils.lerp(a.pos.x + d * 0.45, b.pos.x - d * 0.45, u), 1.9 + 6.4 * u * (1 - u), a.pos.z);
    } else if (solo) this.ball.position.set(solo.pos.x + Math.sin(solo.yaw) * 0.5, 1.9 + 4.6 * u * (1 - u), solo.pos.z);

    this.benching = false;
    this.jab = this.dancing = 0;
    for (const s of this.surfers.values()) this.move(s, dt, t, players.indexOf(s), half, u, !!pair);
    this.spread(dt);
    this.party(dt);
  }

  private move(s: Surfer, dt: number, t: number, player: number, half: number, u: number, pair: boolean) {
    const b = s.body, clock = t + s.seed * 1.7, spot = s.spot;
    let move: Move = 'stand', want = s.yaw, bump = 0, onBoard = false, carry = false, lean = 0, y = groundHeight(s.pos.x, s.pos.z);
    const deep = s.pos.z < DEEP;

    if (s.activity === 'celebrating') {
      const wet = deep;
      if (!s.cheered) { s.cheered = true; this.burst(s.pos); }
      // Hop up beside the chair, not through the table.
      if (spot && s.phase !== 'walk' && !wet) { s.pos.x += (spot.from.x - s.pos.x) * Math.min(1, dt * 6); s.pos.z += (spot.from.z - s.pos.z) * Math.min(1, dt * 6); }
      move = 'cheer';
      want = 0;
      onBoard = wet;
    } else if (s.phase === 'walk' && spot) {
      move = deep ? 'paddle' : 'walk';
      onBoard = deep;
      carry = !deep && spot.pose === 'surf';
      let left = (deep ? PADDLE : SPEED) * dt;
      while (left > 0 && s.path.length) {
        const n = s.path[0], dx = n.x - s.pos.x, dz = n.z - s.pos.z, d = Math.hypot(dx, dz);
        if (d <= left || d < 0.02) { s.pos.x = n.x; s.pos.z = n.z; s.path.shift(); left -= d; }
        else { s.pos.x += (dx / d) * left; s.pos.z += (dz / d) * left; want = Math.atan2(dx, dz); left = 0; }
      }
      if (!s.path.length) { s.phase = 'step'; s.step = 0; s.stepFrom.copy(s.pos); }
    } else if (s.phase === 'step' && spot) {
      const len = Math.hypot(spot.x - s.stepFrom.x, spot.z - s.stepFrom.z);
      s.step = len < 0.05 ? 1 : Math.min(1, s.step + (dt * (deep ? PADDLE : SPEED)) / len);
      s.pos.x = THREE.MathUtils.lerp(s.stepFrom.x, spot.x, s.step);
      s.pos.z = THREE.MathUtils.lerp(s.stepFrom.z, spot.z, s.step);
      move = deep ? 'paddle' : 'walk';
      onBoard = deep;
      carry = !deep && spot.pose === 'surf';
      want = len < 0.05 ? spot.face : Math.atan2(spot.x - s.stepFrom.x, spot.z - s.stepFrom.z);
      if (s.step >= 1) s.phase = 'there';
    } else if (spot) {
      move = spot.pose === 'huddle' && s.typing ? 'type' : spot.pose;
      want = spot.face;
      if (move === 'dance') this.dancing++;
      if (spot.pose === 'surf') {
        const clear = ![...this.surfers.values()].some((o) => o !== s && o.spot?.pose === 'surf' && inTheWay(o.wave, o.pos.x));
        const look = surf(s.wave, s.pos, spot, dt, t, clear);
        ({ move, lean } = look);
        want = look.yaw;
        bump = look.bend;
        onBoard = true;
        if (look.spray && Math.random() < dt * 22) this.onSplash(s.pos.x - 0.5, s.pos.z);
      }
      if (player >= 0) {
        // Bump as the ball arrives and as it leaves.
        const mine = pair ? half === player : true, toMe = pair ? half !== player : true;
        bump = Math.max(mine ? 1 - u / 0.22 : 0, toMe ? (u - 0.86) / 0.14 : 0, 0);
      }
      // Nobody gets off a wave halfway.
      if (s.activity === 'free' && (s.funLeft -= dt) <= 0 && s.wave.k !== 'ride' && s.wave.k !== 'glide') this.goFun(s);
    }

    if (dt === 0) s.yaw = want;
    s.yaw += Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw)) * (1 - Math.exp(-dt * 9));
    if (onBoard) y = Math.max(y, seaHeight(s.pos.x, s.pos.z, t));
    s.pos.y = y;
    b.root.position.set(s.pos.x, y + (onBoard ? 0.09 : 0), s.pos.z);
    b.root.rotation.set(0, s.yaw, 0);
    if (onBoard) {
      // Sit the board on the slope of the water, then tip it into the turn.
      const e = 0.35, hx = seaHeight(s.pos.x + e, s.pos.z, t) - seaHeight(s.pos.x - e, s.pos.z, t), hz = seaHeight(s.pos.x, s.pos.z + e, t) - seaHeight(s.pos.x, s.pos.z - e, t);
      const k = move === 'surf' ? 0.6 : 0.8;
      this.tilt.setFromUnitVectors(UP, this.up.set((-hx / (2 * e)) * k, 1, (-hz / (2 * e)) * k).normalize());
      s.lean += (lean - s.lean) * (1 - Math.exp(-dt * 7));
      b.root.quaternion.premultiply(this.tilt).multiply(this.roll.setFromAxisAngle(AHEAD, -s.lean));
    } else s.lean = 0;
    const press = this.press?.id === s.id ? this.press : null;
    const seated = s.phase === 'there' && s.activity !== 'celebrating';
    b.animate(poseFor(move, move === 'dance' ? t : clock, bump, press?.bar), seated ? spot?.seat ?? 0 : 0, move, dt);

    const lifting = seated && (move === 'bench' || move === 'curl' || move === 'punch' || move === 'drink' || move === 'toast') ? move : null;
    if (lifting === 'bench') this.benching = true;
    if (lifting === 'punch') this.jab = Math.max(punchAt(clock, 0), punchAt(clock, 1));
    b.hold(lifting, press?.discs ?? (s.skills || 2));
    b.laptop.visible = seated && move === 'type';
    if (b.laptop.visible) b.laptop.position.set(0, (spot!.desk ?? 0.4) - 0.02, spot!.seat ? 0.72 : 0.55);
    b.glass.visible = b.laptop.visible && s.research;
    if (b.glass.visible) { b.glass.position.set(0.72 + Math.sin(clock * 1.6) * 0.1, (spot!.seat || 0.1) + 1.0 + Math.sin(clock * 2.3) * 0.07, 0.62); b.glass.rotation.z = Math.sin(clock * 1.6) * 0.2; }
    b.board.visible = onBoard || carry;
    if (onBoard) { b.board.position.set(0, -0.05, move === 'paddle' ? 0.3 : 0); b.board.rotation.set(0, 0, 0); b.board.scale.setScalar(1); }
    else if (carry) { b.board.position.set(-0.52, 0.86, 0); b.board.rotation.set(0.05, 0, Math.PI / 2); b.board.scale.setScalar(0.92); }
  }

  /** Gentle personal space, for people on their feet. */
  private tilt = new THREE.Quaternion();
  private roll = new THREE.Quaternion();
  private up = new THREE.Vector3();
  private spread(dt: number) {
    const up = [...this.surfers.values()].filter((s) => (s.phase === 'walk' && s.pos.z > DEEP) || s.spot?.pose === 'stand');
    for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) {
      const a = up[i].pos, b = up[j].pos, dx = b.x - a.x || 0.01, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d > 1.1) continue;
      const f = ((1.1 - d) / 1.1) * 1.6 * dt, nx = dx / (d || 1), nz = dz / (d || 1);
      // Sidestep as well as back off, so two people walking head-on get past.
      for (const [p, k] of [[a, -1], [b, 1]] as const) {
        const q = { x: p.x + k * (nx * f - nz * f * 0.8), z: p.z + k * (nz * f + nx * f * 0.8) };
        if (this.nav.isFree(q)) { p.x = q.x; p.z = q.z; }
      }
    }
  }

  private burst(at: THREE.Vector3) {
    let n = 40;
    for (const b of this.bits) {
      if (b.life > 0) continue;
      b.p.set(at.x, at.y + 2.4, at.z);
      b.v.set((Math.random() - 0.5) * 4, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 4);
      b.life = 2.2 + Math.random();
      if (!--n) return;
    }
  }
  private d = new THREE.Object3D();
  private party(dt: number) {
    this.bits.forEach((b, i) => {
      b.life -= dt;
      if (b.life > 0) { b.v.y -= 5 * dt; b.v.multiplyScalar(1 - 1.6 * dt); b.p.addScaledVector(b.v, dt); b.r += dt * 7; if (b.p.y < 0.05) b.p.y = 0.05; }
      this.d.position.copy(b.p);
      this.d.rotation.set(b.r, b.r * 0.7, 0);
      this.d.scale.setScalar(b.life > 0 ? Math.min(1, b.life * 2) : 0);
      this.d.updateMatrix();
      this.confetti.setMatrixAt(i, this.d.matrix);
    });
    this.confetti.instanceMatrix.needsUpdate = true;
  }
}
