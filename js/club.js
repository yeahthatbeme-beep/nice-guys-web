import { html, useState, useMemo, TopBar, IconBtn, Icon, act, go, back, useLive, Dialog, Confirm, FieldsDialog,
  TagBadge, Empty, share, formatDate } from './ui.js';
import * as Repo from './repo.js';
import { leaderboard, formatToPar, yearOf, LeaderboardSort, needsActionFrom } from './logic.js';
import { ChallengesTab, ChallengeComposer } from './challenges.js';

const TABS = [
  ['board', 'Board', 'trophy'],
  ['tags', 'Tags', 'tag'],
  ['challenges', 'Challenges', 'bolt'],
  ['rounds', 'Rounds', 'history'],
  ['players', 'Players', 'groups'],
];

export function useClub(clubId) {
  const club = useLive((cb) => Repo.watchClub(clubId, cb), [clubId], undefined);
  const players = useLive((cb) => Repo.watchPlayers(clubId, cb), [clubId], []);
  const groups = useLive((cb) => Repo.watchGroups(clubId, cb), [clubId], []);
  const rounds = useLive((cb) => Repo.watchRounds(clubId, cb), [clubId], []);
  const challenges = useLive((cb) => Repo.watchChallenges(clubId, cb), [clubId], []);
  return { club, players, groups, rounds, challenges };
}

export function ClubScreen({ clubId, uid, tab }) {
  const d = useClub(clubId);
  const { club, players, groups, rounds, challenges } = d;
  const isAdmin = !!club?.adminIds?.includes(uid);
  const [dlg, setDlg] = useState(null);
  const waiting = challenges.filter((c) => needsActionFrom(c, uid, isAdmin)).length;
  const setTab = (t) => { location.replace(`#/club/${clubId}/${t}`); };

  if (club === null) return html`<${TopBar} title="" onBack=${() => go('/')} /><${Empty}>This club isn't available. You may have left it, or it was deleted.<//>`;

  let fab = null;
  if (tab === 'challenges') fab = html`<button class="fab" onClick=${() => setDlg('challenge')}><${Icon} name="bolt" /> Challenge</button>`;
  else if (isAdmin && (tab === 'board' || tab === 'rounds')) fab = html`<button class="fab" onClick=${() => go(`/club/${clubId}/round/new`)}><${Icon} name="add" /> Record round</button>`;
  else if (isAdmin && tab === 'tags') fab = html`<button class="fab" onClick=${() => setDlg('group')}><${Icon} name="add" /> New tag group</button>`;
  else if (isAdmin && tab === 'players') fab = html`<button class="fab" onClick=${() => setDlg('player')}><${Icon} name="add" /> Add player</button>`;

  return html`
    <${TopBar} title=${club?.name || ''} onBack=${() => go('/')}
      actions=${html`<${IconBtn} icon="settings" label="Club settings" onClick=${() => go(`/club/${clubId}/settings`)} />`} />
    <main class="page with-nav">
      ${tab === 'board' ? html`<${Leaderboard} ...${d} clubId=${clubId} />` : null}
      ${tab === 'tags' ? html`<${TagsTab} ...${d} clubId=${clubId} isAdmin=${isAdmin} />` : null}
      ${tab === 'challenges' ? html`<${ChallengesTab} clubId=${clubId} uid=${uid} isAdmin=${isAdmin} challenges=${challenges} players=${players} groups=${groups} />` : null}
      ${tab === 'rounds' ? html`<${RoundsTab} rounds=${rounds} clubId=${clubId} isAdmin=${isAdmin} />` : null}
      ${tab === 'players' ? html`<${PlayersTab} players=${players} groups=${groups} uid=${uid} clubId=${clubId} />` : null}
    </main>
    ${fab}
    <nav class="nav">${TABS.map(([id, label, icon]) => html`
      <button class=${tab === id ? 'on' : ''} onClick=${() => setTab(id)}>
        <${Icon} name=${icon} />${label}
        ${id === 'challenges' && waiting > 0 ? html`<span class="badge">${waiting}</span>` : null}
      </button>`)}</nav>
    ${dlg === 'challenge' ? html`<${ChallengeComposer} clubId=${clubId} uid=${uid} players=${players} groups=${groups}
      challenges=${challenges} onClose=${() => setDlg(null)} />` : null}
    ${dlg === 'group' ? html`<${GroupDialog} title="New bag tag group" confirm="Create" onClose=${() => setDlg(null)}
      onSubmit=${(n, desc, dig) => act(async () => go(`/club/${clubId}/group/${await Repo.createTagGroup(clubId, n, desc, dig)}`))} />` : null}
    ${dlg === 'player' ? html`<${FieldsDialog} title="Add player" label1="Name" label2="PDGA # (optional)" confirm="Add" onClose=${() => setDlg(null)}
      onSubmit=${(n, p) => act(() => Repo.addPlayer(clubId, n, p), `Added ${n}`)} />` : null}`;
}

