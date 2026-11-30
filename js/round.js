import { html, useState, useMemo, TopBar, IconBtn, act, go, back, useLive, Confirm, FieldsDialog, TagBadge, Empty, share, formatDate } from './ui.js';
import * as Repo from './repo.js';
import { TagLogic, formatToPar } from './logic.js';
import { readUdiscFile, nameFromFile } from './udisc.js';
import { UdiscImportDialog, IMPORT_NEW, HowToImportDialog } from './import.js';
import { toast } from './ui.js';

const toDateInput = (ms) => { const d = new Date(ms); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const fromDateInput = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12, 0).getTime(); };

export function NewRoundScreen({ clubId, uid }) {
  const club = useLive((cb) => Repo.watchClub(clubId, cb), [clubId], undefined);
  const players = useLive((cb) => Repo.watchPlayers(clubId, cb), [clubId], []);
  const groups = useLive((cb) => Repo.watchGroups(clubId, cb), [clubId], []);
  const past = useLive((cb) => Repo.watchRounds(clubId, cb), [clubId], []);
  const [course, setCourse] = useState('');
  const [layout, setLayout] = useState('');
  const [parText, setPar] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(Date.now());
  const [groupId, setGroupId] = useState(null);
  const [untagged, setUntagged] = useState(true);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState([]);
  const [scores, setScores] = useState({});
  const [saving, setSaving] = useState(false);
  const [addPlayer, setAddPlayer] = useState(false);
  const [imported, setImported] = useState(null); // { result, fileName }
  const [importing, setImporting] = useState(false);
  const [howTo, setHowTo] = useState(false);

  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const group = groups.find((g) => g.id === groupId);
  const par = parseInt(parText, 10) || 0;
  const entries = order.filter((id) => /^\d+$/.test(scores[id] || '')).map((id) => ({ playerId: id, playerName: byId[id]?.name || '?', score: Number(scores[id]) }));
  const complete = order.length > 0 && entries.length === order.length;
  const preview = group && complete ? TagLogic.redistribute(group.tags, entries, untagged) : null;
  const recentCourses = useMemo(() => [...new Set(past.map((r) => r.courseName).filter(Boolean))].slice(0, 6), [past]);

  if (club && !club.adminIds.includes(uid)) return html`<${TopBar} title="Record round" onBack=${() => back()} /><${Empty}>Only club admins can record rounds.<//>`;

  const toggle = (id) => {
    if (order.includes(id)) { setOrder(order.filter((x) => x !== id)); const s = { ...scores }; delete s[id]; setScores(s); }
    else { setOrder([...order, id]); setScores({ ...scores, [id]: '' }); }
  };
  const save = async () => {
    setSaving(true);
    const draft = { playedAt: date, courseName: course, layout, par, notes, tagGroupId: groupId || '', scores: entries };
    await act(async () => { const id = await Repo.saveRound(clubId, draft, untagged); location.replace(`#/club/${clubId}/round/${id}`); }, 'Round saved');
    setSaving(false);
  };
  const pickFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try { setImported({ result: await readUdiscFile(f), fileName: f.name }); }
      catch (e) { toast(e.message || "Couldn't read that file"); }
    };
    input.click();
  };
  const applyImport = async (rows) => {
    setImporting(true);
    await act(async () => {
      const newOrder = [];
      const newScores = {};
      for (const r of rows) {
        let id = r.target;
        if (id === IMPORT_NEW) id = await Repo.addPlayer(clubId, r.name, r.pdga, r.username);
        else if (r.username && byId[id]?.udiscUsername !== r.username) await Repo.setUdiscUsername(clubId, id, r.username);
        newOrder.push(id);
        newScores[id] = String(r.score);
      }
      setOrder(newOrder);
      setScores(newScores);
      const { result, fileName } = imported || {};
      if (result?.playedAt) setDate(result.playedAt);
      if (result?.par && !parText) setPar(String(result.par));
      if (!course && fileName) setCourse(nameFromFile(fileName));
      if (!notes) setNotes('Imported from UDisc');
    }, `Imported ${rows.length} scores. Pick the tag group and save.`);
    setImporting(false);
  };
  const others = players.filter((p) => !order.includes(p.id) && p.name.toLowerCase().includes(search.trim().toLowerCase()));

  return html`
    <${TopBar} title="Record round" onBack=${() => back(`/club/${clubId}`)}
      actions=${html`<button class="btn" style="margin-right:6px" disabled=${!complete || saving} onClick=${save}>${saving ? 'Saving…' : 'Save'}</button>`} />
    <main class="page">
      <div class="row" style="flex-wrap:nowrap;margin-bottom:14px">
        <button class="btn outline" style="flex:1" disabled=${importing} onClick=${pickFile}>${importing ? 'Importing…' : 'Import from UDisc'}</button>
        <button class="btn text" onClick=${() => setHowTo(true)}>How to import</button>
      </div>
      <label class="field"><span>Course</span><input value=${course} onInput=${(e) => setCourse(e.target.value)} /></label>
      ${recentCourses.length && !course ? html`<div class="chips">${recentCourses.map((c) => html`<button class="chip" onClick=${() => {
        setCourse(c); const r = past.find((x) => x.courseName === c);
        if (r) { if (!layout) setLayout(r.layout || ''); if (!parText && r.par > 0) setPar(String(r.par)); }
      }}>${c}</button>`)}</div>` : null}
      <div class="row" style="flex-wrap:nowrap">
        <label class="field" style="flex:2"><span>Layout</span><input value=${layout} onInput=${(e) => setLayout(e.target.value)} /></label>
        <label class="field" style="flex:1"><span>Par</span><input inputmode="numeric" value=${parText} onInput=${(e) => setPar(e.target.value.replace(/\D/g, ''))} /></label>
      </div>
      <label class="field"><span>Date</span><input type="date" value=${toDateInput(date)} onChange=${(e) => e.target.value && setDate(fromDateInput(e.target.value))} /></label>
      <label class="field"><span>Notes (optional)</span><input value=${notes} onInput=${(e) => setNotes(e.target.value)} /></label>
      <div class="label">Bag tag group</div>
      <div class="chips">
        <button class=${'chip' + (groupId == null ? ' on' : '')} onClick=${() => setGroupId(null)}>No tags</button>
        ${groups.map((g) => html`<button class=${'chip' + (groupId === g.id ? ' on' : '')} onClick=${() => setGroupId(g.id)}>${g.name}</button>`)}
      </div>
      ${group ? html`<label class="switch"><input type="checkbox" checked=${untagged} onChange=${(e) => setUntagged(e.target.checked)} />Give new players the next tags</label>` : null}

      <div class="row" style="margin-top:12px"><div class="section spacer" style="margin:0">Players & scores (${order.length})</div>
        <button class="btn text" onClick=${() => setAddPlayer(true)}>+ New player</button></div>
      ${players.length > 8 ? html`<label class="field"><span>Find player</span><input value=${search} onInput=${(e) => setSearch(e.target.value)} /></label>` : null}
      ${order.map((id) => {
        const p = byId[id]; if (!p) return null;
        const tag = group?.tags?.[id]; const s = parseInt(scores[id], 10);
        const sub = [group ? (tag != null ? `Tag #${tag}` : 'No tag') : null, !isNaN(s) && par > 0 ? formatToPar(s - par) : null].filter(Boolean).join(' · ');
        return html`<div class="item" key=${'s' + id}>
          <input type="checkbox" class="check" checked onChange=${() => toggle(id)} />
          <div class="main"><div class="title">${p.name}</div>${sub ? html`<div class="sub">${sub}</div>` : null}</div>
          <input class="score-input" inputmode="numeric" placeholder="Score" value=${scores[id] || ''}
            onInput=${(e) => setScores({ ...scores, [id]: e.target.value.replace(/\D/g, '').slice(0, 3) })} /></div>`;
      })}
      ${others.map((p) => html`<div class="item tap" key=${'o' + p.id} onClick=${() => toggle(p.id)}>
        <input type="checkbox" class="check" checked=${false} onClick=${(e) => e.stopPropagation()} onChange=${() => toggle(p.id)} />
        <div class="main">${p.name}</div></div>`)}

      ${preview ? html`<div class="section">Tag swap preview</div>
        ${preview.changes.map((c) => html`<div class="item" key=${'c' + c.playerId}><${TagBadge} tag=${c.after} />
          <div class="main"><div class="title">${c.playerName}</div><div class="sub">${c.before == null ? 'New tag' : c.before === c.after ? `Keeps #${c.before}` : c.after < c.before ? `Up from #${c.before}` : `Down from #${c.before}`}</div></div></div>`)}`
        : group && order.length ? html`<p class="muted">Enter every score to preview the tag swap.</p>` : null}
    </main>
    ${howTo ? html`<${HowToImportDialog} onClose=${() => setHowTo(false)} />` : null}
    ${imported && !imported.closed ? html`<${UdiscImportDialog} result=${imported.result} fileName=${imported.fileName} players=${players}
      onClose=${() => setImported((x) => (x ? { ...x, closed: true } : x))} onApply=${applyImport} />` : null}
    ${addPlayer ? html`<${FieldsDialog} title="New player" label1="Name" label2="PDGA # (optional)" confirm="Add" onClose=${() => setAddPlayer(false)}
      onSubmit=${(n, pdga) => act(async () => { const id = await Repo.addPlayer(clubId, n, pdga); setOrder((o) => [...o, id]); setScores((s) => ({ ...s, [id]: '' })); })} />` : null}`;
}

export function RoundScreen({ clubId, roundId, uid }) {
  const club = useLive((cb) => Repo.watchClub(clubId, cb), [clubId], undefined);
  const r = useLive((cb) => Repo.watchRound(clubId, roundId, cb), [clubId, roundId], undefined);
  const [del, setDel] = useState(false);
  const isAdmin = !!club?.adminIds?.includes(uid);
  if (r === undefined) return html`<${TopBar} title="" onBack=${() => back()} /><${Empty}>Loading…<//>`;
  if (r === null) return html`<${TopBar} title="" onBack=${() => go(`/club/${clubId}/rounds`)} /><${Empty}>This round was deleted.<//>`;
  const ranked = [...r.scores].sort((a, b) => a.score - b.score);
  const place = (e) => ranked.filter((x) => x.score < e.score).length + 1;
  const rel = (s) => (r.par > 0 ? formatToPar(s - r.par) : '');
  const shareText = () => {
    const lines = [`${[r.courseName, r.layout].filter(Boolean).join(' ')} — ${formatDate(r.playedAt)}`,
      ...ranked.map((e) => `${place(e)}. ${e.playerName} ${e.score}${r.par > 0 ? ` (${rel(e.score)})` : ''}`)];
    const moves = (r.tagChanges || []).filter((c) => c.after != null).sort((a, b) => a.after - b.after);
    if (moves.length) lines.push('', `${r.tagGroupName} tags:`, ...moves.map((c) => `#${c.after} ${c.playerName}`));
    return lines.join('\n');
  };
  return html`
    <${TopBar} title=${r.courseName || 'Round'} onBack=${() => back(`/club/${clubId}/rounds`)} actions=${html`
      <${IconBtn} icon="share" label="Share results" onClick=${() => share(shareText())} />
      ${isAdmin ? html`<${IconBtn} icon="trash" label="Delete round" onClick=${() => setDel(true)} />` : null}`} />
    <main class="page">
      <p class="big">${[formatDate(r.playedAt), r.layout || null, r.par > 0 ? `Par ${r.par}` : null].filter(Boolean).join(' · ')}</p>
      ${r.notes ? html`<p>${r.notes}</p>` : null}
      <div class="section">Results</div>
      ${ranked.map((e, i) => html`<div class="item tap" key=${i} onClick=${() => go(`/club/${clubId}/player/${e.playerId}`)}>
        <div class="rank">${place(e)}</div><div class="main title">${e.playerName}</div><div class="big">${e.score}  <span class="muted">${rel(e.score)}</span></div></div>`)}
      ${r.tagChanges?.length ? html`<div class="section">${r.tagGroupName} tag swap</div>
        ${[...r.tagChanges].sort((a, b) => (a.after ?? 1e9) - (b.after ?? 1e9)).map((c) => html`<div class="item" key=${c.playerId}>
          <${TagBadge} tag=${c.after} /><div class="main"><div class="title">${c.playerName}</div><div class="sub">${c.before == null ? 'New tag' : `Was #${c.before}`}</div></div></div>`)}` : null}
    </main>
    ${del ? html`<${Confirm} title="Delete this round?" confirm="Delete" danger onClose=${() => setDel(false)}
      message=${r.tagChanges?.length ? `Tags in ${r.tagGroupName} go back to how they were before this round. Only the latest tag change in a group can be undone.` : 'This removes it from the leaderboard.'}
      onConfirm=${() => act(() => Repo.deleteRound(clubId, r), null, () => go(`/club/${clubId}/rounds`))} />` : null}`;
}
