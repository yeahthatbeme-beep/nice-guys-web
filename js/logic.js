// Tag rules and stats. Ported line-for-line from the Android app (TagLogic.kt,
// Stats.kt, ProfileStats.kt) so both platforms always agree.

export const ChallengeStatus = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REPORTED: 'reported',
  COMPLETED: 'completed',
  DECLINED: 'declined',
  CANCELLED: 'cancelled',
};
export const OPEN_STATUSES = new Set(['pending', 'accepted', 'reported']);

const maxTag = (tags) => Object.values(tags).reduce((m, v) => Math.max(m, v), 0);

export const TagLogic = {
  /**
   * Standard redistribution: everyone who played puts their tag in the pile, best
   * (lowest) score takes the lowest tag. Ties go to whoever came in with the lower tag.
   * includeUntagged: players with no tag get the next numbers first (buy-in).
   */
  redistribute(current, scores, includeUntagged) {
    const incoming = { ...current };
    let next = maxTag(current) + 1;
    const seen = new Set();
    const participants = [];
    for (const s of scores) {
      if (seen.has(s.playerId)) continue;
      seen.add(s.playerId);
      if (s.playerId in incoming) participants.push(s);
      else if (includeUntagged) { incoming[s.playerId] = next++; participants.push(s); }
    }
    const pile = participants.map((p) => incoming[p.playerId]).sort((a, b) => a - b);
    const ranked = [...participants].sort(
      (a, b) => a.score - b.score || incoming[a.playerId] - incoming[b.playerId],
    );
    const result = { ...incoming };
    ranked.forEach((s, i) => { result[s.playerId] = pile[i]; });
    const changes = ranked.map((s) => ({
      playerId: s.playerId,
      playerName: s.playerName,
      before: current[s.playerId] ?? null,
      after: result[s.playerId] ?? null,
    }));
    return { newTags: result, changes };
  },

  revert(current, changes) {
    const m = { ...current };
    for (const c of changes) {
      if (c.before == null) delete m[c.playerId];
      else m[c.playerId] = c.before;
    }
    return m;
  },

  /** Set a tag by hand; whoever held that number gets the old one (or loses it). null removes. */
  assign(current, playerId, tag) {
    const m = { ...current };
    const old = m[playerId];
    if (tag == null) { delete m[playerId]; return m; }
    const holder = Object.keys(m).find((k) => m[k] === tag && k !== playerId);
    m[playerId] = tag;
    if (holder) {
      if (old != null) m[holder] = old; else delete m[holder];
    }
    return m;
  },

  resolveChallenge(current, challenger, opponent) {
    if (!(challenger.playerId in current)) throw new Error(`${challenger.playerName} no longer holds a tag in this group`);
    if (!(opponent.playerId in current)) throw new Error(`${opponent.playerName} no longer holds a tag in this group`);
    return TagLogic.redistribute(current, [challenger, opponent], false);
  },

  nextFreeTag: (current) => maxTag(current) + 1,
};

export const yearOf = (millis) => new Date(millis).getFullYear();

export const LeaderboardSort = { AVG: 'Avg to par', WINS: 'Wins', ROUNDS: 'Rounds' };

export function leaderboard(rounds, nameFor, sort) {
  const acc = new Map();
  for (const r of rounds) {
    if (!r.scores?.length) continue;
    const low = Math.min(...r.scores.map((s) => s.score));
    for (const s of r.scores) {
      if (!acc.has(s.playerId)) acc.set(s.playerId, { n: 0, wins: 0, best: Infinity, sum: 0, relSum: 0, relN: 0, name: s.playerName });
      const a = acc.get(s.playerId);
      a.n++; a.sum += s.score;
      if (s.score < a.best) a.best = s.score;
      if (r.scores.length >= 2 && s.score === low) a.wins++;
      if (r.par > 0) { a.relSum += s.score - r.par; a.relN++; }
    }
  }
  const list = [...acc].map(([id, a]) => ({
    playerId: id,
    name: nameFor(id) ?? a.name,
    rounds: a.n,
    wins: a.wins,
    bestScore: a.best,
    avgToPar: a.relN > 0 ? a.relSum / a.relN : null,
    avgScore: a.sum / a.n,
  }));
  const par = (p) => (p.avgToPar ?? Number.MAX_VALUE);
  if (sort === 'WINS') list.sort((a, b) => b.wins - a.wins || par(a) - par(b));
  else if (sort === 'ROUNDS') list.sort((a, b) => b.rounds - a.rounds || par(a) - par(b));
  else list.sort((a, b) => par(a) - par(b) || a.avgScore - b.avgScore);
  return list;
}

export function formatToPar(v) {
  if (v == null) return '–';
  if (Number.isInteger(v)) return v === 0 ? 'E' : v > 0 ? `+${v}` : `${v}`;
  if (Math.abs(v) < 0.05) return 'E';
  return v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1);
}

