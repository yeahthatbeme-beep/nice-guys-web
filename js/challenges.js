import { html, useState, act, go, Dialog, Confirm, TagBadge, Empty, formatDate } from './ui.js';
import * as Repo from './repo.js';
import { OPEN_STATUSES, needsActionFrom } from './logic.js';

const statusLabel = (ch) => ({
  pending: `Waiting for ${ch.opponentName} to accept`,
  accepted: 'On! Enter scores after you play',
  reported: 'Scores entered, waiting for confirmation',
  completed: 'Final', declined: 'Declined', cancelled: 'Cancelled',
}[ch.status] || ch.status);

export function ChallengesTab({ clubId, uid, isAdmin, challenges, players, groups }) {
  const mine = challenges.filter((c) => needsActionFrom(c, uid, isAdmin));
  const open = challenges.filter((c) => OPEN_STATUSES.has(c.status) && !mine.includes(c));
  const done = challenges.filter((c) => !OPEN_STATUSES.has(c.status)).slice(0, 40);
  const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
  const me = players.find((p) => p.linkedUid === uid);
  if (!challenges.length) {
    return html`<${Empty}>${me ? "No challenges yet.\n\nTap “Challenge” to go after someone's tag."
      : 'No challenges yet.\n\nLink your player (“This is me” on the Players tab), then challenge anyone in a tag group.'}<//>`;
  }
  const card = (c, hl) => html`<${ChallengeCard} key=${c.id} clubId=${clubId} ch=${c} group=${byId[c.groupId]} uid=${uid} isAdmin=${isAdmin} highlight=${hl} />`;
  return html`
    ${mine.length ? html`<div class="section">Needs your response</div>${mine.map((c) => card(c, true))}` : null}
    ${open.length ? html`<div class="section">In progress</div>${open.map((c) => card(c, false))}` : null}
    ${done.length ? html`<div class="section">History</div>${done.map((c) => card(c, false))}` : null}`;
}

export function ChallengeCard({ clubId, ch, group, uid, isAdmin, highlight }) {
  const [reporting, setReporting] = useState(false);
  const [del, setDel] = useState(false);
  const isC = uid === ch.challengerUid;
  const isO = !!ch.opponentUid && uid === ch.opponentUid;
  const party = isC || isO;
  const done = ch.status === 'completed';
  const showScores = ch.status === 'reported' || done;
  const cTag = done ? ch.challengerTagBefore : group?.tags?.[ch.challengerPlayerId];
  const oTag = done ? ch.opponentTagBefore : group?.tags?.[ch.opponentPlayerId];
  const side = (pid, name, tag, score) => html`<div class="side" onClick=${() => go(`/club/${clubId}/player/${pid}`)}>
    <${TagBadge} tag=${tag ?? null} /><div class="nm">${name}</div>${showScores ? html`<div class="sc">${score}</div>` : null}</div>`;

  let result = null;
  if (done) {
    const cWon = ch.winnerPlayerId === ch.challengerPlayerId;
    const wName = cWon ? ch.challengerName : ch.opponentName;
    const wTag = cWon ? ch.challengerTagAfter : ch.opponentTagAfter;
    const swapped = ch.challengerTagAfter !== ch.challengerTagBefore;
    result = html`<div style="color:var(--cyan);font-weight:800">${wName} wins and ${swapped ? 'takes' : 'keeps'} #${wTag}</div>
      ${swapped && group && !group.digitalOnly ? html`<div class="muted small">Swap the physical tags next time you see each other.</div>` : null}`;
  }

  const buttons = [];
  if (ch.status === 'pending') {
    // An admin answers for a player with no account, even in their own challenge.
    if (isO || (isAdmin && (!isC || !ch.opponentUid))) {
      buttons.push(html`<button class="btn" onClick=${() => act(() => Repo.respondToChallenge(clubId, ch, true), 'Challenge accepted')}>Accept</button>`);
      buttons.push(html`<button class="btn outline" onClick=${() => act(() => Repo.respondToChallenge(clubId, ch, false))}>Decline</button>`);
    }
    if (isC) buttons.push(html`<button class="btn text" onClick=${() => act(() => Repo.cancelChallenge(clubId, ch))}>Withdraw</button>`);
  } else if (ch.status === 'accepted') {
    if (party || isAdmin) buttons.push(html`<button class="btn" onClick=${() => setReporting(true)}>Enter scores</button>`);
    if (isC) buttons.push(html`<button class="btn text" onClick=${() => act(() => Repo.cancelChallenge(clubId, ch))}>Withdraw</button>`);
  } else if (ch.status === 'reported') {
    if ((uid !== ch.reportedByUid && (party || isAdmin)) || (isAdmin && !ch.opponentUid)) {
      buttons.push(html`<button class="btn" onClick=${() => act(() => Repo.confirmChallenge(clubId, ch), 'Confirmed. Tags updated')}>Confirm scores</button>`);
      buttons.push(html`<button class="btn outline" onClick=${() => act(() => Repo.disputeChallenge(clubId, ch), 'Sent back for new scores')}>Scores are wrong</button>`);
    } else if (uid === ch.reportedByUid) {
      buttons.push(html`<span class="muted small">Waiting for the other player to confirm.</span>`);
    }
  }
  if (isAdmin && !OPEN_STATUSES.has(ch.status)) buttons.push(html`<button class="btn text danger" onClick=${() => setDel(true)}>Delete</button>`);

  return html`<div class=${'card' + (highlight ? ' hl' : '')}>
    <div class="label">${ch.groupName}${group?.digitalOnly ? '  ·  DIGITAL' : ''}</div>
    <div class="vs">${side(ch.challengerPlayerId, ch.challengerName, cTag, ch.challengerScore)}<div class="x">VS</div>${side(ch.opponentPlayerId, ch.opponentName, oTag, ch.opponentScore)}</div>
    ${ch.courseName ? html`<div>At ${ch.courseName}</div>` : null}
    ${ch.message ? html`<div>“${ch.message}”</div>` : null}
    ${result || html`<div>${statusLabel(ch)}</div>`}
    ${ch.status === 'pending' && !ch.opponentUid ? html`<div class="muted small">${ch.opponentName} hasn't linked an account, so an admin accepts for them.</div>` : null}
    <div class="muted small" style="margin:4px 0 8px">${formatDate(done ? ch.completedAt : ch.createdAt)}</div>
    ${buttons.length ? html`<div class="row">${buttons}</div>` : null}
    ${reporting ? html`<${ReportDialog} ch=${ch} onClose=${() => setReporting(false)}
      onSubmit=${(c, o) => act(() => Repo.reportChallenge(clubId, ch, c, o), 'Scores sent for confirmation')} />` : null}
    ${del ? html`<${Confirm} title="Delete this challenge?" message="This only removes it from the list and stats. Tags aren't changed." confirm="Delete" danger
      onClose=${() => setDel(false)} onConfirm=${() => act(() => Repo.deleteChallenge(clubId, ch))} />` : null}
  </div>`;
}

function ReportDialog({ ch, onSubmit, onClose }) {
  const [c, setC] = useState('');
  const [o, setO] = useState('');
  const ok = /^\d+$/.test(c) && /^\d+$/.test(o);
  const digits = (v) => v.replace(/\D/g, '').slice(0, 3);
  return html`<${Dialog} title="Enter scores" onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class="btn text" disabled=${!ok} onClick=${() => { onClose(); onSubmit(Number(c), Number(o)); }}>Submit</button>`}>
    <p class="muted small">Total strokes for the round. The other player confirms before tags move.</p>
    <label class="field"><span>${ch.challengerName}</span><input inputmode="numeric" value=${c} onInput=${(e) => setC(digits(e.target.value))} /></label>
    <label class="field"><span>${ch.opponentName}</span><input inputmode="numeric" value=${o} onInput=${(e) => setO(digits(e.target.value))} /></label>
  <//>`;
}