export function GroupDialog({ title, confirm, initial = {}, onSubmit, onClose }) {
  const [name, setName] = useState(initial.name || '');
  const [desc, setDesc] = useState(initial.description || '');
  const [dig, setDig] = useState(!!initial.digitalOnly);
  return html`<${Dialog} title=${title} onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class="btn text" disabled=${!name.trim()} onClick=${() => { onClose(); onSubmit(name, desc, dig); }}>${confirm}</button>`}>
    <p class="muted small">Each group has its own set of tags, e.g. "Club tags", "Tuesday doubles", "2027 season".</p>
    <label class="field"><span>Group name</span><input value=${name} onInput=${(e) => setName(e.target.value)} autofocus /></label>
    <label class="field"><span>Description (optional)</span><input value=${desc} onInput=${(e) => setDesc(e.target.value)} /></label>
    <label class="switch"><input type="checkbox" checked=${dig} onChange=${(e) => setDig(e.target.checked)} />
      <div><div>Digital only</div><div class="muted small">No physical tags. The tags in the app are the real ones.</div></div></label>
  <//>`;
}

// ---------- Leaderboard ----------
function Leaderboard({ rounds, players, groups, clubId }) {
  const [year, setYear] = useState(null);
  const [groupId, setGroupId] = useState(null);
  const [sort, setSort] = useState('AVG');
  const years = useMemo(() => [...new Set(rounds.map((r) => yearOf(r.playedAt)))].sort((a, b) => b - a), [rounds]);
  const names = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p.name])), [players]);
  const filtered = rounds.filter((r) => (year == null || yearOf(r.playedAt) === year) && (groupId == null || r.tagGroupId === groupId));
  const board = leaderboard(filtered, (id) => names[id], sort);
  return html`
    <div class="chips">
      <button class=${'chip' + (year == null ? ' on' : '')} onClick=${() => setYear(null)}>All time</button>
      ${years.map((y) => html`<button class=${'chip' + (year === y ? ' on' : '')} onClick=${() => setYear(y)}>${y}</button>`)}
    </div>
    ${groups.length ? html`<div class="chips">
      <button class=${'chip' + (groupId == null ? ' on' : '')} onClick=${() => setGroupId(null)}>All rounds</button>
      ${groups.map((g) => html`<button class=${'chip' + (groupId === g.id ? ' on' : '')} onClick=${() => setGroupId(g.id)}>${g.name}</button>`)}
    </div>` : null}
    <div class="chips">${Object.entries(LeaderboardSort).map(([k, label]) =>
      html`<button class=${'chip' + (sort === k ? ' on' : '')} onClick=${() => setSort(k)}>Sort: ${label}</button>`)}</div>
    ${board.length === 0 ? html`<${Empty}>No rounds yet. Recorded rounds show up here.<//>` :
      board.map((p, i) => html`<div class="item tap" key=${p.playerId} onClick=${() => go(`/club/${clubId}/player/${p.playerId}`)}>
        <div class="rank">${i + 1}</div>
        <div class="main"><div class="title">${p.name}</div>
          <div class="sub">${p.rounds} rounds · ${p.wins} wins · best ${p.bestScore} · avg ${p.avgScore.toFixed(1)}</div></div>
        <div class="big">${formatToPar(p.avgToPar)}</div>
      </div>`)}`;
}

// ---------- Tags ----------
function TagsTab({ groups, players, isAdmin, clubId }) {
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]));
  if (!groups.length) return html`<${Empty}>${isAdmin ? 'No bag tag groups yet. Tap “New tag group” to start one.' : 'This club has no bag tag groups yet.'}<//>`;
  return groups.map((g) => {
    const top = Object.entries(g.tags).sort((a, b) => a[1] - b[1]).slice(0, 3);
    return html`<div class="card tap" key=${g.id} onClick=${() => go(`/club/${clubId}/group/${g.id}`)}>
      <div class="big">${g.name}</div>
      ${g.description ? html`<div class="muted small">${g.description}</div>` : null}
      <div class="small" style=${`margin:6px 0;color:${g.digitalOnly ? 'var(--cyan)' : 'var(--muted)'}`}>
        ${Object.keys(g.tags).length} tags in play${g.digitalOnly ? '  ·  DIGITAL ONLY' : ''}</div>
      ${top.map(([pid, t]) => html`<div class="row" style="margin-top:6px"><${TagBadge} tag=${t} /><span>${names[pid] || 'Unknown player'}</span></div>`)}
    </div>`;
  });
}

