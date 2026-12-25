// The messenger on a bot's card. The writing box stays put while everything else redraws, so typing is never lost.
import { ago, type Bot, type Message } from './state';

export interface TalkTo {
  /** Rejects with an Error fit to show. */
  send(bot: string, msg: string, text: string): Promise<void>;
  connect(bot: string, url: string, key: string): Promise<void>;
  message(): Promise<string>;
}
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join('');
const STARTERS = ['What are you working on?', "What's coming up today?", 'Give me a quick update'];
const SLOW = 10 * 60_000;

/** The message is with the bot and an answer could come any moment. */
export const waiting = (b: Bot, now: number) => { const m = b.chat?.at(-1); return !!m && m.from === 'me' && m.state === 'sent' && now - m.at < SLOW; };

export function stateLine(m: Message, name: string, now: number): string {
  if (m.from === 'bot' || m.state === 'answered') return ago(m.at, now);
  if (m.state === 'badkey' || m.why === 'key') return "Grokbot didn't accept the key, so this wasn't delivered. Tap Fix connection and paste both again.";
  if (m.state === 'failed') return "Didn't go through. Check that the routine is on in Grokbot.";
  if (m.state === 'sending' && now - m.at <= 60_000) return 'Sending...';
  // Only ever say "Delivered" when Grokbot said so.
  if (m.state !== 'sent') return `Not sure it arrived. Check your chat with ${name} before sending it again.`;
  return now - m.at > SLOW ? `Delivered, but no answer yet. Check your chat with ${name} in Grokbot.` : `Delivered. ${name} can take a few minutes to answer.`;
}
const dayName = (at: number, now: number) => {
  const d = new Date(at), days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
};
function add<K extends keyof HTMLElementTagNameMap>(to: Node, tag: K, cls = '', text = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  to.appendChild(e);
  return e;
}