/** Pick a group and an opponent and send the challenge. */
export function ChallengeComposer({ clubId, uid, players, groups, challenges, onClose, presetGroupId, presetOpponentId }) {
  const me = players.find((p) => p.linkedUid === uid);
  const myGroups = me ? groups.filter((g) => me.id in g.tags) : [];
  const [groupId, setGroupId] = useState(presetGroupId || myGroups[0]?.id || null);
  const [oppId, setOppId] = useState(presetOpponentId || null);
  const [course, setCourse] = useState('');
  const [msg, setMsg] = useState('');

  if (!me || !myGroups.length) {
    return html`<${Dialog} title="Can't challenge yet" onClose=${onClose} actions=${html`<button class="btn text" onClick=${onClose}>OK</button>`}>
      <p>${!me ? 'Link your player first: Players tab → tap your name → “This is me”.'
        : 'You need a tag in a group before you can challenge for one. Ask an admin to add you, or play a tag round.'}</p><//>`;
  }
  const group = myGroups.find((g) => g.id === groupId);
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const opponents = group ? Object.entries(group.tags).filter(([pid]) => pid !== me.id && byId[pid]).sort((a, b) => a[1] - b[1]) : [];
  const already = challenges.some((c) => OPEN_STATUSES.has(c.status) && c.groupId === groupId &&
    [c.challengerPlayerId, c.opponentPlayerId].sort().join() === [me.id, oppId].sort().join());
  const send = () => {
    const opp = byId[oppId];
    if (!group || !opp) return;
    onClose();
    act(() => Repo.createChallenge(clubId, group, me, opp, course, msg), `Challenge sent to ${opp.name}`);
  };
  return html`<${Dialog} title="New challenge" onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class="btn text" disabled=${!group || !oppId || already} onClick=${send}>Send challenge</button>`}>
    <div class="label">Tag group</div>
    <div class="chips">${myGroups.map((g) => html`<button class=${'chip' + (g.id === groupId ? ' on' : '')}
      onClick=${() => { setGroupId(g.id); setOppId(null); }}>${g.name} (#${g.tags[me.id]})</button>`)}</div>
    <div class="label" style="margin-top:8px">Opponent</div>
    ${opponents.length === 0 ? html`<p class="muted">Nobody else holds a tag in this group yet.</p>` : null}
    <div style="max-height:240px;overflow:auto">${opponents.map(([pid, t]) => html`
      <div class="item tap" key=${pid} onClick=${() => setOppId(pid)}><${TagBadge} tag=${t} />
        <div class="main"><div class=${pid === oppId ? 'title' : ''}>${byId[pid].name}</div></div>
        ${pid === oppId ? html`<b style="color:var(--cyan)">✓</b>` : null}</div>`)}</div>
    <label class="field" style="margin-top:12px"><span>Course (optional)</span><input value=${course} onInput=${(e) => setCourse(e.target.value)} /></label>
    <label class="field"><span>Trash talk (optional)</span><input value=${msg} onInput=${(e) => setMsg(e.target.value)} /></label>
    ${already ? html`<p class="error small">You already have an open challenge with this player in this group.</p>` : null}
  <//>`;
}
