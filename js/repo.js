// All Firebase access. Writes use exactly the same document shapes as the Android
// app (Repo.kt) so the shared security rules accept them and both apps read each
// other's data.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  updateProfile, sendPasswordResetEmail, signOut as fbSignOut, GoogleAuthProvider,
  signInWithPopup, deleteUser, reauthenticateWithCredential, reauthenticateWithPopup, EmailAuthProvider,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, query, where, orderBy, documentId, getDoc, getDocs,
  setDoc, updateDoc, deleteDoc, runTransaction, writeBatch, arrayUnion, arrayRemove,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig } from './config.js';
import { TagLogic } from './logic.js';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
let db;
try {
  // Offline cache so standings load on the course with bad signal.
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch {
  db = initializeFirestore(app, {});
}

const now = () => Date.now();
const withId = (d) => ({ id: d.id, ...d.data() });
const clubsCol = () => collection(db, 'clubs');
const clubRef = (id) => doc(db, 'clubs', id);
const playersCol = (c) => collection(db, 'clubs', c, 'players');
const groupsCol = (c) => collection(db, 'clubs', c, 'tagGroups');
const roundsCol = (c) => collection(db, 'clubs', c, 'rounds');
const challengesCol = (c) => collection(db, 'clubs', c, 'challenges');
const newId = (col) => doc(col).id;

// ---------- Auth ----------

export const uid = () => auth.currentUser?.uid ?? null;
export const watchAuth = (cb) => onAuthStateChanged(auth, cb);

export function displayName() {
  const u = auth.currentUser;
  return (u?.displayName && u.displayName.trim()) || u?.email?.split('@')[0] || 'Me';
}

export async function signIn(email, password) {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUp(name, email, password) {
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(user, { displayName: name.trim() });
  await setDoc(doc(db, 'users', user.uid), { displayName: name.trim() });
}

export async function signInWithGoogle() {
  const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
  const ref = doc(db, 'users', user.uid);
  let exists = false;
  try { exists = (await getDoc(ref)).exists(); } catch { /* offline */ }
  if (!exists) {
    await setDoc(ref, { displayName: user.displayName?.trim() || user.email?.split('@')[0] || 'Player' });
  }
}

export const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim());
export const signOut = () => fbSignOut(auth);

export async function updateDisplayName(name) {
  const u = auth.currentUser;
  if (!u) return;
  await updateProfile(u, { displayName: name.trim() });
  await setDoc(doc(db, 'users', u.uid), { displayName: name.trim() });
}

// ---------- Live subscriptions (each returns an unsubscribe function) ----------

const live = (q, map, cb, fallback) => onSnapshot(q, (s) => cb(map(s)), (e) => { console.warn(e); cb(fallback); });

export const watchMyClubs = (me, cb) => live(query(clubsCol(), where('memberIds', 'array-contains', me)),
  (s) => s.docs.map(withId).sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())), cb, []);
export const watchClub = (id, cb) => live(clubRef(id), (d) => (d.exists() ? withId(d) : null), cb, null);
export const watchPlayers = (c, cb) => live(playersCol(c),
  (s) => s.docs.map(withId).sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())), cb, []);
export const watchGroups = (c, cb) => live(groupsCol(c),
  (s) => s.docs.map(withId).map(normGroup).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)), cb, []);
export const watchGroup = (c, g, cb) => live(doc(groupsCol(c), g), (d) => (d.exists() ? normGroup(withId(d)) : null), cb, null);
export const watchRounds = (c, cb) => live(query(roundsCol(c), orderBy('playedAt', 'desc')), (s) => s.docs.map(withId), cb, []);
export const watchRound = (c, r, cb) => live(doc(roundsCol(c), r), (d) => (d.exists() ? withId(d) : null), cb, null);
export const watchChallenges = (c, cb) => live(query(challengesCol(c), orderBy('createdAt', 'desc')), (s) => s.docs.map(withId), cb, []);

function normGroup(g) { return { tags: {}, digitalOnly: false, lastRoundId: '', lastChallengeId: '', ...g }; }

