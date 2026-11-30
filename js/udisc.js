// Reads UDisc league/event result exports (.xlsx, or older .csv) and matches the
// players to a club's roster. No libraries: a tiny zip reader + regex XML parsing.
// The Android app (UdiscImport.kt) follows the same rules.

// ---------- Zip (xlsx is a zip of XML files) ----------
async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Returns { 'xl/worksheets/sheet1.xml': Uint8Array, ... } using the central directory. */
export async function readZip(buffer) {
  const b = new Uint8Array(buffer);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This file isn't a UDisc .xlsx export.");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = {};
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    const lNameLen = dv.getUint16(local + 26, true);
    const lExtraLen = dv.getUint16(local + 28, true);
    const start = local + 30 + lNameLen + lExtraLen;
    const data = b.subarray(start, start + csize);
    if (method === 0) files[name] = data;
    else if (method === 8) files[name] = await inflateRaw(data);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

// ---------- XML helpers ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unxml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m));

const colIndex = (ref) => {
  const letters = ref.match(/^[A-Z]+/)[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

function sharedStrings(xml) {
  if (!xml) return [];
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    unxml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
}

/** Sheet XML → array of rows (arrays of strings/numbers). */
export function sheetRows(xml, shared = []) {
  const rows = [];
  for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1];
      const body = cm[2] || '';
      const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1];
      const type = (attrs.match(/\bt="(\w+)"/) || [])[1];
      let v = null;
      if (type === 'inlineStr') v = unxml([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''));
      else {
        const raw = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        if (raw != null) v = type === 's' ? shared[Number(raw)] : type === 'str' || type === 'b' ? unxml(raw) : Number(raw);
      }
      const idx = ref ? colIndex(ref) : row.length;
      row[idx] = v;
    }
    rows.push(row);
  }
  return rows;
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

// ---------- UDisc rows → results ----------
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const num = (v) => {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
};

/** Parse "Oct 19, 2026, 5:00 PM" (or similar) into local noon of that day. */
export function parseUdiscDate(s) {
  if (!s) return null;
  const m = String(s).match(/([A-Za-z]{3,})\.? (\d{1,2}),? (\d{4})/);
  if (!m) return null;
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const mo = months.indexOf(m[1].slice(0, 3).toLowerCase());
  if (mo < 0) return null;
  return new Date(Number(m[3]), mo, Number(m[2]), 12, 0).getTime();
}

/**
 * rows[0] is the header. Returns { players, skipped, par, playedAt, divisions }.
 * players: [{ name, username, pdga, division, score }]
 */
export function readUdiscRows(rows) {
  if (!rows.length) throw new Error('The file is empty.');
  const head = rows[0].map(norm);
  const col = (...names) => names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1;
  const cName = col('name', 'player', 'playername');
  const cTotal = col('event_total_score', 'round_total_score', 'total', 'total_score', '+/- total');
  const cRel = col('event_relative_score', 'round_relative_score', 'relative_score', '+/-');
  const cUser = col('username');
  const cPdga = col('pdga_number', 'pdga');
  const cDiv = col('division');
  const cTime = col('start_time', 'date');
  if (cName < 0 || cTotal < 0) {
    throw new Error("This doesn't look like a UDisc results export (no name or total score column).");
  }
  const players = [];
  const skipped = [];
  const pars = [];
  let playedAt = null;
  for (const r of rows.slice(1)) {
    const name = String(r[cName] ?? '').trim();
    if (!name) continue;
    const score = num(r[cTotal]);
    const entry = {
      name,
      username: cUser >= 0 ? String(r[cUser] ?? '').trim() : '',
      pdga: cPdga >= 0 && num(r[cPdga]) != null ? String(num(r[cPdga])) : '',
      division: cDiv >= 0 ? String(r[cDiv] ?? '').trim() : '',
      score,
    };
    if (score == null || score <= 0) { skipped.push(entry); continue; }
    players.push(entry);
    const rel = cRel >= 0 ? num(r[cRel]) : null;
    if (rel != null) pars.push(score - rel);
    if (playedAt == null && cTime >= 0) playedAt = parseUdiscDate(r[cTime]);
  }
  // Par: the most common total-minus-relative (they're all equal for one layout).
  const freq = {};
  pars.forEach((p) => { freq[p] = (freq[p] || 0) + 1; });
  const par = Number(Object.keys(freq).sort((a, b) => freq[b] - freq[a])[0]) || 0;
  const divisions = [...new Set(players.map((p) => p.division).filter(Boolean))];
  return { players, skipped, par, playedAt, divisions };
}

/** Read an exported File (xlsx or csv). */
export async function readUdiscFile(file) {
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 2));
  let rows;
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const files = await readZip(buf);
    const dec = new TextDecoder();
    const sheetName = Object.keys(files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
    if (!sheetName) throw new Error("Couldn't find the results sheet in this file.");
    const shared = sharedStrings(files['xl/sharedStrings.xml'] ? dec.decode(files['xl/sharedStrings.xml']) : '');
    rows = sheetRows(dec.decode(files[sheetName]), shared);
  } else {
    rows = parseCsv(new TextDecoder().decode(buf));
  }
  return readUdiscRows(rows);
}

/** "aedgc-weekly-mon-bag-tag-2026-10-19.xlsx" → "aedgc weekly mon bag tag" */
export function nameFromFile(fileName) {
  return String(fileName || '').replace(/\.[^.]+$/, '').replace(/[-_]\d{4}[-_]\d{2}[-_]\d{2}$/, '').replace(/[-_]+/g, ' ').trim();
}

/**
 * Match each UDisc player to a club player: saved UDisc username first, then PDGA #,
 * then exact name. Returns [{ ...udiscPlayer, playerId | null, how }].
 */
export function matchPlayers(udiscPlayers, clubPlayers) {
  const used = new Set();
  const take = (p) => { if (p && !used.has(p.id)) { used.add(p.id); return p; } return null; };
  const byUser = new Map(clubPlayers.filter((p) => p.udiscUsername).map((p) => [norm(p.udiscUsername), p]));
  const byPdga = new Map(clubPlayers.filter((p) => p.pdgaNumber).map((p) => [String(p.pdgaNumber).trim(), p]));
  const byName = new Map(clubPlayers.map((p) => [norm(p.name), p]));
  const out = udiscPlayers.map((u) => ({ ...u, playerId: null, how: '' }));
  const pass = (key, map, how) => {
    for (const m of out) {
      if (m.playerId) continue;
      const k = key(m);
      if (!k) continue;
      const p = take(map.get(k));
      if (p) { m.playerId = p.id; m.how = how; }
    }
  };
  pass((m) => norm(m.username), byUser, 'UDisc username');
  pass((m) => m.pdga, byPdga, 'PDGA #');
  pass((m) => norm(m.name), byName, 'name');
  return out;
}
