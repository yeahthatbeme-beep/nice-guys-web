import { html, useState, useMemo, TopBar, IconBtn, Icon, act, go, back, useLive, Dialog, Confirm, TagBadge, Empty, DigitalTag, formatDate } from './ui.js';
import * as Repo from './repo.js';
import { profileFor, formatToPar, winPct } from './logic.js';
import { useClub } from './club.js';
import { ChallengeComposer } from './challenges.js';

const Stat = ({ v, l }) => html`<div class="stat"><b>${v}</b><span>${l}</span></div>`;

export function StatsBlock({ s }) {
  const pct = winPct(s);
  return html`
    <div class="section">Bag tags</div>
    <div class="stats"><${Stat} v=${s.currentTags.length} l="Tags held now" /><${Stat} v=${s.bestTagEver != null ? '#' + s.bestTagEver : '–'} l="Best tag ever" /><${Stat} v=${s.distinctTagsHeld} l="Tags ever held" /></div>
    <div class="section">Challenges</div>
    <div class="stats"><${Stat} v=${s.challengesWon} l="Won" /><${Stat} v=${s.challengesLost} l="Lost" /><${Stat} v=${pct != null ? pct + '%' : '–'} l="Win %" /></div>
    <div class="stats"><${Stat} v=${s.challengesIssued} l="Issued" /><${Stat} v=${s.challengesReceived} l="Received" /><${Stat} v=${s.defences} l="Tag defences" /></div>
    <div class="section">Rounds</div>
    <div class="stats four"><${Stat} v=${s.rounds} l="Played" /><${Stat} v=${s.roundWins} l="Wins" /><${Stat} v=${s.bestScore ?? '–'} l="Best score" /><${Stat} v=${formatToPar(s.avgToPar)} l="Avg to par" /></div>`;
}

export function HistoryRow({ e }) {
  const verb = e.before == null ? `Got #${e.after}` : e.after == null ? `Lost #${e.before}`
    : e.after < e.before ? `Moved up #${e.before} → #${e.after}` : `Moved down #${e.before} → #${e.after}`;
  return html`<div class="item"><${TagBadge} tag=${e.after} /><div class="main">
    <div class="over">${formatDate(e.time)} · ${e.groupName}</div><div class="title">${verb}</div><div class="sub">${e.source}</div></div></div>`;
}

export function PlayerScreen({ clubId, playerId, uid }) {
  const { club, players, groups, rounds, challenges } = useClub(clubId);
  const [dlg, setDlg] = useState(null);
  const p = players.find((x) => x.id === playerId);
  const stats = useMemo(() => profileFor(playerId, rounds, challenges, groups), [playerId, rounds, challenges, groups]);
  const isAdmin = !!club?.adminIds?.includes(uid);
  const me = players.find((x) => x.linkedUid === uid);
  const isMe = p && p.linkedUid === uid;
  const shared = me && !isMe ? groups.filter((g) => me.id in g.tags && playerId in g.tags) : [];

  if (!p) return html`<${TopBar} title="" onBack=${() => back()} /><${Empty}>${players.length ? 'This player was removed.' : 'Loading…'}<//>`;
  const sub = [club?.name, p.pdgaNumber ? `PDGA #${p.pdgaNumber}` : null, isMe ? 'You' : p.linkedUid ? 'Has the app' : null].filter(Boolean).join(' · ');

  return html`
    <${TopBar} title=${p.name} onBack=${() => back(`/club/${clubId}/players`)}
      actions=${isAdmin ? html`<${IconBtn} icon="edit" label="Edit player" onClick=${() => setDlg('edit')} />` : null} />
    <main class="page">
      <h2 style="margin:4px 0 0;font-size:28px">${p.name}</h2>
      <p class="muted" style="margin-top:2px">${sub}</p>
      ${!me && !p.linkedUid ? html`<button class="btn outline" onClick=${() => act(() => Repo.setPlayerLink(clubId, p.id, uid), 'Linked to your account')}>This is me</button>` : null}
      ${stats.currentTags.length ? html`<div class="tagrow" style="margin-top:16px">${stats.currentTags.map(({ group, tag }) => html`
        <${DigitalTag} key=${group.id} small tag=${tag} groupName=${group.name} playerName=${p.name} clubName=${club?.name || ''}
          totalTags=${Object.keys(group.tags).length} digitalOnly=${group.digitalOnly} />`)}</div>` : null}
      <${StatsBlock} s=${stats} />
      ${stats.history.length ? html`<div class="section">Tag history</div>${stats.history.slice(0, 50).map((e, i) => html`<${HistoryRow} key=${i} e=${e} />`)}` : null}
    </main>
    ${shared.length ? html`<button class="fab solo" onClick=${() => setDlg('challenge')}><${Icon} name="bolt" /> Challenge</button>` : null}
    ${dlg === 'challenge' ? html`<${ChallengeComposer} clubId=${clubId} uid=${uid} players=${players} groups=${groups} challenges=${challenges}
      presetGroupId=${shared[0]?.id} presetOpponentId=${p.id} onClose=${() => setDlg(null)} />` : null}
    ${dlg === 'edit' ? html`<${EditPlayerDialog} p=${p} uid=${uid} onClose=${() => setDlg(null)}
      onSave=${(n, pdga) => act(() => Repo.updatePlayer(clubId, p.id, n, pdga))}
      onUnlink=${() => act(() => Repo.setPlayerLink(clubId, p.id, ''), 'Unlinked')}
      onDelete=${() => setDlg('delete')} />` : null}
    ${dlg === 'delete' ? html`<${Confirm} title=${`Delete ${p.name}?`} confirm="Delete" danger onClose=${() => setDlg(null)}
      message="They'll be removed from every tag group. Past rounds keep their scores."
      onConfirm=${() => act(() => Repo.deletePlayer(clubId, p.id, groups.filter((g) => p.id in g.tags)), null, () => go(`/club/${clubId}/players`))} />` : null}`;
}

function EditPlayerDialog({ p, uid, onSave, onUnlink, onDelete, onClose }) {
  const [name, setName] = useState(p.name);
  const [pdga, setPdga] = useState(p.pdgaNumber || '');
  return html`<${Dialog} title="Edit player" onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class="btn text" disabled=${!name.trim()} onClick=${() => { onClose(); onSave(name, pdga); }}>Save</button>`}>
    <label class="field"><span>Name</span><input value=${name} onInput=${(e) => setName(e.target.value)} /></label>
    <label class="field"><span>PDGA #</span><input value=${pdga} onInput=${(e) => setPdga(e.target.value)} /></label>
    ${p.linkedUid && p.linkedUid !== uid ? html`<button class="btn text" onClick=${() => { onClose(); onUnlink(); }}>Unlink from member account</button><br />` : null}
    <button class="btn text danger" onClick=${onDelete}>Delete player</button>
  <//>`;
}