// ---------- Rounds ----------
function RoundsTab({ rounds, clubId, isAdmin }) {
  if (!rounds.length) return html`<${Empty}>${isAdmin ? 'No rounds yet. Tap “Record round” after your next card finishes.' : 'No rounds recorded yet.'}<//>`;
  return rounds.map((r) => {
    const w = [...(r.scores || [])].sort((a, b) => a.score - b.score)[0];
    const parts = [`${r.scores.length} players`];
    if (w) parts.push(`won by ${w.playerName} (${w.score})`);
    if (r.tagGroupName) parts.push(`tags: ${r.tagGroupName}`);
    return html`<div class="item tap" key=${r.id} onClick=${() => go(`/club/${clubId}/round/${r.id}`)}>
      <div class="main"><div class="over">${formatDate(r.playedAt)}</div>
        <div class="title">${[r.courseName, r.layout].filter(Boolean).join(' · ') || 'Round'}</div>
        <div class="sub">${parts.join(' · ')}</div></div></div>`;
  });
}

// ---------- Players ----------
function PlayersTab({ players, groups, uid, clubId }) {
  if (!players.length) return html`<${Empty}>No players yet.<//>`;
  const mine = players.find((p) => p.linkedUid === uid);
  return html`
    ${!mine ? html`<p class="small" style="color:var(--cyan)">Tap your name, then “This is me”, to link your tags, challenges and stats to your account.</p>` : null}
    ${players.map((p) => {
      const tags = groups.filter((g) => p.id in g.tags).map((g) => `#${g.tags[p.id]} ${g.name}`);
      const best = groups.filter((g) => p.id in g.tags).map((g) => g.tags[p.id]).sort((a, b) => a - b)[0];
      const sub = [p.pdgaNumber ? `PDGA #${p.pdgaNumber}` : null, tags.length ? tags.join(', ') : 'No tags'].filter(Boolean).join(' · ');
      return html`<div class="item tap" key=${p.id} onClick=${() => go(`/club/${clubId}/player/${p.id}`)}>
        ${best != null ? html`<${TagBadge} tag=${best} />` : html`<span class="tagbadge" style="background:var(--steel);color:var(--muted)">–</span>`}
        <div class="main"><div class="title">${p.name}${p.linkedUid === uid ? ' (you)' : ''}</div><div class="sub">${sub}</div></div></div>`;
    })}`;
}

// ---------- Club settings ----------
export function ClubSettingsScreen({ clubId, uid }) {
  const club = useLive((cb) => Repo.watchClub(clubId, cb), [clubId], undefined);
  const memberKey = (club?.memberIds || []).slice().sort().join(',');
  const members = useLive((cb) => Repo.watchUsers(club?.memberIds || [], cb), [memberKey], []);
  const [dlg, setDlg] = useState(null);
  const [member, setMember] = useState(null);
  if (club === undefined) return html`<${TopBar} title="Club settings" onBack=${() => back()} /><${Empty}>Loading…<//>`;
  if (club === null) return html`<${TopBar} title="Club settings" onBack=${() => go('/')} /><${Empty}>This club isn't available.<//>`;
  const isAdmin = club.adminIds.includes(uid);
  const isOwner = club.ownerId === uid;
  const nameOf = (id) => members.find((m) => m.uid === id)?.displayName || 'Member';
  return html`
    <${TopBar} title="Club settings" onBack=${() => back(`/club/${clubId}`)} />
    <main class="page">
      <div class="row"><div class="spacer"><div class="big" style="font-size:22px">${club.name}</div>
        <div class="muted">${club.memberIds.length} members</div></div>
        ${isAdmin ? html`<${IconBtn} icon="edit" label="Rename club" onClick=${() => setDlg('rename')} />` : null}</div>
      <div class="card" style="margin-top:16px">
        <div class="label">Join code</div>
        <div class="row"><div class="code spacer">${club.joinCode}</div>
          <${IconBtn} icon="share" label="Share code" onClick=${() => share(`Join ${club.name} on Nice Guys Bag Tag Tracker. Open the app (Android) or app.nicediscs.com (iPhone), tap Join a club, and enter code ${club.joinCode}`)} />
          ${isAdmin ? html`<${IconBtn} icon="history" label="New code" onClick=${() => act(() => Repo.regenerateJoinCode(club), 'New code made; the old one no longer works')} />` : null}</div>
        <div class="muted small">Anyone with this code can join and see standings. Only admins can record rounds and change tags.</div>
      </div>
      <div class="section">Members</div>
      ${club.memberIds.map((m) => {
        const roles = [m === club.ownerId ? 'Owner' : club.adminIds.includes(m) ? 'Admin' : null, m === uid ? 'You' : null].filter(Boolean);
        const can = isAdmin && m !== club.ownerId && m !== uid;
        return html`<div class=${'item' + (can ? ' tap' : '')} key=${m} onClick=${can ? () => setMember(m) : null}>
          <div class="main"><div class="title">${nameOf(m)}</div>${roles.length ? html`<div class="sub">${roles.join(' · ')}</div>` : null}</div></div>`;
      })}
      <div style="margin-top:24px">
        ${isOwner ? html`<button class="btn outline block danger" onClick=${() => setDlg('delete')}>Delete club</button>` :
          html`<button class="btn outline block danger" onClick=${() => setDlg('leave')}>Leave club</button>`}
      </div>
    </main>
    ${dlg === 'rename' ? html`<${FieldsDialog} title="Rename club" label1="Club name" initial1=${club.name} confirm="Save" onClose=${() => setDlg(null)}
      onSubmit=${(n) => act(() => Repo.renameClub(clubId, n))} />` : null}
    ${member ? html`<${Dialog} title=${nameOf(member)} onClose=${() => setMember(null)} actions=${html`<button class="btn text" onClick=${() => setMember(null)}>Close</button>`}>
      <button class="btn text" onClick=${() => { const m = member; setMember(null); act(() => Repo.setAdmin(clubId, m, !club.adminIds.includes(m))); }}>
        ${club.adminIds.includes(member) ? 'Remove admin role' : 'Make admin'}</button><br />
      ${isOwner ? html`<button class="btn text" onClick=${() => { setDlg('transfer:' + member); setMember(null); }}>Make owner</button><br />` : null}
      <button class="btn text danger" onClick=${() => { const m = member; setMember(null); act(() => Repo.removeMember(clubId, m), 'Removed from club'); }}>Remove from club</button>
    <//>` : null}
    ${dlg?.startsWith('transfer:') ? html`<${Confirm} title=${`Make ${nameOf(dlg.slice(9))} the owner?`} confirm="Make owner" onClose=${() => setDlg(null)}
      message=${`They'll own ${club.name} and can delete it. You stay an admin.`}
      onConfirm=${() => act(() => Repo.transferOwnership(clubId, dlg.slice(9)), 'Ownership transferred')} />` : null}
    ${dlg === 'leave' ? html`<${Confirm} title=${`Leave ${club.name}?`} confirm="Leave" danger onClose=${() => setDlg(null)}
      message="You can rejoin later with the club's join code." onConfirm=${() => act(() => Repo.leaveClub(clubId), null, () => go('/'))} />` : null}
    ${dlg === 'delete' ? html`<${Confirm} title=${`Delete ${club.name}?`} confirm="Delete" danger onClose=${() => setDlg(null)}
      message="Everyone loses access to its players, tags and rounds. This can't be undone."
      onConfirm=${() => act(() => Repo.deleteClub(club), null, () => go('/'))} />` : null}`;
}
