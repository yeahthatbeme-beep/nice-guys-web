// UDisc import tests on made-up exports (no real players). Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readUdiscFile, matchPlayers, nameFromFile, sheetRows, readUdiscRows } from '../js/udisc.js';

const asFile = (p) => { const b = readFileSync(new URL(p, import.meta.url)); return { arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };

test('reads xlsx with inline strings, skips DNF, finds par and date', async () => {
  const r = await readUdiscFile(asFile('./fixtures/synthetic.xlsx'));
  assert.equal(r.players.length, 3);
  assert.equal(r.skipped.length, 1);
  assert.equal(r.par, 54);
  assert.equal(new Date(r.playedAt).getDate(), 3);
  assert.equal(r.players[1].name, "Pat O'Test & Co");
  assert.equal(r.players[0].pdga, '111111');
  assert.deepEqual(r.divisions.sort(), ['FA1', 'MA3']);
});

test('reads csv with quoted commas', async () => {
  const r = await readUdiscFile(asFile('./fixtures/synthetic.csv'));
  assert.equal(r.players.length, 2);
  assert.equal(r.players[1].name, 'Lee, Jr.');
  assert.equal(r.players[1].score, 55);
});

test('matches by saved username, then PDGA, then name, never twice', () => {
  const u = [
    { name: 'Sam Example', username: 'samex', pdga: '111111', score: 50 },
    { name: 'Jordan Sample', username: 'jsample', pdga: '222222', score: 52 },
    { name: 'Pat Somebody', username: 'patty', pdga: '', score: 52 },
    { name: 'New Person', username: 'newp', pdga: '', score: 60 },
  ];
  const club = [
    { id: 'a', name: 'Sammy', pdgaNumber: '', udiscUsername: 'samex' },
    { id: 'b', name: 'J', pdgaNumber: '222222', udiscUsername: '' },
    { id: 'c', name: 'pat somebody', pdgaNumber: '', udiscUsername: '' },
  ];
  const m = matchPlayers(u, club);
  assert.deepEqual(m.map((x) => x.playerId), ['a', 'b', 'c', null]);
  assert.deepEqual(m.map((x) => x.how), ['UDisc username', 'PDGA #', 'name', '']);
});

test('course name from file name', () => {
  assert.equal(nameFromFile('aedgc-weekly-mon-bag-tag-2026-10-19.xlsx'), 'aedgc weekly mon bag tag');
});

test('reads shared-string cells (files re-saved in Excel)', () => {
  const shared = ['name', 'event_total_score', 'event_relative_score', 'Ana Shared'];
  const xml = '<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>51</v></c><c r="C2"><v>-3</v></c></row></sheetData>';
  const r = readUdiscRows(sheetRows(xml, shared));
  assert.equal(r.players[0].name, 'Ana Shared');
  assert.equal(r.players[0].score, 51);
  assert.equal(r.par, 54);
});
