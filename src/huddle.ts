// The table: pick a few bots, ask one question, read every answer in one place.
import { ago, type Beach, type Bot, type Message } from './state';
import { stateLine } from './talk';

export const MOST = 6;
const SLOW = 10 * 60_000;
export interface Ask { bot: Bot; asked: Message; answers: Message[] }
export interface Round { id: string; text: string; at: number; asks: Ask[] }

/** Every huddle question still in the chats, oldest first, with each bot's answers. */
export function rounds(beach: Beach): Round[] {
  const all = new Map<string, Round>();
  for (const bot of beach.values()) {
    const chat = bot.chat ?? [];
    chat.forEach((asked, i) => {
      if (asked.from !== 'me' || !asked.huddle) return;
      const r = all.get(asked.id) ?? { id: asked.id, text: asked.text, at: asked.at, asks: [] };
      all.set(asked.id, r);
      // An answer that forgot which question it was for belongs to the one just before it.
      const next = chat.findIndex((m, j) => j > i && m.from === 'me');
      const answers = chat.filter((m, j) => m.from === 'bot' && (m.to ? m.to === asked.id : j > i && (next < 0 || j < next)));
      r.asks.push({ bot, asked, answers });
    });
  }
  return [...all.values()].sort((a, b) => a.at - b.at);
}
const pending = (a: Ask, now: number) => !a.answers.length && (a.asked.state === 'sent' || a.asked.state === 'sending') && now - a.asked.at < SLOW;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join('');
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', ...kids: Node[]) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  e.append(...kids);
  return e;
}

export interface HuddleTo {
  send(ids: string[], msg: string, text: string): Promise<void>;
  /** Opens one bot's own chat. */
  chat(id: string): void;
  changed(): void;
  closed(): void;
}