export function watchUsers(ids, cb) {
  const uniq = [...new Set(ids)];
  if (!uniq.length) { cb([]); return () => {}; }
  const chunks = [];
  for (let i = 0; i < uniq.length; i += 30) chunks.push(uniq.slice(i, i + 30));
  const results = chunks.map(() => []);
  const unsubs = chunks.map((chunk, i) => live(query(collection(db, 'users'), where(documentId(), 'in', chunk)),
    (s) => s.docs.map((d) => ({ uid: d.id, ...d.data() })), (list) => { results[i] = list; cb(results.flat()); }, []));
  return () => unsubs.forEach((u) => u());
}

// ---------- Clubs ----------

function newCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export async function createClub(name) {
  const me = uid();
  const id = newId(clubsCol());
  const code = newCode();
  await setDoc(clubRef(id), {
    name: name.trim(), ownerId: me, adminIds: [me], memberIds: [me],
    joinCode: code, joinedWith: '', createdAt: now(),
  });
  await setDoc(doc(db, 'joinCodes', code), { clubId: id });
  await setDoc(doc(playersCol(id)), { name: displayName(), pdgaNumber: '', linkedUid: me, createdAt: now() });
  return id;
}

export async function joinClub(code) {
  const me = uid();
  const clean = code.trim().toUpperCase();
  if (!clean) throw new Error('Enter a join code');
  const snap = await getDoc(doc(db, 'joinCodes', clean));
  const clubId = snap.exists() ? snap.data().clubId : null;
  if (!clubId) throw new Error(`No club found for code ${clean}`);
  await updateDoc(clubRef(clubId), { memberIds: arrayUnion(me), joinedWith: clean });
  return clubId;
}

export async function leaveClub(clubId) {
  const me = uid();
  await updateDoc(clubRef(clubId), { memberIds: arrayRemove(me), adminIds: arrayRemove(me) });
}

export const renameClub = (clubId, name) => updateDoc(clubRef(clubId), { name: name.trim() });

export async function regenerateJoinCode(club) {
  const code = newCode();
  await setDoc(doc(db, 'joinCodes', code), { clubId: club.id });
  await updateDoc(clubRef(club.id), { joinCode: code });
  if (club.joinCode) { try { await deleteDoc(doc(db, 'joinCodes', club.joinCode)); } catch { /* already gone */ } }
}

export const setAdmin = (clubId, userId, admin) =>
  updateDoc(clubRef(clubId), { adminIds: admin ? arrayUnion(userId) : arrayRemove(userId) });

export const removeMember = (clubId, userId) =>
  updateDoc(clubRef(clubId), { memberIds: arrayRemove(userId), adminIds: arrayRemove(userId) });

export const transferOwnership = (clubId, newOwnerUid) =>
  updateDoc(clubRef(clubId), { ownerId: newOwnerUid, adminIds: arrayUnion(newOwnerUid) });

export async function deleteClub(club) {
  if (club.joinCode) { try { await deleteDoc(doc(db, 'joinCodes', club.joinCode)); } catch { /* ignore */ } }
  await deleteDoc(clubRef(club.id));
}

// ---------- Players ----------

export async function addPlayer(clubId, name, pdga = '', udiscUsername = '') {
  const ref = doc(playersCol(clubId));
  await setDoc(ref, { name: name.trim(), pdgaNumber: pdga.trim(), linkedUid: '', udiscUsername: udiscUsername.trim(), createdAt: now() });
  return ref.id;
}

/** Remember a player's UDisc username so future imports match them automatically. */
export const setUdiscUsername = (clubId, playerId, username) =>
  updateDoc(doc(playersCol(clubId), playerId), { udiscUsername: username.trim() });

export const updatePlayer = (clubId, playerId, name, pdga) =>
  updateDoc(doc(playersCol(clubId), playerId), { name: name.trim(), pdgaNumber: pdga.trim() });

export const setPlayerLink = (clubId, playerId, linkedUid) =>
  updateDoc(doc(playersCol(clubId), playerId), { linkedUid });

export async function deletePlayer(clubId, playerId, groupsHoldingTag) {
  const batch = writeBatch(db);
  for (const g of groupsHoldingTag) batch.update(doc(groupsCol(clubId), g.id), { tags: TagLogic.assign(g.tags, playerId, null) });
  batch.delete(doc(playersCol(clubId), playerId));
  await batch.commit();
}

// ---------- Tag groups ----------

