import { html, useState, Dialog } from './ui.js';
import { matchPlayers } from './udisc.js';

const NEW = '__new__';
const SKIP = '__skip__';

/**
 * Review a UDisc export: confirm who each UDisc player is in this club.
 * onApply(rows) gets [{ name, username, pdga, score, target: playerId | NEW }] (skipped rows left out).
 */
export function UdiscImportDialog({ result, fileName, players, onApply, onClose }) {
  const matched = matchPlayers(result.players, players);
  const [choice, setChoice] = useState(() => Object.fromEntries(matched.map((m, i) => [i, m.playerId || NEW])));
  const [divs, setDivs] = useState(() => new Set(result.divisions));
  const multiDiv = result.divisions.length > 1;
  const inDiv = (m) => !multiDiv || !m.division || divs.has(m.division);

  const chosen = matched.map((m, i) => ({ ...m, target: choice[i] })).filter((m) => inDiv(m) && m.target !== SKIP);
  const ids = chosen.map((m) => m.target).filter((t) => t !== NEW);
  const dupes = new Set(ids.filter((t, i) => ids.indexOf(t) !== i));
  const newCount = chosen.filter((m) => m.target === NEW).length;
  const ok = chosen.length > 0 && dupes.size === 0;
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name));

  return html`<${Dialog} title="Import from UDisc" onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class="btn text" disabled=${!ok} onClick=${() => { onClose(); onApply(chosen); }}>Use ${chosen.length} scores</button>`}>
    <p class="muted small">${fileName}<br />${result.players.length} players${result.par ? ` · par ${result.par}` : ''}${result.skipped.length ? ` · ${result.skipped.length} without a score skipped` : ''}</p>
    ${multiDiv ? html`<div class="label">Divisions</div><div class="chips">${result.divisions.map((d) => html`
      <button class=${'chip' + (divs.has(d) ? ' on' : '')} onClick=${() => { const s = new Set(divs); s.has(d) ? s.delete(d) : s.add(d); setDivs(s); }}>${d}</button>`)}</div>` : null}
    <p class="small">Check who each UDisc player is. Matches are remembered for next time.</p>
    <div style="max-height:46vh;overflow:auto;margin:0 -4px">
      ${matched.map((m, i) => inDiv(m) ? html`<div class="item" key=${i} style="flex-wrap:wrap">
        <div class="main" style="min-width:140px">
          <div class="title">${m.name} <span class="muted">${m.score}</span></div>
          <div class="sub">${[m.username && '@' + m.username, m.pdga && 'PDGA #' + m.pdga, multiDiv && m.division].filter(Boolean).join(' · ')}
            ${m.playerId && choice[i] === m.playerId ? html` · <span style="color:var(--cyan)">matched by ${m.how}</span>` : null}</div>
        </div>
        <select class="field" style="margin:0;max-width:200px;background:var(--carbon);border:1.5px solid ${dupes.has(choice[i]) ? 'var(--error)' : 'var(--steel)'};border-radius:10px;padding:10px"
          value=${choice[i]} onChange=${(e) => setChoice({ ...choice, [i]: e.target.value })}>
          <option value=${NEW}>+ Add as new player</option>
          <option value=${SKIP}>Skip</option>
          ${sorted.map((p) => html`<option value=${p.id}>${p.name}</option>`)}
        </select>
      </div>` : null)}
    </div>
    ${dupes.size ? html`<p class="error small">Two UDisc players are set to the same club player.</p>` : null}
    ${newCount ? html`<p class="muted small">${newCount} new player${newCount === 1 ? '' : 's'} will be added to the club.</p>` : null}
  <//>`;
}

export const IMPORT_NEW = NEW;

// ---------- How-to (same text as the Android app) ----------
const STEPS = [
  ['Export the results from UDisc', [
    'Wait until every card is submitted and the event is final.',
    'UDisc app: open the league event, go to Scores, and tap Export. Save the file to your phone (Files or Downloads).',
    'udisc.com: open the event page, go to the Scores tab, and click Export. It downloads an .xlsx file.',
  ]],
  ['Start the import', [
    'In Nice Guys, open your club and tap Record round (on the Board or Rounds tab). Only club admins see it.',
    'Tap Import from UDisc and choose the file you exported. On iPhone, tap Browse and look in Downloads.',
  ]],
  ['Check who is who', [
    'Each UDisc player shows their score and the club player they matched, by UDisc username, PDGA number or name.',
    'Change a match with the menu next to the name. Pick + Add as new player for someone not in the club yet, or Skip to leave them out.',
    'If the event had several divisions, choose which ones count.',
    'Tap Use scores. Matches are remembered, so next week it is automatic.',
  ]],
  ['Swap the tags and save', [
    'The date, par, course and scores are filled in for you. Fix the course name if you like.',
    'Pick the bag tag group. Leave "Give new players the next tags" on so first-timers get a tag.',
    'Check the tag swap preview, then tap Save. Tags, the leaderboard and profiles update for everyone.',
  ]],
];
const TIPS = [
  'Players with no score (DNF) are skipped automatically.',
  'Ties go to whoever came in holding the lower tag, the same as a hand-entered round.',
  'Imported the wrong file? Open the round and delete it. Tags go back, as long as it is still the latest round or challenge in that group.',
  'The import only reads scores. It never changes anything in UDisc.',
];

export function HowToImportDialog({ onClose }) {
  return html`<${Dialog} title="How to import from UDisc" onClose=${onClose}
    actions=${html`<button class="btn text" onClick=${onClose}>Got it</button>`}>
    <p class="muted small">For club admins. Takes about a minute after league night.</p>
    ${STEPS.map(([title, lines], i) => html`<div style="margin:14px 0">
      <div class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:12px">
        <span class="tagbadge one" style="min-width:32px;height:32px;font-size:15px">${i + 1}</span>
        <div><div class="title" style="font-weight:800;margin-top:4px">${title}</div>
          <ul style="margin:6px 0 0;padding-left:18px">${lines.map((l) => html`<li class="small" style="margin:4px 0">${l}</li>`)}</ul></div>
      </div></div>`)}
    <div class="section" style="margin-top:18px">Good to know</div>
    <ul style="margin:0;padding-left:18px">${TIPS.map((t) => html`<li class="small muted" style="margin:4px 0">${t}</li>`)}</ul>
  <//>`;
}
