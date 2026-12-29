// Scoreboard, name tags and the bot card. Bot text is always set as plain text.
import { shapePath } from './shapes';
import { Talk, waiting, type TalkTo } from './talk';
import { chime } from './sound';
import { PLAYS, type Play } from './world/props';
import { SHAPES, type Shape, activityOf, isResearch, ago, aroundTime, doneToday, isQuiet, score, type Beach, type Bot } from './state';
import { botLink } from './helpers';
import { bestAt } from './records';

const $ = (id: string) => document.getElementById(id)!;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', ...kids: Node[]) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  e.append(...kids);
  return e;
}
const put = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text; };

const SVG = 'http://www.w3.org/2000/svg';
export function face(shape: Shape, color: string) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 100 100');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', shapePath(shape));
  p.setAttribute('fill', color);
  s.append(p);
  for (const x of [46, 62]) {
    const e = document.createElementNS(SVG, 'rect');
    for (const [k, v] of Object.entries({ x, y: 36, width: 8, height: 19, rx: 4, fill: '#fff', transform: `rotate(-12 ${x + 4} 45)` })) e.setAttribute(k, String(v));
    s.append(e);
  }
  return s;
}
const COLORS: [string, string][] = [['Black', '#000000'], ['Brown', '#8a5a3c'], ['Red', '#ff2438'], ['Orange', '#ff7a1a'], ['Yellow', '#f5b70a'], ['Green', '#0fbf6c'], ['Teal', '#0bb098'], ['Light blue', '#29b6f6'], ['Blue', '#2f7df2'], ['Purple', '#7b45e0'], ['Pink', '#ff2e93'], ['Grey', '#8b93a7']];