export async function createTagGroup(clubId, name, description, digitalOnly) {
  const ref = doc(groupsCol(clubId));
  await setDoc(ref, {
    name: name.trim(), description: description.trim(), tags: {}, digitalOnly: !!digitalOnly,
    lastRoundId: '', lastChallengeId: '', createdAt: now(),
  });
  return ref.id;
}

export const updateTagGroup = (clubId, groupId, name, description, digitalOnly) =>
  updateDoc(doc(groupsCol(clubId), groupId), { name: name.trim(), description: description.trim(), digitalOnly: !!digitalOnly });

export const deleteTagGroup = (clubId, groupId) => deleteDoc(doc(groupsCol(clubId), groupId));

export async function assignTag(clubId, groupId, playerId, tag) {
  const ref = doc(groupsCol(clubId), groupId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Tag group not found');
    tx.update(ref, { tags: TagLogic.assign(snap.data().tags || {}, playerId, tag) });
  });
}

// ---------- Rounds ----------

function roundDoc(r) {
  return {
    playedAt: r.playedAt, courseName: (r.courseName || '').trim(), layout: (r.layout || '').trim(), par: r.par || 0,
    notes: (r.notes || '').trim(), tagGroupId: r.tagGroupId || '', tagGroupName: r.tagGroupName || '',
    scores: r.scores.map((s) => ({ playerId: s.playerId, playerName: s.playerName, score: s.score })),
    tagChanges: (r.tagChanges || []).map((c) => ({ playerId: c.playerId, playerName: c.playerName, before: c.before ?? null, after: c.after ?? null })),
    prevLastRoundId: r.prevLastRoundId || '', createdBy: r.createdBy || '', createdAt: r.createdAt || now(),
  };
}

/** Saves a round; any tag swap is computed in a transaction from the group's current tags. */
export async function saveRound(clubId, draft, includeUntagged) {
  const roundRef = doc(roundsCol(clubId));
  const base = { ...draft, createdBy: uid() || '', createdAt: now() };
  if (!draft.tagGroupId) { await setDoc(roundRef, roundDoc(base)); return roundRef.id; }
  const groupRef = doc(groupsCol(clubId), draft.tagGroupId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(groupRef);
    if (!snap.exists()) throw new Error('Tag group not found');
    const g = snap.data();
    const res = TagLogic.redistribute(g.tags || {}, draft.scores, includeUntagged);
    tx.set(roundRef, roundDoc({ ...base, tagGroupName: g.name, tagChanges: res.changes, prevLastRoundId: g.lastRoundId || '' }));
    tx.update(groupRef, { tags: res.newTags, lastRoundId: roundRef.id });
  });
  return roundRef.id;
}

export async function deleteRound(clubId, round) {
  const roundRef = doc(roundsCol(clubId), round.id);
  if (!round.tagGroupId || !round.tagChanges?.length) { await deleteDoc(roundRef); return; }
  const groupRef = doc(groupsCol(clubId), round.tagGroupId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(groupRef);
    if (snap.exists()) {
      const g = snap.data();
      if (g.lastRoundId !== round.id) {
        throw new Error(`Tags in “${g.name}” have changed since this round (a newer round or a challenge), so it can't be rolled back. Only the latest tag change can be undone.`);
      }
      tx.update(groupRef, { tags: TagLogic.revert(g.tags || {}, round.tagChanges), lastRoundId: round.prevLastRoundId || '' });
    }
    tx.delete(roundRef);
  });
}

// ---------- Challenges ----------

export async function createChallenge(clubId, group, challenger, opponent, courseName, message) {
  const t = now();
  await setDoc(doc(challengesCol(clubId)), {
    groupId: group.id, groupName: group.name,
    challengerPlayerId: challenger.id, challengerName: challenger.name, challengerUid: challenger.linkedUid,
    opponentPlayerId: opponent.id, opponentName: opponent.name, opponentUid: opponent.linkedUid || '',
    status: 'pending', courseName: courseName.trim(), message: message.trim(),
    challengerScore: 0, opponentScore: 0, reportedByUid: '',
    challengerTagBefore: group.tags[challenger.id] ?? null, opponentTagBefore: group.tags[opponent.id] ?? null,
    challengerTagAfter: null, opponentTagAfter: null, winnerPlayerId: '',
    createdAt: t, updatedAt: t, completedAt: 0,
  });
}