export class Talk {
  private bot: Bot | null = null;
  private shown = '';
  private drafts = new Map<string, string>();
  private box = $<HTMLTextAreaElement>('talk-text');
  private go = $<HTMLButtonElement>('talk-go');
  private sending = new Set<string>();
  /** A retry of the same words keeps its number, so the service never sends it twice. */
  private trying = new Map<string, { id: string; text: string }>();
  constructor(private to: TalkTo, private live: boolean, private face: (b: Bot) => Node) {
    $<HTMLFormElement>('talk-form').onsubmit = (e) => { e.preventDefault(); void this.send(this.box.value); };
    this.box.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void this.send(this.box.value); } };
    this.box.oninput = () => { if (this.bot) this.drafts.set(this.bot.id, this.box.value); this.fit(); };
    $('talk-on').onclick = $('talk-fix').onclick = () => void this.openSetup();
    const hook = $<HTMLDialogElement>('hook'), copy = $<HTMLButtonElement>('hook-copy'), text = $<HTMLTextAreaElement>('hook-text');
    $('hook-x').onclick = () => hook.close();
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(text.value); copy.textContent = 'Copied!'; } catch { text.select(); copy.textContent = 'Press Copy on your keyboard'; }
    };
    $<HTMLFormElement>('hook-form').onsubmit = async (e) => {
      e.preventDefault();
      const id = hook.dataset.bot, url = $<HTMLInputElement>('hook-url'), key = $<HTMLInputElement>('hook-key'), save = $<HTMLButtonElement>('hook-go');
      if (!id) return;
      $('hook-oops').textContent = '';
      save.disabled = true;
      try { await this.to.connect(id, url.value, key.value); url.value = key.value = ''; hook.close(); }
      catch (err) { $('hook-oops').textContent = (err as Error).message; }
      save.disabled = false;
    };
  }

  /** The box grows with the words, up to a point, and Send wakes up when there are some. */
  private fit() {
    this.box.style.height = 'auto';
    if (this.box.scrollHeight) this.box.style.height = `${Math.min(120, this.box.scrollHeight + 2)}px`;
    this.go.disabled = !this.box.value.trim() || (!!this.bot && this.sending.has(this.bot.id));
  }
  focus() { this.fit(); if (this.bot?.reachable && matchMedia('(hover: hover)').matches) this.box.focus({ preventScroll: true }); this.bottom(); }
  /** Puts words in the writing box, after anything already there. The owner still presses Send. */
  suggest(words: string) {
    if (!this.bot) return;
    const had = this.box.value.trim();
    if (!had.endsWith(words)) this.box.value = had ? `${had}\n${words}` : words;
    this.drafts.set(this.bot.id, this.box.value);
    this.fit();
    this.box.focus({ preventScroll: true });
  }
  private bottom() { const l = $('talk-log'); l.scrollTop = l.scrollHeight; }

  /** True while something typed or on its way would be lost by a refresh. */
  busy() { return this.sending.size > 0 || !!this.box.value.trim() || [...this.drafts.values()].some((d) => d.trim()); }

  private async openSetup() {
    const b = this.bot, hook = $<HTMLDialogElement>('hook'), text = $<HTMLTextAreaElement>('hook-text'), copy = $<HTMLButtonElement>('hook-copy');
    if (!b) return;
    hook.dataset.bot = b.id;
    // Already set up once: the bot has its routine, so go straight to the two boxes.
    $('hook-first').hidden = !!b.reachable;
    $('hook-title').textContent = b.reachable ? `Fix ${b.name}'s connection` : `Turn on messages for ${b.name}`;
    $('hook-step').textContent = b.reachable ? '' : '2. ';
    $('hook-go').textContent = b.reachable ? 'Save' : 'Turn on messages';
    $('hook-oops').textContent = '';
    $<HTMLInputElement>('hook-url').value = $<HTMLInputElement>('hook-key').value = '';
    copy.textContent = 'Copy message';
    copy.disabled = true;
    text.value = 'One moment...';
    hook.showModal();
    if (b.reachable) return $('hook-url').focus();
    try { text.value = await this.to.message(); copy.disabled = false; } catch { text.value = 'Could not load the message. Close this and try again.'; }
  }

  private async send(words: string) {
    const b = this.bot, text = words.trim();
    if (!b || !text || this.sending.has(b.id)) return;
    this.sending.add(b.id);
    this.go.disabled = true;
    $('talk-oops').textContent = '';
    try {
      const last = this.trying.get(b.id), id = last?.text === text ? last.id : newId();
      this.trying.set(b.id, { id, text });
      await this.to.send(b.id, id, text);
      this.trying.delete(b.id);
      // Keep anything typed for this bot while the message was on its way.
      if ((this.drafts.get(b.id) ?? '').trim() === text) this.drafts.delete(b.id);
      if (this.bot?.id === b.id) this.box.value = this.drafts.get(b.id) ?? '';
    } catch (e) { if (this.bot?.id === b.id) $('talk-oops').textContent = (e as Error).message; }
    this.sending.delete(b.id);
    this.fit();
  }

  show(b: Bot | null, now: number) {
    const moved = b?.id !== this.bot?.id;
    this.bot = b;
    if (!b) { this.shown = ''; return; }
    if (moved) {
      this.box.value = this.drafts.get(b.id) ?? '';
      this.box.placeholder = `Message ${b.name}`;
      this.box.setAttribute('aria-label', `Message ${b.name}`);
      $('talk-oops').textContent = '';
      this.fit();
    }
    const chat = b.chat ?? [], think = waiting(b, now), lastMine = chat.filter((m) => m.from === 'me').at(-1);
    const rows = chat.map((m, i) => {
      const line = (m.huddle ? 'Asked in a huddle. ' : '') + stateLine(m, b.name, now), bad = m.from === 'me' && !['answered', 'sent', 'sending'].includes(m.state ?? '');
      // Times only where a run of messages ends, so the chat stays calm. Problems always show.
      const ends = chat[i + 1]?.from !== m.from || chat[i + 1].at - m.at > 5 * 60_000;
      return { m, bad, day: i && dayName(chat[i - 1].at, now) === dayName(m.at, now) ? '' : dayName(m.at, now), note: bad || m === lastMine || ends ? line : '', ends, again: bad && m.state === 'failed' };
    });
    const key = JSON.stringify([b.id, b.shape, b.color, b.reachable, think, rows.map((r) => [r.m.id, r.m.text, r.day, r.note, r.ends])]);
    if (key === this.shown) return;
    this.shown = key;
    $('talk-form').hidden = !b.reachable;
    $('talk-off').hidden = !!b.reachable;
    // Only offer the fix when something actually went wrong.
    $('talk-fix').hidden = !b.reachable || !this.live || !(rows.at(-1)?.bad);
    const log = $('talk-log'), end = moved || log.scrollHeight - log.scrollTop - log.clientHeight < 60, f = document.createDocumentFragment();
    for (const r of rows) {
      if (r.day) add(f, 'time', '', r.day);
      const d = add(f, 'div', `${r.m.from}${r.bad ? ' bad' : ''}${r.ends ? ' ends' : ''}`);
      if (r.m.from === 'bot') { const a = add(d, 'i', 'who'); if (r.ends) a.append(this.face(b)); }
      add(d, 'p', '', r.m.text);
      if (r.note) {
        const s = add(d, 'small', '', r.note);
        if (r.again) { const t = add(s, 'button', '', 'Send again'); t.type = 'button'; t.onclick = () => void this.send(r.m.text); }
      }
    }
    if (think) {
      const d = add(f, 'div', 'bot ends thinking');
      add(d, 'i', 'who').append(this.face(b));
      const p = add(d, 'p');
      p.setAttribute('aria-label', `${b.name} is thinking`);
      for (let i = 0; i < 3; i++) add(p, 'b');
    }
    if (!rows.length && b.reachable) {
      const d = add(f, 'div', 'hello');
      add(d, 'i', 'who').append(this.face(b));
      add(d, 'p', '', `Say hi to ${b.name}`);
      for (const q of STARTERS) { const t = add(d, 'button', '', q); t.type = 'button'; t.onclick = () => { this.box.value = q; this.drafts.set(b.id, q); this.fit(); this.box.focus(); }; }
    }
    log.hidden = !f.childNodes.length;
    log.replaceChildren(f);
    if (end) this.bottom();
  }
}
