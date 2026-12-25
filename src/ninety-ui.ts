// The 90/10 bar and its window. All text is set as plain text.
import { MAX_TEXT, MOST_ITEMS, NONE, WEEK, week, type Felt, type Job, type Week } from './ninety';
import { ago, type Beach } from './state';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', ...kids: Node[]) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  e.append(...kids);
  return e;
}
const button = (text: string, cls: string, go: () => void) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = go; return b; };

export class NinetyTen {
  private beach: Beach = new Map();
  private now = 0;
  private editing = false;
  private saving = false;
  private shown = '';
  private unfolded = new Set<string>();
  private box = $<HTMLDialogElement>('plan');
  private body = $('plan-body');
  /** `save` sends one change and resolves once the beach has it. */
  constructor(private save: (change: object) => Promise<void>, private live: boolean, private tellBots: () => void) {
    $('ten').onclick = () => { this.editing = !this.beach.plan; this.shown = ''; $('plan-oops').textContent = ''; this.draw(); this.box.showModal(); };
    $('plan-x').onclick = () => this.box.close();
  }

  update(beach: Beach, now: number, hide: boolean) {
    this.beach = beach;
    this.now = now;
    const w = week(beach, now), bar = $('ten');
    bar.hidden = hide || !beach.size;
    const key = w ? w.items.map((x) => (x.times ? 1 : 0)).join('') : 'none';
    if (bar.dataset.key !== key) {
      bar.dataset.key = key;
      bar.replaceChildren(el('b', '', w ? 'My 90/10' : 'Set up my 90/10'), ...(w ? [
        el('span', 'bar', '', ...[...w.items].sort((a, b) => Number(!!b.times) - Number(!!a.times)).map((x) => el('i', x.times ? 'on' : ''))),
        el('span', '', `${w.helped} of ${w.items.length}`)] : []));
      bar.setAttribute('aria-label', w ? `My 90/10: bots helped with ${w.helped} of ${w.items.length} this week` : 'Set up my 90/10');
    }
    if (this.box.open) this.draw();
  }

  private async change(c: object, then?: () => void) {
    if (this.saving) return;
    this.saving = true;
    $('plan-oops').textContent = '';
    this.body.inert = true;
    try { await this.save(c); then?.(); } catch (e) { $('plan-oops').textContent = (e as Error).message; }
    this.saving = false;
    this.body.inert = false;
    this.shown = '';
    // A failed save keeps what was typed.
    if (!this.editing || !this.body.querySelector('form')) this.draw();
  }

  private draw() {
    if (this.editing) { if (!this.body.querySelector('form')) this.edit(); return; }
    const w = week(this.beach, this.now), plan = this.beach.plan;
    if (!w || !plan) return;
    // Never pull a list out from under someone choosing from it.
    if (this.shown && this.body.contains(document.activeElement) && document.activeElement?.tagName === 'SELECT') return;
    const last = plan.felt.at(-1), felt = last && this.now - last.at < WEEK ? last.more : null;
    const key = JSON.stringify([w, plan.ten, felt, Math.floor(this.now / 60_000)]);
    if (key === this.shown) return;
    this.shown = key;
    const focus = (document.activeElement as HTMLElement | null)?.dataset?.f, scroll = this.box.scrollTop;
    $('plan-title').textContent = 'My 90/10';
    const fold = (id: string, name: string, note: string, jobs: Job[], on: boolean) => {
      const s = el('summary', '', '', el('i', on ? 'on' : ''), el('span', '', name), el('small', '', note)), d = el('details', '', '', s, ...jobs.map((j) => this.job(j, w, id)));
      s.dataset.f = id;
      if (!jobs.length) d.append(el('p', 'none', 'When a bot finishes a job that helps with this, it shows up here.'));
      d.open = this.unfolded.has(id);
      d.ontoggle = () => { if (d.open) this.unfolded.add(id); else this.unfolded.delete(id); };
      return d;
    };
    const count = (n: number) => `${n} ${n === 1 ? 'job' : 'jobs'}`, total = (jobs: Job[]) => jobs.reduce((n, j) => n + j.times, 0);
    const ask = (more: Felt, text: string) => { const b = button(text, '', () => void this.change({ do: 'felt', more })); b.dataset.f = more; b.setAttribute('aria-pressed', String(felt === more)); return b; };
    this.body.replaceChildren(
      el('p', '', w.helped ? `In the last 7 days, your bots helped with ${w.helped} of the ${w.items.length} things you want off your plate.` : 'No bot has helped with your list in the last 7 days yet.'),
      el('h3', '', 'Off my plate (my 90%)'),
      ...w.items.map((x) => fold(x.id, x.text, x.times ? count(x.times) : 'No help yet', x.jobs, !!x.times)),
      ...(w.unsorted.length ? [el('h3', '', `Not sorted yet (${w.unsorted.length})`), el('p', 'hint', 'Pick where each one goes. Jobs with the same name will follow by themselves.'), ...w.unsorted.map((j) => this.job(j, w, ''))] : []),
      ...(w.other.length ? [fold(NONE, 'Everything else', count(total(w.other)), w.other, false)] : []),
      ...(plan.ten.length ? [el('h3', '', 'What I love doing (my 10%)'), el('div', 'skills', '', ...plan.ten.map((t) => el('span', '', t)))] : []),
      el('h3', '', 'Did you get more time for your 10% this week?'),
      el('div', 'felt', '', ask('yes', 'Yes'), ask('same', 'About the same'), ask('no', 'No')),
      el('div', 'row', '', button('Change my lists', 'edit', () => { this.editing = true; this.body.replaceChildren(); this.draw(); }), ...(this.live ? [button('Let my bots sort their own', 'edit', this.tellBots)] : [])),
    );
    if (focus) this.body.querySelector<HTMLElement>(`[data-f="${CSS.escape(focus)}"]`)?.focus();
    this.box.scrollTop = scroll;
  }