export class Huddle {
  open = false;
  private picked = new Set<string>();
  private beach: Beach = new Map();
  private sending = false;
  private trying: { id: string; text: string; who: string } | null = null;
  private shown = '';
  private newest = '';
  private box = $<HTMLTextAreaElement>('hud-text');
  private go = $<HTMLButtonElement>('hud-go');
  constructor(private to: HuddleTo, private live: boolean, private face: (b: Bot) => Node) {
    $('hud-x').onclick = () => this.close();
    $<HTMLFormElement>('hud-form').onsubmit = (e) => { e.preventDefault(); void this.send(); };
    this.box.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void this.send(); } };
    this.box.oninput = () => this.fit();
  }

  show() {
    if (this.open) return;
    this.open = true;
    this.shown = '';
    this.picked.clear();
    // Carry on with the same table as last time.
    for (const a of rounds(this.beach).at(-1)?.asks ?? []) if (a.bot.reachable) this.picked.add(a.bot.id);
    $('huddle').hidden = false;
    this.fit();
  }
  close() {
    if (!this.open) return;
    this.open = false;
    $('huddle').hidden = true;
    this.to.closed();
  }
  toggle(id: string) {
    const b = this.beach.get(id);
    if (!b?.reachable || this.sending) return;
    if (!this.picked.delete(id) && this.picked.size < MOST) this.picked.add(id);
    this.to.changed();
  }
  busy() { return this.sending || !!this.box.value.trim(); }

  /** Who should be sitting at the table: whoever is picked, or whoever still owes an answer. */
  seated(now: number): string[] {
    if (this.open) return [...this.picked];
    const r = rounds(this.beach).at(-1);
    return r?.asks.some((a) => pending(a, now)) ? r.asks.map((a) => a.bot.id) : [];
  }

  private fit() {
    this.box.style.height = 'auto';
    if (this.box.scrollHeight) this.box.style.height = `${Math.min(120, this.box.scrollHeight + 2)}px`;
    this.go.disabled = !this.box.value.trim() || this.picked.size < 2 || this.sending;
  }

  private async send() {
    const text = this.box.value.trim(), ids = [...this.picked], who = [...ids].sort().join();
    if (!text || ids.length < 2 || this.sending) return;
    this.sending = true;
    this.fit();
    $('hud-oops').textContent = '';
    try {
      // Trying the same question again keeps its number, so nobody is asked twice.
      if (this.trying?.text !== text || this.trying.who !== who) this.trying = { id: newId(), text, who };
      await this.to.send(ids, this.trying.id, text);
      this.trying = null;
      if (this.box.value.trim() === text) this.box.value = '';
    } catch (e) { $('hud-oops').textContent = (e as Error).message; }
    this.sending = false;
    this.fit();
    this.to.changed();
  }

  update(beach: Beach, now: number) {
    this.beach = beach;
    for (const id of this.picked) if (!beach.get(id)?.reachable) this.picked.delete(id);
    if (!this.open) return;
    const bots = [...beach.values()], ready = bots.filter((b) => b.reachable).length, all = rounds(beach);
    const line = (a: Ask) => (a.answers.length ? ago(a.answers.at(-1)!.at, now) : stateLine(a.asked, a.bot.name, now));
    const key = JSON.stringify([bots.map((b) => [b.id, b.name, b.shape, b.color, b.reachable]), [...this.picked], this.sending,
      all.map((r) => [r.id, r.asks.map((a) => [a.bot.id, a.answers.map((m) => m.id), pending(a, now), line(a)])])]);
    this.fit();
    if (key === this.shown) return;
    const fresh = !this.shown || (all.at(-1)?.id ?? '') !== this.newest;
    this.newest = all.at(-1)?.id ?? '';
    this.shown = key;

    const full = this.picked.size >= MOST, focus = (document.activeElement as HTMLElement | null)?.dataset?.seat;
    $('hud-who').replaceChildren(...bots.map((b) => {
      const on = this.picked.has(b.id), t = el('button', '', '', this.face(b), el('span', '', b.name));
      t.type = 'button';
      t.dataset.seat = b.id;
      t.setAttribute('aria-pressed', String(on));
      t.disabled = !b.reachable || this.sending || (full && !on);
      if (!b.reachable) { t.title = `Turn on messages for ${b.name} first`; t.append(el('small', '', 'Messages off')); }
      t.onclick = () => this.toggle(b.id);
      return t;
    }));
    if (focus) $('hud-who').querySelector<HTMLElement>(`[data-seat="${CSS.escape(focus)}"]`)?.focus();

    const n = this.picked.size;
    $('hud-hint').textContent = ready < 2
      ? `A huddle needs two bots with messages turned on. You have ${ready || 'none yet'}. ${bots.length > ready ? "To turn them on, tap a bot, then Chat." : 'Add another bot, then turn on its messages.'}`
      : n < 2 ? `Pick 2 to ${MOST} bots to join you at the table.` : `${n} at the table. Each one answers on its own and can't see the others' answers.`;
    $('hud-add').hidden = !this.live || ready >= 2;
    $('hud-form').hidden = ready < 2;

    const log = $('hud-log'), was = log.scrollTop, f = document.createDocumentFragment();
    for (const r of all) {
      f.append(el('div', 'me ends', '', el('p', '', r.text), el('small', '', ago(r.at, now))));
      for (const a of r.asks) {
        const d = el('div', 'bot ends', '', el('i', 'who', '', this.face(a.bot)), el('strong', '', a.bot.name));
        a.answers.forEach((m) => d.append(el('p', '', m.text)));
        if (pending(a, now)) {
          d.classList.add('thinking');
          const p = el('p', '', '', el('b'), el('b'), el('b'));
          p.setAttribute('aria-label', `${a.bot.name} is thinking`);
          d.append(p);
        } else {
          const s = el('small', '', line(a));
          if (!a.answers.length) {
            d.classList.add('bad');
            const t = el('button', '', 'Open chat');
            t.type = 'button';
            t.onclick = () => this.to.chat(a.bot.id);
            s.append(t);
          }
          d.append(s);
        }
        f.append(d);
      }
    }
    log.hidden = !all.length;
    log.replaceChildren(f);
    // Start at the newest question and stay put while its answers come in.
    const ask = [...log.querySelectorAll<HTMLElement>('.me')].at(-1);
    log.scrollTop = fresh && ask ? ask.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - 10 : was;
  }
}
