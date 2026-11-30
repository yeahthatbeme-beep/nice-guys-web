import { html, useState, TopBar, IconBtn, Icon, act, go, back, useLive, Dialog, Confirm, TagBadge, Empty, DigitalTag, share, formatDate } from './ui.js';
import * as Repo from './repo.js';
import { TagLogic } from './logic.js';
import { GroupDialog } from './club.js';
import { ChallengeComposer } from './challenges.js';

export function GroupScreen({ clubId, groupId, uid }) {
  const club = useLive((cb) => Repo.watchClub(clubId, cb), [clubId], undefined);
  const g = useLive((cb) => Repo.watchGroup(clubId, groupId, cb), [clubId, groupId], undefined);
  const players = useLive((cb) => Repo.watchPlayers(clubId, cb), [clubId], []);
  const rounds = useLive((cb) => Repo.watchRounds(clubId, cb), [clubId], []);
  const challenges = useLive((cb) => Repo.watchChallenges(clubId, cb), [clubId], []);
  const [dlg, setDlg] = useState(null); // 'add' | 'edit' | 'delete' | {view:p} | {tag:p} | {challenge:p}
  const isAdmin = !!club?.adminIds?.includes(uid);
  if (g === undefined) return html`<${TopBar} title="" onBack=${() => back()} /><${Empty}>Loading…<//>`;
  if (g === null) return html`<${TopBar} title="" onBack=${() => go(`/club/${clubId}/tags`)} /><${Empty}>This tag group was deleted.<//>`;

  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const holders = Object.entries(g.tags).sort((a, b) => a[1] - b[1]);
  const me = players.find((p) => p.linkedUid === uid);
  const recent = rounds.filter((r) => r.tagGroupId === groupId).slice(0, 10);
  const total = holders.length;

  return html`
    <${TopBar} title=${g.name} onBack=${() => back(`/club/${clubId}/tags`)} actions=${html`
      <${IconBtn} icon="share" label="Share standings" onClick=${() => share([`${g.name} bag tags`, ...holders.map(([pid, t]) => `#${t}  ${byId[pid]?.name || '?'}`)].join('\n'))} />
      ${isAdmin ? html`<${IconBtn} icon="edit" label="Edit group" onClick=${() => setDlg('edit')} />
        <${IconBtn} icon="trash" label="Delete group" onClick=${() => setDlg('delete')} />` : null}`} />
    <main class="page">
      <div class="label">${g.digitalOnly ? 'Digital-only group · no physical tags' : 'Physical tags'}</div>
      ${g.description ? html`<p class="muted">${g.description}</p>` : null}
      ${!holders.length ? html`<p>${isAdmin ? 'No tags handed out yet. Add tag holders, or record a round with “give new players the next tags” switched on.' : 'No tags handed out yet.'}</p>` : null}
      ${holders.map(([pid, t]) => {
        const p = byId[pid];
        return html`<div class=${'item' + (p ? ' tap' : '')} key=${pid} onClick=${p ? () => setDlg({ view: p }) : null}>
          <${TagBadge} tag=${t} /><div class="main"><div class="title">${p?.name || 'Removed player'}${p?.linkedUid === uid ? ' (you)' : ''}</div></div></div>`;
      })}
      ${recent.length ? html`<div class="section">Recent tag rounds</div>
        ${recent.map((r) => {
          const moves = (r.tagChanges || []).filter((c) => c.before !== c.after);
          const txt = moves.length ? moves.slice(0, 4).map((c) => `${c.playerName} → #${c.after}`).join(', ') + (moves.length > 4 ? ' …' : '') : 'No tags changed hands';
          return html`<div class="item tap" key=${r.id} onClick=${() => go(`/club/${clubId}/round/${r.id}`)}>
            <div class="main"><div class="over">${formatDate(r.playedAt)}</div><div class="title">${r.courseName || 'Round'}</div><div class="sub">${txt}</div></div></div>`;
        })}` : null}
    </main>
    ${isAdmin ? html`<button class="fab solo" onClick=${() => setDlg('add')}><${Icon} name="add" /> Add tag holder</button>` : null}

    ${dlg?.view ? (() => {
      const p = dlg.view; const t = g.tags[p.id];
      if (t == null) return null;
      const canChallenge = me && me.id !== p.id && me.id in g.tags;
      return html`<div class="scrim" onClick=${(e) => { if (e.target === e.currentTarget) setDlg(null); }}>
        <div class="dialog bare">
          <${DigitalTag} tag=${t} groupName=${g.name} playerName=${p.name} clubName=${club?.name || ''} totalTags=${total} digitalOnly=${g.digitalOnly} />
          <div class="row" style="justify-content:center;margin-top:14px">
            ${canChallenge ? html`<button class="btn" onClick=${() => setDlg({ challenge: p })}>Challenge</button>` : null}
            <button class="btn outline" onClick=${() => go(`/club/${clubId}/player/${p.id}`)}>Profile</button>
          </div>
          <div class="row" style="justify-content:center">
            ${isAdmin ? html`<button class="btn text" onClick=${() => setDlg({ tag: p })}>Edit tag</button>` : null}
            <button class="btn text" onClick=${() => setDlg(null)}>Close</button>
          </div>
        </div></div>`;
    })() : null}

    ${dlg?.challenge ? html`<${ChallengeComposer} clubId=${clubId} uid=${uid} players=${players} groups=${[g]} challenges=${challenges}
      presetGroupId=${g.id} presetOpponentId=${dlg.challenge.id} onClose=${() => setDlg(null)} />` : null}
    ${dlg?.tag ? html`<${EditTagDialog} p=${dlg.tag} current=${g.tags[dlg.tag.id]} onClose=${() => setDlg(null)}
      onSave=${(n) => act(() => Repo.assignTag(clubId, groupId, dlg.tag.id, n))}
      onRemove=${() => act(() => Repo.assignTag(clubId, groupId, dlg.tag.id, null), `${dlg.tag.name} removed from ${g.name}`)} />` : null}
    ${dlg === 'add' ? html`<${AddHolderDialog} g=${g} players=${players} onClose=${() => setDlg(null)}
      onAdd=${(pid, n) => act(() => Repo.assignTag(clubId, groupId, pid, n))} />` : null}
    ${dlg === 'edit' ? html`<${GroupDialog} title="Edit group" confirm="Save" initial=${g} onClose=${() => setDlg(null)}
      onSubmit=${(n, d, dig) => act(() => Repo.updateTagGroup(clubId, groupId, n, d, dig))} />` : null}
    ${dlg === 'delete' ? html`<${Confirm} title=${`Delete ${g.name}?`} confirm="Delete" danger onClose=${() => setDlg(null)}
      message="All tags in this group are cleared. Rounds stay in the leaderboard."
      onConfirm=${() => act(() => Repo.deleteTagGroup(clubId, groupId), null, () => go(`/club/${clubId}/tags`))} />` : null}`;
}