export function profileFor(playerId, rounds, challenges, groups) {
  let n = 0, wins = 0, best = null, relSum = 0, relN = 0;
  const held = new Set(); // "groupId|tag"
  const history = [];
  for (const r of rounds) {
    const mine = r.scores?.find((s) => s.playerId === playerId);
    if (!mine) continue;
    n++;
    if (best == null || mine.score < best) best = mine.score;
    if (r.scores.length >= 2 && mine.score === Math.min(...r.scores.map((s) => s.score))) wins++;
    if (r.par > 0) { relSum += mine.score - r.par; relN++; }
    const c = r.tagChanges?.find((x) => x.playerId === playerId);
    if (c) {
      if (c.before != null) held.add(`${r.tagGroupId}|${c.before}`);
      if (c.after != null) held.add(`${r.tagGroupId}|${c.after}`);
      if (c.before !== c.after) {
        history.push({ time: r.playedAt, groupName: r.tagGroupName, before: c.before ?? null, after: c.after ?? null,
          source: 'Round' + (r.courseName ? ` at ${r.courseName}` : '') });
      }
    }
  }
  let won = 0, lost = 0, issued = 0, received = 0, open = 0, defences = 0;
  for (const c of challenges) {
    const isC = c.challengerPlayerId === playerId;
    const isO = c.opponentPlayerId === playerId;
    if (!isC && !isO) continue;
    if (isC) issued++; else received++;
    if (OPEN_STATUSES.has(c.status)) open++;
    if (c.status !== 'completed') continue;
    const iWon = c.winnerPlayerId === playerId;
    if (iWon) won++; else lost++;
    if (iWon && isO) defences++;
    const before = isC ? c.challengerTagBefore : c.opponentTagBefore;
    const after = isC ? c.challengerTagAfter : c.opponentTagAfter;
    if (before != null) held.add(`${c.groupId}|${before}`);
    if (after != null) held.add(`${c.groupId}|${after}`);
    if (before !== after) {
      history.push({ time: c.completedAt, groupName: c.groupName, before: before ?? null, after: after ?? null,
        source: `Challenge vs ${isC ? c.opponentName : c.challengerName}` });
    }
  }
  const currentTags = groups.filter((g) => playerId in (g.tags || {}))
    .map((g) => ({ group: g, tag: g.tags[playerId] })).sort((a, b) => a.tag - b.tag);
  currentTags.forEach(({ group, tag }) => held.add(`${group.id}|${tag}`));
  const heldArr = [...held].map((k) => { const i = k.lastIndexOf('|'); return { g: k.slice(0, i), t: Number(k.slice(i + 1)) }; });
  return {
    rounds: n, roundWins: wins, bestScore: best, avgToPar: relN > 0 ? relSum / relN : null,
    challengesWon: won, challengesLost: lost, challengesIssued: issued, challengesReceived: received,
    challengesOpen: open, defences, currentTags,
    bestTagEver: heldArr.length ? Math.min(...heldArr.map((x) => x.t)) : null,
    groupsEverTagged: new Set(heldArr.map((x) => x.g)).size,
    distinctTagsHeld: heldArr.length,
    history: history.sort((a, b) => b.time - a.time),
  };
}

export function addProfiles(a, b) {
  const rounds = a.rounds + b.rounds;
  let avg = a.avgToPar ?? b.avgToPar;
  if (a.avgToPar != null && b.avgToPar != null) avg = (a.avgToPar * a.rounds + b.avgToPar * b.rounds) / Math.max(rounds, 1);
  const minOf = (x, y) => (x == null ? y : y == null ? x : Math.min(x, y));
  return {
    rounds, roundWins: a.roundWins + b.roundWins, bestScore: minOf(a.bestScore, b.bestScore), avgToPar: avg,
    challengesWon: a.challengesWon + b.challengesWon, challengesLost: a.challengesLost + b.challengesLost,
    challengesIssued: a.challengesIssued + b.challengesIssued, challengesReceived: a.challengesReceived + b.challengesReceived,
    challengesOpen: a.challengesOpen + b.challengesOpen, defences: a.defences + b.defences,
    currentTags: [...a.currentTags, ...b.currentTags], bestTagEver: minOf(a.bestTagEver, b.bestTagEver),
    groupsEverTagged: a.groupsEverTagged + b.groupsEverTagged, distinctTagsHeld: a.distinctTagsHeld + b.distinctTagsHeld,
    history: [...a.history, ...b.history].sort((x, y) => y.time - x.time),
  };
}

export const emptyProfile = () => ({
  rounds: 0, roundWins: 0, bestScore: null, avgToPar: null, challengesWon: 0, challengesLost: 0,
  challengesIssued: 0, challengesReceived: 0, challengesOpen: 0, defences: 0, currentTags: [],
  bestTagEver: null, groupsEverTagged: 0, distinctTagsHeld: 0, history: [],
});

export const winPct = (p) => {
  const n = p.challengesWon + p.challengesLost;
  return n === 0 ? null : Math.round((p.challengesWon * 100) / n);
};

/** Challenges waiting on this user (or on an admin, for players with no account). */
export function needsActionFrom(ch, uid, isAdmin) {
  const party = uid === ch.challengerUid || (ch.opponentUid && uid === ch.opponentUid);
  if (ch.status === 'pending') return uid === ch.opponentUid || (isAdmin && !ch.opponentUid);
  if (ch.status === 'reported') return uid !== ch.reportedByUid && (party || (isAdmin && !ch.opponentUid));
  return false;
}