const setStatus = (clubId, ch, status, extra = {}) =>
  updateDoc(doc(challengesCol(clubId), ch.id), { status, updatedAt: now(), ...extra });

export const respondToChallenge = (c, ch, accept) => setStatus(c, ch, accept ? 'accepted' : 'declined');
export const cancelChallenge = (c, ch) => setStatus(c, ch, 'cancelled');
export const reportChallenge = (c, ch, cs, os) =>
  setStatus(c, ch, 'reported', { challengerScore: cs, opponentScore: os, reportedByUid: uid() || '' });
export const disputeChallenge = (c, ch) => setStatus(c, ch, 'accepted', { reportedByUid: '' });
export const deleteChallenge = (c, ch) => deleteDoc(doc(challengesCol(c), ch.id));

/** Confirm reported scores and swap tags in one transaction (the rules check both writes together). */
export async function confirmChallenge(clubId, ch) {
  const chRef = doc(challengesCol(clubId), ch.id);
  const groupRef = doc(groupsCol(clubId), ch.groupId);
  await runTransaction(db, async (tx) => {
    const cs = await tx.get(chRef);
    if (!cs.exists()) throw new Error('Challenge not found');
    const fresh = cs.data();
    if (fresh.status !== 'reported') throw new Error('This challenge was already updated');
    const gs = await tx.get(groupRef);
    if (!gs.exists()) throw new Error('Tag group not found');
    const tags = gs.data().tags || {};
    const res = TagLogic.resolveChallenge(tags,
      { playerId: fresh.challengerPlayerId, playerName: fresh.challengerName, score: fresh.challengerScore },
      { playerId: fresh.opponentPlayerId, playerName: fresh.opponentName, score: fresh.opponentScore });
    const cBefore = tags[fresh.challengerPlayerId] ?? null;
    const oBefore = tags[fresh.opponentPlayerId] ?? null;
    const challengerWon = fresh.challengerScore < fresh.opponentScore ||
      (fresh.challengerScore === fresh.opponentScore && (cBefore ?? Infinity) < (oBefore ?? Infinity));
    const t = now();
    tx.update(groupRef, { tags: res.newTags, lastChallengeId: ch.id, lastRoundId: '' });
    tx.update(chRef, {
      status: 'completed', challengerTagBefore: cBefore, opponentTagBefore: oBefore,
      challengerTagAfter: res.newTags[fresh.challengerPlayerId] ?? null, opponentTagAfter: res.newTags[fresh.opponentPlayerId] ?? null,
      winnerPlayerId: challengerWon ? fresh.challengerPlayerId : fresh.opponentPlayerId,
      updatedAt: t, completedAt: t,
    });
  });
}

// ---------- Account ----------

export async function deleteMyAccount() {
  const user = auth.currentUser;
  if (!user) return;
  const me = user.uid;
  const clubs = (await getDocs(query(clubsCol(), where('memberIds', 'array-contains', me)))).docs.map(withId);
  const owned = clubs.filter((c) => c.ownerId === me);
  if (owned.length) {
    throw new Error(`You own ${owned.map((c) => c.name).join(', ')}. Make someone else the owner (Club settings → tap a member) or delete the club first.`);
  }
  for (const c of clubs) {
    const linked = await getDocs(query(playersCol(c.id), where('linkedUid', '==', me)));
    for (const d of linked.docs) await updateDoc(d.ref, { linkedUid: '' });
    await leaveClub(c.id);
  }
  await deleteDoc(doc(db, 'users', me));
  try {
    await deleteUser(user);
  } catch (e) {
    if (e?.code === 'auth/requires-recent-login') {
      const err = new Error('Confirm it\'s you to finish deleting your account.');
      err.code = 'needs-reauth';
      throw err;
    }
    throw e;
  }
}

/** How the signed-in user can re-confirm: 'password' or 'google'. */
export const signInMethod = () =>
  auth.currentUser?.providerData.some((p) => p.providerId === 'password') ? 'password' : 'google';

/** Re-confirm identity (Google requires this before deleting an older login), then delete. */
export async function reauthAndDelete(password) {
  const user = auth.currentUser;
  if (!user) return;
  if (password != null) await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  else await reauthenticateWithPopup(user, new GoogleAuthProvider());
  await deleteUser(user);
}