export class UI {
  private editing = false;
  /** The skill that is opened up on the card. */
  private skill: string | null = null;
  /** Asking whether to really take this bot off the beach. */
  private removing = false;
  onRemove: (id: string) => Promise<void> = async () => {};
  onPlay: (id: string, what: Play) => void = () => {};
  /** Jumps into the surf game with this bot. */
  onSurf: (id: string) => void = () => {};
  isSurfing: (id: string) => boolean = () => false;
  /** Spots this bot at the bench. */
  onBench: (id: string) => void = () => {};
  isBenching: (id: string) => boolean = () => false;
  /** Up and playing, even though it hasn't been heard from in a while. */
  isUp: (id: string) => boolean = () => false;
  private tags = new Map<string, HTMLButtonElement>();
  private shown = '';
  private sizes = new Map<string, { said: string; w: number; h: number }>();
  private talk: Talk;
  constructor(private onPick: (id: string | null) => void, private onLook: (id: string, shape: Shape, color: string) => void, talkTo: TalkTo, private live: boolean, private askSkills: () => void) {
    this.talk = new Talk(talkTo, live, (b) => face(b.shape, b.color));
    $('tab-today').onclick = () => this.open('today');
    $('tab-chat').onclick = () => { this.open('chat'); this.talk.focus(); };
    $('tabs').onkeydown = (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const t = this.tab === 'chat' ? 'today' : 'chat'; this.open(t); $(`tab-${t}`).focus(); } };
    try { this.seen = JSON.parse(localStorage.getItem('beach-seen') ?? '{}'); } catch { /* starts fresh */ }
  }
  private tab: 'today' | 'chat' = 'today';
  /** The newest answer the owner has read, per bot. */
  private seen: Record<string, number> = {};
  /** The newest answer already chimed for. */
  private heard = new Map<string, number>();
  private open(tab: 'today' | 'chat') {
    this.tab = tab;
    $('card').dataset.tab = tab;
    for (const t of ['today', 'chat'] as const) { $(`tab-${t}`).setAttribute('aria-selected', String(t === tab)); $(`tab-${t}`).tabIndex = t === tab ? 0 : -1; }
    $('card-main').hidden = tab !== 'today';
    $('talk').hidden = tab !== 'chat';
  }
  private newest = (b: Bot) => b.chat?.filter((m) => m.from === 'bot').at(-1);

  /** `plain` keeps to names only, when a window already shows the rest. */
  update(beach: Beach, now: number, picked: string | null, plain = false) {
    const s = score(beach, now);
    put($('s-working'), String(s.working));
    put($('s-done'), String(s.done));
    put($('s-needs'), String(s.needs));
    $('s-needs-btn').classList.toggle('on', s.needs > 0);
    for (const [id, t] of this.tags) if (!beach.has(id)) { t.remove(); this.tags.delete(id); this.sizes.delete(id); }
    for (const b of beach.values()) {
      let t = this.tags.get(b.id);
      if (!t) {
        t = el('button', 'tag');
        t.type = 'button';
        t.onclick = () => this.onPick(b.id);
        this.tags.set(b.id, t);
        $('tags').append(t);
      }
      // The sign stays up as long as the surfer stays at the laptop.
      const busy = !plain && activityOf(b, now) === 'working', job = busy ? b.task ?? b.done[0]?.title ?? 'A job' : '', look = busy && isResearch(job);
      t.classList.toggle('busy', busy);
      t.classList.toggle('look', look);
      if (busy && !t.classList.contains('says')) {
        const key = `${b.name}|${job}`;
        if (t.dataset.job !== key) {
          t.dataset.job = key;
          t.replaceChildren(el('b', '', b.name), el('small', '', look ? 'Researching' : 'Working', el('i'), el('i'), el('i')), el('span', '', job));
        }
      } else if (t.dataset.job && !t.classList.contains('says') && !t.classList.contains('thinks')) { delete t.dataset.job; t.replaceChildren(); }
      // A fresh answer floats over the surfer until it's read.
      const said = this.newest(b), unread = !plain && !!said && said.at > (this.seen[b.id] ?? 0) && now - said.at < 12 * 3_600_000, think = !unread && waiting(b, now) && b.status !== 'needs';
      if (said) { const h = this.heard.get(b.id); if (h !== undefined && said.at > h) chime(); }
      this.heard.set(b.id, said?.at ?? 0);
      t.classList.toggle('says', unread);
      t.classList.toggle('thinks', think && !busy);
      if (unread) {
        const key = `says|${said.id}`;
        if (t.dataset.job !== key) { t.dataset.job = key; t.replaceChildren(el('b', '', b.name), el('span', '', said.text)); }
      } else if (busy) { /* its sign is up */ } else if (think) {
        if (t.dataset.job !== 'thinks') { t.dataset.job = 'thinks'; t.replaceChildren(el('b', '', b.name), el('i'), el('i'), el('i')); }
      } else put(t, b.status === 'needs' ? `${b.name} needs you!` : isQuiet(b, now) && !this.isUp(b.id) ? `${b.name} (napping)` : b.name);
      t.classList.toggle('needs', b.status === 'needs');
      t.classList.toggle('sel', b.id === picked);
    }
    this.card(picked ? beach.get(picked) : undefined, now);
  }

  /** Answers read in the huddle don't need reading again. A private message still does. */
  read(beach: Beach, questions: Set<string>) {
    for (const b of beach.values()) {
      const fresh = (b.chat ?? []).filter((m) => m.from === 'bot' && m.at > (this.seen[b.id] ?? 0));
      if (fresh.length && fresh.every((m) => m.to && questions.has(m.to))) this.seen[b.id] = fresh.at(-1)!.at;
    }
    try { localStorage.setItem('beach-seen', JSON.stringify(this.seen)); } catch { /* private window */ }
  }

  busy() { return this.talk.busy() || this.editing || !!document.querySelector('dialog[open]'); }
  private spots: { t: HTMLElement; x: number; y: number; z: number; w: number; h: number }[] = [];
  /** Draws every tag. One that would cover another moves up above it. A plain name with no room near its surfer hides. */
  settle() {
    const done: typeof this.spots = [];
    const rank = (t: HTMLElement) => (t.classList.contains('needs') || t.classList.contains('sel') ? 0 : t.classList.contains('busy') || t.classList.contains('says') ? 1 : 2);
    for (const s of this.spots.sort((a, b) => rank(a.t) - rank(b.t) || a.z - b.z)) {
      const from = s.y;
      for (let i = 0; i < 6; i++) {
        const hit = done.find((d) => Math.abs(d.x - s.x) < (d.w + s.w) / 2 + 4 && s.y > d.y - d.h - 4 && s.y - s.h < d.y + 4);
        if (!hit) break;
        s.y = hit.y - hit.h - 8;
      }
      const lost = rank(s.t) === 2 && from - s.y > 36;
      s.t.style.visibility = lost ? 'hidden' : '';
      if (lost) continue;
      done.push(s);
      s.t.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
      s.t.style.zIndex = String(1000 - Math.round(s.z));
    }
    this.spots = [];
  }

  /** x and y in screen pixels; null hides the tag. Call settle() after placing them all. */
  place(id: string, at: { x: number; y: number; z: number } | null) {
    const t = this.tags.get(id);
    if (!t) return;
    t.style.visibility = at ? 'visible' : 'hidden';
    if (!at) return;
    // Measuring is slow, so only do it when the words or the screen change.
    const said = `${t.className}${t.textContent}${innerWidth}${document.body.className}`;
    let m = this.sizes.get(id);
    if (m?.said !== said) this.sizes.set(id, (m = { said, w: t.offsetWidth, h: t.offsetHeight }));
    // Keep a sign whole while its surfer is near the edge of a narrow screen.
    const half = m.w / 2 + 6, x = at.x > -half && at.x < innerWidth + half ? Math.min(Math.max(at.x, half), innerWidth - half) : at.x;
    this.spots.push({ t, x, y: at.y, z: at.z, w: m.w, h: m.h });
  }

  private looks(b: Bot) {
    const pick = (label: string, on: boolean, inside: Node, go: () => void, what: string) => {
      const o = el('button', '', '', inside);
      o.type = 'button';
      o.setAttribute('aria-label', label);
      o.setAttribute('aria-pressed', String(on));
      o.dataset.pick = what;
      o.onclick = () => { go(); $('card').querySelector<HTMLElement>(`[data-pick="${what}"]`)?.focus(); };
      return o;
    };
    const swatch = (c: string) => { const i = el('i'); i.style.background = c; return i; };
    const own = el('input');
    own.type = 'color';
    own.value = b.color;
    own.setAttribute('aria-label', 'Any other color');
    own.onchange = () => this.onLook(b.id, b.shape, own.value);
    return el('div', 'looks', '',
      el('div', 'shapes', '', ...SHAPES.map((s) => pick(`${s} head`, s === b.shape, face(s, b.color), () => this.onLook(b.id, s, b.color), s))),
      el('div', 'colors', '', ...COLORS.map(([n, c]) => pick(n, c === b.color, swatch(c), () => this.onLook(b.id, b.shape, c), c)), own));
  }

  /** One skill, opened up: what it does, how, and a way to try it. */
  private story(b: Bot, name: string) {
    const i = b.skillInfo?.find((x) => x.name === name), box = el('div', 'story', '', el('h4', '', name));
    if (!i) {
      box.append(el('p', '', `${b.name} hasn't explained this one yet.`));
      if (this.live) { const o = el('button', '', `Ask ${b.name} to explain its skills`); o.type = 'button'; o.onclick = this.askSkills; box.append(o); }
      return box;
    }
    const steps = (i.how ?? '').split('\n').map((s) => s.trim()).filter(Boolean), ask = i.ask;
    box.append(el('p', '', i.does));
    if (steps.length) box.append(el('h5', '', 'How it works'), steps.length > 1 ? el('ol', '', '', ...steps.map((s) => el('li', '', s))) : el('p', '', steps[0]));
    if (ask) {
      box.append(el('h5', '', 'Say this to use it'), el('p', 'say', ask));
      if (b.reachable) { const o = el('button', '', 'Try it in chat'); o.type = 'button'; o.onclick = () => { this.open('chat'); this.talk.suggest(ask); }; box.append(o); }
    }
    return box;
  }

  /** Takes two presses, because its history here goes for good. */
  private goodbye(b: Bot, now: number) {
    const ask = (on: boolean) => { this.removing = on; this.card(b, now); $('card-main').querySelector<HTMLElement>(on ? '.bye .edit' : '.bye')?.focus(); };
    const button = (cls: string, words: string, go: () => void) => { const o = el('button', cls, words); o.type = 'button'; o.onclick = go; return o; };
    if (!this.removing) return button('bye link', 'Take off the beach', () => ask(true));
    const oops = el('p', 'oops');
    oops.setAttribute('role', 'alert');
    const yes = button('no', `Yes, remove ${b.name}`, () => { yes.disabled = true; this.onRemove(b.id).catch((e: Error) => { yes.disabled = false; oops.textContent = e.message; }); });
    const box = el('div', 'bye', '', el('p', '', `Remove ${b.name}? Its chat and history here are deleted for good. ${b.name} itself stays in Grokbot, and you can add it again with "Just one".`), yes, button('edit', 'Keep it', () => ask(false)), oops);
    requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' }));
    return box;
  }

  private card(b: Bot | undefined, now: number) {
    const card = $('card'), box = $('card-main'), head = $('card-top');
    this.talk.show(b ?? null, now);
    if (b && (card.hidden || card.dataset.bot !== b.id)) {
      // Straight to the chat when there's something new in it.
      this.open((this.newest(b)?.at ?? 0) > (this.seen[b.id] ?? 0) ? 'chat' : 'today');
      this.editing = false;
      this.removing = false;
      this.skill = null;
      requestAnimationFrame(() => { if (this.tab === 'chat') this.talk.focus(); });
    }
    if (b) {
      const last = this.newest(b)?.at ?? 0;
      if (this.tab === 'chat' && last > (this.seen[b.id] ?? 0) && !document.hidden) { this.seen[b.id] = last; try { localStorage.setItem('beach-seen', JSON.stringify(this.seen)); } catch { /* private window */ } }
      $('tab-new').hidden = last <= (this.seen[b.id] ?? 0);
    }
    if (!b) { card.hidden = true; this.shown = ''; this.editing = false; this.skill = null; return; }
    const done = doneToday(b, now), quiet = isQuiet(b, now);
    const [label, line] =
      b.status === 'needs' ? ['Waiting on you', b.task ?? 'Needs your OK']
      : quiet ? ['Napping', `Haven't heard from ${b.name} since ${ago(b.lastSeen, now)}`]
      : b.status === 'working' ? ['Working on', b.task ?? 'A job']
      : ['Right now', b.brought ? `On the beach, waiting for ${b.name}'s own first check-in` : 'Free, enjoying the beach'];
    // A plan well past its time was missed or forgotten. Don't keep promising it.
    const next = b.next && !quiet && b.next.at > now - 15 * 60_000 ? `${b.next.title}, ${aroundTime(b.next.at, now)}` : 'Nothing planned that I know of';
    const items = done.slice(0, 6).map((d) => [d.title, ago(d.at, now)]);
    const doing = activityOf(b, now), play = doing === 'free' || doing === 'napping', waves = this.isSurfing(b.id), bench = this.isBenching(b.id), best = bestAt(waves ? 'surf' : 'bench', b.id);
    const key = JSON.stringify([this.editing, this.removing, play, waves, bench, best, b.shape, b.id, b.name, b.role, b.color, label, line, next, items, done.length, b.skills, b.skillInfo, this.skill, b.reachable, b.brought, b.startedAt && ago(b.startedAt, now)]);
    if (key === this.shown) return;
    const focused = box.contains(document.activeElement) || head.contains(document.activeElement), scroll = box.scrollTop, moved = card.dataset.bot !== b.id;
    card.dataset.bot = b.id;
    this.shown = key;
    const dot = el('div', 'dot', '', face(b.shape, b.color));
    const x = el('button', 'x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.onclick = () => this.onPick(null);
    const edit = el('button', 'edit', this.editing ? 'Done' : 'Change look');
    edit.type = 'button';
    edit.onclick = () => { this.editing = !this.editing; this.card(b, now); box.querySelector<HTMLElement>('.edit')?.focus(); };
    const list = el('ul');
    items.forEach(([t, w]) => list.append(el('li', '', '', el('div', '', t), el('small', '', w))));
    const skills = el('div', 'skills', '', ...(b.skills ?? []).map((s) => {
      const o = el('button', '', s);
      o.type = 'button';
      o.dataset.skill = s;
      o.setAttribute('aria-expanded', String(s === this.skill));
      o.onclick = () => {
        this.skill = this.skill === s ? null : s;
        this.card(b, now);
        const again = [...box.querySelectorAll<HTMLElement>('[data-skill]')].find((x) => x.dataset.skill === s);
        again?.focus({ preventScroll: true });
        box.querySelector('.story')?.scrollIntoView({ block: 'nearest' });
      };
      return o;
    }));
    const fun = el('div', 'fun', '', ...(Object.keys(PLAYS) as Play[]).map((p) => { const o = el('button', '', PLAYS[p].button); o.type = 'button'; o.onclick = () => this.onPlay(b.id, p); return o; }));
    const ride = waves
      ? el('button', 'ride', `Paddle out with ${b.name}`, el('small', '', best ? `Best ride: ${best.toLocaleString()}` : 'Take this wave yourself'))
      : el('button', 'ride', `Spot ${b.name}`, el('small', '', best ? `Record: ${best} lb` : 'See how much you can bench together'));
    ride.type = 'button';
    ride.onclick = () => (waves ? this.onSurf : this.onBench)(b.id);
    const share = el('button', 'edit', `Ask ${b.name} to share them`);
    share.type = 'button';
    share.onclick = this.askSkills;
    head.replaceChildren(dot, el('div', '', '', el('h2', '', b.name), el('small', '', b.role)), x);
    box.replaceChildren(
      ...(this.editing ? [edit, this.looks(b)] : []),
      ...(waves || bench ? [ride] : []),
      el('h3', '', label), el('p', b.status === 'needs' ? 'now needs' : 'now', line),
      ...(b.status === 'working' && !quiet && b.startedAt ? [el('small', '', `Started ${ago(b.startedAt, now)}`)] : []),
      el('h3', '', 'Just for fun'), play ? fun : el('p', '', `${b.name} can play when this is done`),
      el('h3', '', 'Coming up'), el('p', '', next),
      el('h3', '', `Finished today (${done.length})`), done.length ? list : el('p', '', 'Nothing yet'),
      el('h3', '', 'Skills'), b.skills?.length ? skills : this.live ? share : el('p', '', 'None shared yet'),
      ...(this.skill && b.skills?.includes(this.skill) ? [this.story(b, this.skill)] : []),
      ...(this.editing ? [] : [edit]),
      ...(this.live ? [this.goodbye(b, now)] : []),
    );
    card.hidden = false;
    box.scrollTop = moved ? 0 : scroll;
    if (focused) x.focus();
  }
}

