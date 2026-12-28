// The page people are sent to. It helps them get a beach of their own, and has nothing to do with anyone's bots.
import '@fontsource/shrikhand';
import '@fontsource-variable/rubik';
import './start.css';
import { botLink, HELPERS, helperWords, type Helper } from './helpers';

const INSTALL = 'https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fzbabiarz%2Fbot-beach&project-name=bot-beach&repository-name=bot-beach&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22upstash%22%2C%22productSlug%22%3A%22upstash-kv%22%2C%22protocol%22%3A%22storage%22%7D%5D';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const copy = $<HTMLButtonElement>('copy'), app = $<HTMLAnchorElement>('open');
$<HTMLAnchorElement>('install').href = INSTALL;

let words = '';
const show = (way: string) => {
  document.querySelectorAll<HTMLButtonElement>('[data-way]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.way === way)));
  const helper = HELPERS[way as Helper], mine = way === 'guide';
  $('self').hidden = $('install').hidden = !mine;
  $('helped').hidden = mine;
  words = helperWords(way as Helper, location.origin);
  $('intro').textContent = helper.intro;
  $('tip').textContent = helper.tip;
  $('where').textContent = helper.where;
  $('words').textContent = words;
  copy.textContent = 'Copy the message';
  app.hidden = way !== 'grok' && !mine;
  app.textContent = mine ? '1. Open my Grok Bot guide' : 'Open Grok Bot';
  copy.className = app.hidden ? 'go' : 'second';
  app.href = botLink(words);
};
const save = async () => { try { await navigator.clipboard.writeText(words); return true; } catch { return false; } };
copy.onclick = async () => {
  if (await save()) { copy.textContent = 'Copied!'; return; }
  $('words').closest('details')!.open = true;
  getSelection()?.selectAllChildren($('words'));
  copy.textContent = 'Press Copy on your keyboard';
};
// Copied as well, for anyone whose app doesn't open by itself.
app.onclick = () => { void save().then((ok) => { if (ok) copy.textContent = 'Copied too, in case nothing opened'; }); };
document.querySelectorAll<HTMLButtonElement>('[data-way]').forEach((b) => (b.onclick = () => show(b.dataset.way!)));
show('guide');