function EditTagDialog({ p, current, onSave, onRemove, onClose }) {
  const [v, setV] = useState(current != null ? String(current) : '');
  const n = parseInt(v, 10);
  return html`<${Dialog} title=${p.name} onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class="btn text" disabled=${!(n > 0)} onClick=${() => { onClose(); onSave(n); }}>Save</button>`}>
    <p class="muted small">Change their tag number. If someone already holds it, the two swap.</p>
    <label class="field"><span>Tag number</span><input inputmode="numeric" value=${v} onInput=${(e) => setV(e.target.value.replace(/\D/g, ''))} autofocus /></label>
    <button class="btn text danger" onClick=${() => { onClose(); onRemove(); }}>Remove from group</button>
  <//>`;
}

function AddHolderDialog({ g, players, onAdd, onClose }) {
  const available = players.filter((p) => !(p.id in g.tags));
  const [chosen, setChosen] = useState(null);
  const [v, setV] = useState(String(TagLogic.nextFreeTag(g.tags)));
  const n = parseInt(v, 10);
  return html`<${Dialog} title="Add tag holder" onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class="btn text" disabled=${!chosen || !(n > 0)} onClick=${() => { onClose(); onAdd(chosen, n); }}>Add</button>`}>
    <label class="field"><span>Tag number</span><input inputmode="numeric" value=${v} onInput=${(e) => setV(e.target.value.replace(/\D/g, ''))} /></label>
    <div class="label">Player</div>
    ${!available.length ? html`<p class="muted">Everyone already has a tag. Add players on the Players tab.</p>` : null}
    <div style="max-height:280px;overflow:auto">${available.map((p) => html`<div class="item tap" key=${p.id} onClick=${() => setChosen(p.id)}>
      <div class="main"><div class=${chosen === p.id ? 'title' : ''}>${p.name}</div></div>${chosen === p.id ? html`<b style="color:var(--cyan)">✓</b>` : null}</div>`)}</div>
  <//>`;
}