type SetupKind = 'rekey' | 'all' | 'add' | 'skills' | 'sorting' | 'star';
const SETUP: Record<SetupKind, [string, string]> = {
  rekey: ['New key ready', 'The old key no longer works. Copy this and send it to each bot that used it. It asks for the new key in a secure box.'],
  all: ['Add bots', 'Copy this and send it to one of your bots, like your main one. It brings in all the others.'],
  add: ['Add bots', 'Copy this message and send it to your bot. Its surfer walks onto the sand when it says hello.'],
  skills: ['Share its skills', 'Copy this and send it to the bot in Grokbot. Its skills show up here with what each one does, and each one adds weight to its bar at the gym.'],
  sorting: ['Let my bots sort their own', "Copy this and send it to each of your bots in Grokbot. From then on they say which of your things a job helped with. If you change your list, send it again."],
  star: ['Have a bot write it', 'Send this to a bot that already knows you. It turns your answers into a North Star, and you approve it here before it counts.'],
};
/** The "Add bots" window. `load` fetches the message only when it is opened. */
export function setupAddBot(load: (kind: SetupKind) => Promise<{ words: string; short?: string; key?: string }>, change: () => Promise<void>) {
  const box = $('setup') as HTMLDialogElement, text = $('setup-text') as HTMLTextAreaElement, copy = $('setup-copy') as HTMLButtonElement, only = $('setup-key') as HTMLButtonElement;
  const app = $('setup-app') as HTMLAnchorElement, steps = $('setup-steps'), see = $('setup-see') as HTMLDetailsElement;
  const ways = $('setup-ways'), warn = $('setup-warn'), renew = $('setup-new') as HTMLButtonElement;
  let key = '', turn = 0;
  const open = async (kind: SetupKind) => {
    const [title, intro] = SETUP[kind];
    $('setup-title').textContent = title;
    $('setup-text-intro').textContent = intro;
    box.dataset.kind = kind;
    app.hidden = steps.hidden = true;
    app.textContent = 'Open in Grok Bot';
    see.open = true;
    box.classList.remove('quick');
    warn.classList.remove('now');
    const mine = ++turn, adding = kind === 'all' || kind === 'add';
    ways.hidden = !adding;
    for (const b of ways.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.way === kind));
    warn.hidden = !adding && kind !== 'rekey';
    renew.hidden = kind !== 'all';
    $('setup-in').hidden = true;
    renew.textContent = 'Change this key';
    renew.dataset.sure = '';
    warn.textContent = kind !== 'add' ? 'Your bot will open a secure box and ask for your key. Press "Copy just the key" and paste it there.' : 'It holds a key made for one bot. For another bot, open this again and copy a new message.';
    text.value = 'One moment...';
    copy.disabled = true;
    copy.textContent = 'Copy message';
    only.textContent = 'Copy just the key';
    only.hidden = true;
    if (!box.open) box.showModal();
    try {
      const got = await load(kind);
      // Switched to the other way while this was loading.
      if (mine !== turn) return;
      key = got.key ?? '';
      text.value = got.words;
      text.scrollTop = 0;
      copy.disabled = false;
      only.hidden = !key;
      // Short messages can open in the Grok Bot app, ready to send.
      const link = got.short ? botLink(got.short) : '';
      if (!link) return;
      app.href = link;
      app.hidden = false;
      if (kind !== 'all') return;
      $('setup-text-intro').textContent = 'One bot brings in all the others.';
      app.textContent = 'Bring in all my bots';
      box.classList.add('quick');
      steps.hidden = see.open = false;
    } catch { if (mine === turn) text.value = 'Could not load the message. Close this and try again.'; }
  };
  $('add').hidden = false;
  $('add').onclick = () => void open('all');
  for (const b of ways.querySelectorAll('button')) b.onclick = () => void open(b.dataset.way as SetupKind);
  // The first press says what will happen. The second does it.
  renew.onclick = async () => {
    warn.classList.add('now');
    if (!renew.dataset.sure) {
      renew.dataset.sure = '1';
      warn.textContent = "Every bot using this key stops showing up until you give it the new one. Do this if the key got out.";
      renew.textContent = 'Yes, change the key';
      return;
    }
    renew.disabled = true;
    try { await change(); await open('rekey'); } catch (e) { warn.textContent = (e as Error).message; } finally { renew.disabled = false; }
  };
  $('setup-x').onclick = () => box.close();
  // The key is copied on the way out, so it only has to be pasted into the bot's secure box.
  app.onclick = () => {
    if (box.dataset.kind !== 'all' || !key) return;
    navigator.clipboard.writeText(key).then(() => { app.textContent = 'Key copied. Now go to Grok Bot'; }, () => { warn.classList.add('now'); warn.textContent = 'Your key could not be copied. Press "Copy just the key" when your bot asks for it.'; });
  };
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(text.value); copy.textContent = 'Copied!'; }
    catch { text.select(); copy.textContent = 'Press Copy on your keyboard'; }
  };
  // For a bot that asks for the key by itself, to keep in its vault.
  only.onclick = async () => {
    try { await navigator.clipboard.writeText(key); only.textContent = 'Key copied!'; }
    catch { text.value = key; text.select(); only.textContent = 'Press Copy on your keyboard'; }
  };
  return (kind: SetupKind) => void open(kind);
}
/** Closes the window a North Star was asked for in, if it's still open. */
export function starArrived() {
  const box = $('setup') as HTMLDialogElement;
  if (!box.open || box.dataset.kind !== 'star') return false;
  box.close();
  return true;
}
/** Says who just walked on, while the window with the message is still open. */
export function showArrivals(names: string[], next: (() => void) | null) {
  const box = $('setup') as HTMLDialogElement, go = $('setup-next');
  if (!box.open) return;
  const list = names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  $('setup-in').hidden = false;
  put($('setup-who'), `${list} ${names.length > 1 ? 'are' : 'is'} on the beach!`);
  go.textContent = next ? 'Next: find my 90/10 (2 minutes)' : 'Show me';
  go.onclick = () => { box.close(); next?.(); };
  box.scrollTop = 0;
}
export const setBanner = (t: string) => { const d = $('demo'); d.hidden = !t; put(d, t); };
