// The sign-in window. The pretend beach plays behind it.
import { ask, forgetKey, linkKey } from './live';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** True when this browser is signed in. Otherwise it sets up the sign-in window and the button that opens it. */
export async function comeIn(): Promise<boolean> {
  // The saved demo file has no service behind it.
  if (!location.protocol.startsWith('http')) return false;
  // The start page links here for a look around before setting anything up.
  if (new URLSearchParams(location.search).has('demo')) return false;
  let key = linkKey(), state: { set: boolean; in: boolean; fresh?: true; storage?: false };
  try { state = await ask('/api/door'); } catch {
    $('demo').textContent = "Can't reach your bots. Refresh to try again. (These are pretend.)";
    return false;
  }
  if (state.in) { forgetKey(); return true; }

  const box = $<HTMLDialogElement>('door'), form = $<HTMLFormElement>('door-form'), pass = $<HTMLInputElement>('door-pass'), twice = $<HTMLInputElement>('door-twice');
  const oops = $('door-oops'), go = $<HTMLButtonElement>('door-go'), swap = $<HTMLButtonElement>('door-swap');
  let choosing = false, saved = '';
  const show = (choose: boolean) => {
    choosing = choose;
    const closed = !state.set && !choose, fresh = !!state.fresh;
    $('door-title').textContent = fresh ? 'Welcome to your beach!' : choose ? 'Choose your password' : closed ? 'Not set up yet' : 'Welcome back';
    $('door-text').textContent = fresh ? "It's all yours. Choose a password so only you can get in. Use at least 10 characters, and let your browser save it."
      : state.storage === false ? 'One piece is missing: a place to save your bots. In Vercel, open this project, go to Storage, add Upstash for Redis (the free plan), then redeploy.'
      : choose ? "You'll use it to open your beach on any computer or phone. Use at least 10 characters, and let your browser save it."
      : closed ? 'Open the private link for this beach once to choose a password.' : 'Enter your password to see your bots.';
    form.hidden = closed;
    pass.autocomplete = choose ? 'new-password' : 'current-password';
    $('door-again').hidden = !choose;
    twice.required = choose;
    go.textContent = choose ? 'Save password and go in' : 'Sign in';
    swap.hidden = !key || !state.set || fresh;
    swap.textContent = choose ? 'I know my password' : 'Forgot it? Choose a new one';
    oops.textContent = '';
    pass.value = twice.value = '';
  };
  swap.onclick = () => { show(!choosing); pass.focus(); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    oops.textContent = '';
    if (choosing && pass.value.length < 10) { oops.textContent = 'Use at least 10 characters.'; return pass.focus(); }
    if (choosing && pass.value !== twice.value) { oops.textContent = "Those two don't match. Try again."; return twice.focus(); }
    go.disabled = true;
    try {
      const r = await ask<{ back?: string }>('/api/door', { do: state.fresh ? 'start' : choosing ? 'choose' : 'enter', password: pass.value }, choosing && !state.fresh ? key : null);
      forgetKey();
      if (r.back) return keep(r.back);
      location.reload();
    } catch (err) {
      // A link that no longer works shouldn't keep offering a new password.
      if (choosing && (err as { status?: number }).status === 401) { forgetKey(); key = null; show(false); oops.textContent = "That private link doesn't work. Check that you copied all of it."; }
      else oops.textContent = (err as Error).message;
      go.disabled = false;
      pass.focus();
    }
  };
  /** The one time the private link can be shown. */
  const keep = (code: string) => {
    saved = `${location.origin}/#key=${code}`;
    $('door-title').textContent = 'Save your spare key';
    $('door-text').textContent = "This private link lets you choose a new password if you ever forget yours. Keep it somewhere safe, like your notes, and don't share it. You'll only see it this once.";
    form.hidden = swap.hidden = $('door-demo').hidden = $('door-x').hidden = true;
    $('door-keep').hidden = false;
    $<HTMLInputElement>('door-link').value = saved;
    box.oncancel = (e) => e.preventDefault();
    $('door-copy').focus();
  };
  $('door-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(saved); $('door-copy').textContent = 'Copied!'; }
    catch { $<HTMLInputElement>('door-link').select(); $('door-copy').textContent = 'Press Copy on your keyboard'; }
  };
  $('door-in').onclick = () => location.reload();
  const open = () => { show(!state.set && (!!key || !!state.fresh)); box.showModal(); if (!form.hidden) pass.focus(); };
  $('door-x').onclick = $('door-demo').onclick = () => box.close();
  $('enter').hidden = false;
  $('enter').onclick = open;
  open();
  return false;
}

export async function leave() {
  await ask('/api/door', { do: 'leave' });
  forgetKey();
  location.reload();
}
