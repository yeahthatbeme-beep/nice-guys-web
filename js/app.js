import { html, render, useState, useEffect, useMemo, TopBar, IconBtn, Icon, ToastHost, act, toast, go, back,
  useLive, Dialog, Confirm, FieldsDialog, TagBadge, Empty, DigitalTag, share, friendlyError } from './ui.js';
import * as Repo from './repo.js';
import { profileFor, addProfiles, emptyProfile } from './logic.js';
import { ClubScreen, ClubSettingsScreen } from './club.js';
import { GroupScreen } from './group.js';
import { NewRoundScreen, RoundScreen } from './round.js';
import { PlayerScreen, StatsBlock, HistoryRow } from './player.js';

// ---------- Router (hash based, so it works on GitHub Pages) ----------
function useRoute() {
  const [hash, setHash] = useState(location.hash.slice(1) || '/');
  useEffect(() => {
    const on = () => { setHash(location.hash.slice(1) || '/'); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash.split('/').filter(Boolean);
}

function Routes({ user }) {
  const r = useRoute();
  const me = user.uid;
  if (r[0] === 'tags') return html`<${MyTagsScreen} uid=${me} />`;
  if (r[0] === 'me') return html`<${MyProfileScreen} uid=${me} />`;
  if (r[0] === 'club' && r[1]) {
    const c = r[1];
    if (r[2] === 'group' && r[3]) return html`<${GroupScreen} clubId=${c} groupId=${r[3]} uid=${me} />`;
    if (r[2] === 'round' && r[3] === 'new') return html`<${NewRoundScreen} clubId=${c} uid=${me} />`;
    if (r[2] === 'round' && r[3]) return html`<${RoundScreen} clubId=${c} roundId=${r[3]} uid=${me} />`;
    if (r[2] === 'player' && r[3]) return html`<${PlayerScreen} clubId=${c} playerId=${r[3]} uid=${me} />`;
    if (r[2] === 'settings') return html`<${ClubSettingsScreen} clubId=${c} uid=${me} />`;
    return html`<${ClubScreen} clubId=${c} uid=${me} tab=${r[2] || 'board'} />`;
  }
  return html`<${ClubsScreen} uid=${me} />`;
}

function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => Repo.watchAuth((u) => setUser(u)), []);
  return html`
    ${user === undefined ? html`<${Empty}>Loading…<//>` : user ? html`<${Routes} key=${user.uid} user=${user} />` : html`<${AuthScreen} />`}
    <${ToastHost} />`;
}

// ---------- Sign in ----------
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

function AuthScreen() {
  const [signUp, setSignUp] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = email.trim() && pw.length >= 6 && (!signUp || name.trim());
  const submit = async (e) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    await act(() => (signUp ? Repo.signUp(name, email, pw) : Repo.signIn(email, pw)));
    setBusy(false);
  };
  return html`<div class="auth">
    <img src="./logo.png" alt="Nice Guys disc golf bag tags and league tracker" />
    <form onSubmit=${submit}>
      ${signUp ? html`<label class="field"><span>Your name (shown to club members)</span>
        <input value=${name} onInput=${(e) => setName(e.target.value)} autocomplete="name" /></label>` : null}
      <label class="field"><span>Email</span>
        <input type="email" value=${email} onInput=${(e) => setEmail(e.target.value)} autocomplete="email" /></label>
      <label class="field"><span>Password</span>
        <input type="password" value=${pw} onInput=${(e) => setPw(e.target.value)} autocomplete=${signUp ? 'new-password' : 'current-password'} /></label>
      <button class="btn block" disabled=${!ok || busy}>${busy ? '…' : signUp ? 'Create account' : 'Sign in'}</button>
    </form>
    <div class="divider">or</div>
    <button class="btn outline block" disabled=${busy} onClick=${async () => { setBusy(true); await act(() => Repo.signInWithGoogle()); setBusy(false); }}>
      <b style="color:var(--cyan)">G</b>   Continue with Google</button>
    <p><button class="btn text" onClick=${() => setSignUp(!signUp)}>${signUp ? 'Already have an account? Sign in' : 'New here? Create an account'}</button></p>
    ${!signUp ? html`<button class="btn text" disabled=${!email.trim()}
      onClick=${() => act(() => Repo.resetPassword(email), 'Password reset email sent')}>Forgot password</button>` : null}
    ${isIOS && !isStandalone ? html`<div class="ios-tip">On iPhone: tap <b>Share</b> → <b>Add to Home Screen</b> to use this like an app.</div>` : null}
    <p class="small muted" style="margin-top:28px">
      <a href="https://nicediscs.com/pages/bag-tag-tracker-privacy">Privacy policy</a> ·
      <a href="https://nicediscs.com">Nice Discs</a></p>
  </div>`;
}

// ---------- Club list ----------
function ClubsScreen({ uid }) {
  const clubs = useLive((cb) => Repo.watchMyClubs(uid, cb), [uid], null);
  const [dlg, setDlg] = useState(null);
  return html`
    <${TopBar} logo title="Your clubs" actions=${html`
      <${IconBtn} icon="account" label="My profile" onClick=${() => go('/me')} />
      <${IconBtn} icon="tag" label="My digital tags" onClick=${() => go('/tags')} />
      <${IconBtn} icon="join" label="Join a club" onClick=${() => setDlg('join')} />`} />
    <main class="page">
      ${clubs === null ? html`<${Empty}>Loading…<//>` : clubs.length === 0 ? html`
        <${Empty}>You're not in any clubs yet.\nCreate one, or join with a code from your club admin.<//>
        <div class="row" style="justify-content:center"><button class="btn outline" onClick=${() => setDlg('join')}>Join with a code</button></div>` :
        clubs.map((c) => html`<div class="card tap" key=${c.id} onClick=${() => go('/club/' + c.id)}>
          <div class="big">${c.name}</div>
          <div class="muted small">${c.memberIds.length} members${c.adminIds.includes(uid) ? html` · <span style="color:var(--cyan)">Admin</span>` : ''}</div>
        </div>`)}
    </main>
    <button class="fab solo" onClick=${() => setDlg('new')}><${Icon} name="add" /> New club</button>
    ${dlg === 'new' ? html`<${FieldsDialog} title="New club" label1="Club name" confirm="Create" onClose=${() => setDlg(null)}
      onSubmit=${(n) => act(async () => go('/club/' + (await Repo.createClub(n))))} />` : null}
    ${dlg === 'join' ? html`<${FieldsDialog} title="Join a club" label1="Join code" confirm="Join" onClose=${() => setDlg(null)}
      message="Ask a club admin for the 6-character join code (Club settings → Share code)."
      onSubmit=${(code) => {
        const existing = (clubs || []).find((c) => c.joinCode.toUpperCase() === code.trim().toUpperCase());
        if (existing) go('/club/' + existing.id);
        else act(async () => go('/club/' + (await Repo.joinClub(code))));
      }} />` : null}`;
}

// ---------- Everything about me across clubs ----------
function useAllMyClubData(uid) {
  const clubs = useLive((cb) => Repo.watchMyClubs(uid, cb), [uid], null);
  const [data, setData] = useState({});
  const key = (clubs || []).map((c) => c.id).sort().join(',');
  useEffect(() => {
    if (!clubs) return undefined;
    setData({});
    const unsubs = [];
    for (const c of clubs) {
      const set = (k) => (v) => setData((d) => ({ ...d, [c.id]: { ...(d[c.id] || {}), [k]: v } }));
      unsubs.push(Repo.watchPlayers(c.id, set('players')), Repo.watchGroups(c.id, set('groups')),
        Repo.watchRounds(c.id, set('rounds')), Repo.watchChallenges(c.id, set('challenges')));
    }
    return () => unsubs.forEach((u) => u());
  }, [key]);
  if (!clubs) return null;
  return clubs.map((club) => ({ club, players: [], groups: [], rounds: [], challenges: [], ...(data[club.id] || {}) }));
}

function MyTagsScreen({ uid }) {
  const all = useAllMyClubData(uid);
  const tags = useMemo(() => (all || []).flatMap(({ club, players, groups }) => {
    const mine = players.filter((p) => p.linkedUid === uid);
    return groups.flatMap((g) => mine.filter((p) => p.id in g.tags).map((p) => ({
      key: club.id + g.id + p.id, club, group: g, player: p, tag: g.tags[p.id] })));
  }).sort((a, b) => a.tag - b.tag), [all, uid]);
  return html`
    <${TopBar} title="My digital tags" onBack=${() => back('/')} actions=${tags.length ? html`<${IconBtn} icon="share" label="Share my tags"
      onClick=${() => share(tags.map((t) => `#${t.tag} · ${t.group.name} (${t.club.name})`).join('\n'))} />` : null} />
    <main class="page">
      ${all === null ? html`<${Empty}>Loading…<//>` : tags.length === 0 ? html`<${Empty}>No tags yet.\n\nOpen a club's Players tab, tap your name, then “This is me” so your tags show up here.<//>` :
        tags.map((t) => html`<div key=${t.key} style="margin-bottom:24px"><${DigitalTag} tag=${t.tag} groupName=${t.group.name} playerName=${t.player.name}
          clubName=${t.club.name} totalTags=${Object.keys(t.group.tags).length} digitalOnly=${t.group.digitalOnly} /></div>`)}
    </main>`;
}

function MyProfileScreen({ uid }) {
  const all = useAllMyClubData(uid);
  const [name, setName] = useState(Repo.displayName());
  const [dlg, setDlg] = useState(null);
  const perClub = (all || []).flatMap(({ club, players, groups, rounds, challenges }) =>
    players.filter((p) => p.linkedUid === uid).map((p) => ({ club, player: p, stats: profileFor(p.id, rounds, challenges, groups) })));
  const total = perClub.reduce((acc, x) => addProfiles(acc, x.stats), emptyProfile());
  return html`
    <${TopBar} title="My profile" onBack=${() => back('/')} actions=${html`<${IconBtn} icon="edit" label="Edit name" onClick=${() => setDlg('name')} />`} />
    <main class="page">
      <h2 style="margin:4px 0 0;font-size:28px">${name}</h2>
      <p class="muted" style="margin-top:2px">${perClub.length} club${perClub.length === 1 ? '' : 's'} · all-time totals</p>
      ${all && !perClub.length ? html`<p>Your stats appear once you link your player in a club: open the club, go to Players, tap your name, then “This is me”.</p>` : null}
      <p><button class="btn" onClick=${() => go('/tags')}>My digital tags</button></p>
      <${StatsBlock} s=${total} />
      ${perClub.length ? html`<div class="section">By club</div>
        ${perClub.map(({ club, player, stats }) => html`<div class="card tap" key=${club.id + player.id} onClick=${() => go(`/club/${club.id}/player/${player.id}`)}>
          <div class="row"><div class="spacer"><div class="title big">${club.name}</div>
            <div class="muted small">${stats.currentTags.length} tags · challenges ${stats.challengesWon}-${stats.challengesLost} · ${stats.rounds} rounds</div></div>
            ${stats.currentTags.length ? html`<${TagBadge} tag=${stats.currentTags[0].tag} />` : null}</div></div>`)}` : null}
      ${total.history.length ? html`<div class="section">Recent tag moves</div>${total.history.slice(0, 25).map((e, i) => html`<${HistoryRow} key=${i} e=${e} />`)}` : null}
      <hr style="border:0;border-top:1px solid var(--steel);margin:24px 0 8px" />
      <button class="btn text" onClick=${() => Repo.signOut()}>Sign out</button><br />
      <button class="btn text danger" onClick=${() => setDlg('delete')}>Delete my account</button>
    </main>
    ${dlg === 'name' ? html`<${FieldsDialog} title="Your name" label1="Display name" initial1=${name} confirm="Save" onClose=${() => setDlg(null)}
      message="Shown to club members. Player names in each club are set separately by admins."
      onSubmit=${(n) => act(() => Repo.updateDisplayName(n), 'Saved', () => setName(n.trim()))} />` : null}
    ${dlg === 'delete' ? html`<${Confirm} title="Delete your account?" confirm="Delete forever" danger onClose=${() => setDlg(null)}
      message="This permanently deletes your login and profile, unlinks you from your players, and removes you from every club. Scores and tag history stay with the clubs under your player name. This can't be undone."
      onConfirm=${() => Repo.deleteMyAccount().catch((e) => { if (e.code === 'needs-reauth') setDlg('reauth'); else act(() => Promise.reject(e)); })} />` : null}
    ${dlg === 'reauth' ? html`<${ReauthDialog} onClose=${() => setDlg(null)} />` : null}`;
}

function ReauthDialog({ onClose }) {
  const method = Repo.signInMethod();
  const [pw, setPw] = useState('');
  const go2 = () => act(() => Repo.reauthAndDelete(method === 'password' ? pw : null), 'Account deleted', onClose);
  return html`<${Dialog} title="Confirm it's you" onClose=${onClose} actions=${html`
    <button class="btn text" onClick=${onClose}>Cancel</button>
    <button class="btn text danger" disabled=${method === 'password' && pw.length < 6} onClick=${go2}>Delete forever</button>`}>
    <p class="muted">For security, Google needs you to confirm your sign-in before your account can be deleted.</p>
    ${method === 'password' ? html`<label class="field"><span>Password</span>
      <input type="password" value=${pw} onInput=${(e) => setPw(e.target.value)} autocomplete="current-password" autofocus /></label>`
      : html`<p>Tap Delete forever, then pick your Google account.</p>`}
  <//>`;
}

render(html`<${App} />`, document.getElementById('app'));

if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
