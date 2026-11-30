// Shared UI pieces: Preact + htm (no build step), icons, dialogs, toast, helpers.
export { html, render, useState, useEffect, useMemo, useRef, useCallback } from 'https://unpkg.com/htm@3.1.1/preact/standalone.module.js';
import { html, useState, useEffect } from 'https://unpkg.com/htm@3.1.1/preact/standalone.module.js';

// ---------- Icons (Material, 24px) ----------
const P = {
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  settings: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87a.48.48 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.48.48 0 0 0-.12-.61l-2.01-1.58zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z',
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  trophy: 'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z',
  tag: 'M21.41 11.58l-9-9A2 2 0 0 0 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58s1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41s-.23-1.06-.59-1.42zM5.5 7a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
  bolt: 'M7 2v11h3v9l7-12h-4l4-8z',
  history: 'M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.95 8.95 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
  groups: 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  share: 'M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11A3 3 0 1 0 15 5c0 .24.04.47.09.7L8.04 9.81A3 3 0 1 0 6 15c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65a2.92 2.92 0 1 0 2.92-2.92z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  account: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm0 14.2a7.2 7.2 0 0 1-6-3.22c.03-1.99 4-3.08 6-3.08s5.97 1.09 6 3.08a7.2 7.2 0 0 1-6 3.22z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  join: 'M15 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
};
export const Icon = ({ name }) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${P[name]} /></svg>`;
export const IconBtn = ({ icon, label, onClick }) =>
  html`<button class="icon-btn" aria-label=${label} title=${label} onClick=${onClick}><${Icon} name=${icon} /></button>`;

// ---------- Navigation ----------
export const go = (path) => { location.hash = '#' + path; };
export const back = (fallback = '/') => { if (history.length > 1) history.back(); else go(fallback); };

export function TopBar({ title, onBack, actions, logo }) {
  return html`<header class="bar">
    ${onBack ? html`<${IconBtn} icon="back" label="Back" onClick=${onBack} />` : null}
    ${logo ? html`<img class="logo" src="./logo.png" alt="Nice Guys" />` : null}
    <h1>${title}</h1>
    ${actions}
  </header>`;
}

// ---------- Toast + actions ----------
let pushToast = () => {};
export const toast = (msg) => pushToast(msg);
export function ToastHost() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let t;
    pushToast = (m) => { setMsg(m); clearTimeout(t); t = setTimeout(() => setMsg(null), 3500); };
  }, []);
  return msg ? html`<div class="toast" role="status">${msg}</div>` : null;
}

export function friendlyError(e) {
  const code = e?.code || '';
  const map = {
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'No account with that email.',
    'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
    'auth/weak-password': 'Passwords need at least 6 characters.',
    'auth/invalid-email': 'That email address looks wrong.',
    'auth/popup-closed-by-user': null,
    'auth/cancelled-popup-request': null,
    'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups and try again.',
    'permission-denied': "You don't have permission to do that.",
    unavailable: "You're offline. Try again when you have signal.",
  };
  if (code in map) return map[code];
  return e?.message || 'Something went wrong';
}

/** Run an async action, toast errors (and an optional success message). */
export async function act(fn, success, onDone) {
  try {
    await fn();
    if (success) toast(success);
    onDone?.();
  } catch (e) {
    console.error(e);
    const m = friendlyError(e);
    if (m) toast(m);
  }
}

// ---------- Hooks ----------
/** Subscribe to a live Firestore source. subscribe(cb) must return an unsubscribe function. */
export function useLive(subscribe, deps, initial) {
  const [v, setV] = useState(initial);
  useEffect(() => {
    setV(initial);
    const unsub = subscribe(setV);
    return () => unsub && unsub();
  }, deps);
  return v;
}

// ---------- Dialogs ----------
export function Dialog({ title, children, actions, onClose }) {
  return html`<div class="scrim" onClick=${(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
    <div class="dialog" role="dialog" aria-label=${title}>
      ${title ? html`<h2>${title}</h2>` : null}
      ${children}
      ${actions ? html`<div class="actions">${actions}</div>` : null}
    </div>
  </div>`;
}

export function Confirm({ title, message, confirm, onConfirm, onClose, danger }) {
  return html`<${Dialog} title=${title} onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class=${'btn text' + (danger ? ' danger' : '')} onClick=${() => { onClose(); onConfirm(); }}>${confirm}</button>`}>
    <p class="muted">${message}</p>
  <//>`;
}

/** One or two text fields. onSubmit(a, b). */
export function FieldsDialog({ title, message, label1, initial1 = '', label2, initial2 = '', numeric, confirm, onSubmit, onClose }) {
  const [a, setA] = useState(initial1);
  const [b, setB] = useState(initial2);
  const ok = a.trim().length > 0;
  const submit = (e) => { e?.preventDefault(); if (ok) { onClose(); onSubmit(a, b); } };
  return html`<${Dialog} title=${title} onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class="btn text" disabled=${!ok} onClick=${submit}>${confirm}</button>`}>
    <form onSubmit=${submit}>
      ${message ? html`<p class="muted small">${message}</p>` : null}
      <label class="field"><span>${label1}</span>
        <input value=${a} onInput=${(e) => setA(e.target.value)} inputmode=${numeric ? 'numeric' : 'text'} autofocus /></label>
      ${label2 ? html`<label class="field"><span>${label2}</span>
        <input value=${b} onInput=${(e) => setB(e.target.value)} /></label>` : null}
    </form>
  <//>`;
}

// ---------- Small components ----------
export const TagBadge = ({ tag }) =>
  html`<span class=${'tagbadge' + (tag === 1 ? ' one' : '')}>${tag == null ? '–' : '#' + tag}</span>`;

export const Empty = ({ children }) => html`<div class="empty">${children}</div>`;

export function DigitalTag({ tag, groupName, playerName, clubName, totalTags, digitalOnly, small }) {
  const n = String(tag);
  const base = small ? 0.62 : 1;
  const size = (n.length === 1 ? 150 : n.length === 2 ? 128 : n.length === 3 ? 96 : 72) * base;
  return html`<div class="dtag">
    <div class="hole"></div>
    <div class="brand">NICE GUYS</div>
    <div class="grp">${groupName}</div>
    <div class="num" style=${`font-size:${size}px`}>${n}</div>
    <hr />
    <div class="kind" style=${`color:${digitalOnly ? 'var(--cyan)' : 'var(--cyan-dim)'}`}>${digitalOnly ? 'DIGITAL TAG' : 'PHYSICAL TAG ON FILE'}</div>
    <div class="who">${playerName}</div>
    <div class="club">${clubName}${totalTags > 0 ? `  ·  ${tag} of ${totalTags}` : ''}</div>
  </div>`;
}

// ---------- Formatting ----------
export const formatDate = (ms) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

export async function share(text) {
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); } catch { toast('Could not share'); }
}
