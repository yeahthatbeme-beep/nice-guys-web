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