  private job(j: Job, w: Week, here: string) {
    const pick = el('select');
    pick.setAttribute('aria-label', `Where "${j.title}" goes`);
    if (!here) pick.append(new Option('Goes with...', ''));
    for (const x of w.items) pick.append(new Option(x.text, x.id));
    pick.append(new Option('Something else', NONE));
    pick.value = here;
    pick.onchange = () => { const to = pick.value; pick.blur(); if (to && to !== here) void this.change({ do: 'sort', job: j.title, to }); };
    return el('div', 'job', '', el('div', '', '', el('span', '', j.title), el('small', '', `${j.bots.join(', ')}${j.times > 1 ? `, ${j.times} times` : ''}, ${ago(j.at, this.now)}`)), pick);
  }

  private edit() {
    const plan = this.beach.plan;
    $('plan-title').textContent = plan ? 'Change my lists' : 'Set up my 90/10';
    const list = (label: string, hint: string, rows: { id?: string; text: string }[]) => {
      const box = el('fieldset', '', '', el('legend', '', label), el('p', 'hint', hint)), more = button('Add another', 'plain', () => { const i = add(); i.focus(); });
      const fit = () => { more.hidden = box.querySelectorAll('input').length >= MOST_ITEMS; };
      const add = (x: { id?: string; text: string } = { text: '' }) => {
        const i = el('input');
        i.type = 'text';
        i.maxLength = MAX_TEXT;
        i.value = x.text;
        if (x.id) i.dataset.id = x.id;
        i.setAttribute('aria-label', label);
        const row = el('div', 'line', '', i, button('×', 'drop', () => { row.remove(); fit(); more.focus(); }));
        row.lastElementChild!.setAttribute('aria-label', 'Remove this one');
        more.before(row);
        fit();
        return i;
      };
      box.append(more);
      (rows.length ? rows : [{ text: '' }, { text: '' }, { text: '' }]).forEach(add);
      return box;
    };
    const ninety = list('What do you want off your plate?', 'Your 90%. The jobs you wish someone else did.', plan?.ninety ?? []);
    const ten = list('What do you love doing?', 'Your 10%. The things you want more time for.', (plan?.ten ?? []).map((text) => ({ text })));
    const go = el('button', 'go', 'Save');
    go.type = 'submit';
    const form = el('form', '', '', ninety, ten, go, ...(plan ? [button('Never mind', 'plain', () => { this.editing = false; this.shown = ''; $('plan-oops').textContent = ''; this.draw(); })] : []));
    form.onsubmit = (e) => {
      e.preventDefault();
      const read = (f: HTMLElement) => [...f.querySelectorAll('input')].map((i) => ({ id: i.dataset.id, text: i.value }));
      void this.change({ do: 'plan', ninety: read(ninety), ten: read(ten).map((x) => x.text) }, () => { this.editing = false; });
    };
    this.body.replaceChildren(form);
  }
}
