import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import evidence from '../public/cotego-match-evidence.js';
import {normalizeOpenLiga} from './openliga-source.mjs';

const match = {teamIds:[5,4], kickoffUtc:'2026-12-01T18:30:00Z', score:[2,1]};

test('recent form uses club IDs and excludes the match itself and all later results', () => {
  const past = {teamIds:[4,5], home:'Dortmund', away:'Bayern', score:[3,2], kickoffUtc:'2026-11-29T18:30:00Z'};
  const result = evidence.recentForm(match, [past, {...past, kickoffUtc:match.kickoffUtc}, {...past, kickoffUtc:'2026-12-03T18:30:00Z'}]);
  assert.deepEqual(result, {home:[{result:'D',score:[2,3],opponent:'Dortmund'}], away:[{result:'V',score:[3,2],opponent:'Bayern'}], headToHead:1});
});

test('Bundesliga cross-check uses the ordered teams, UTC kickoff and final score', () => {
  const source = {matchID:90, leagueShortcut:'bl1', team1:{teamId:40}, team2:{teamId:7}, matchDateTimeUTC:match.kickoffUtc,
    matchIsFinished:true, matchResults:[{resultTypeKind:'HalfTime',pointsTeam1:1,pointsTeam2:0}, {resultTypeKind:'After90Minutes',pointsTeam1:2,pointsTeam2:1}]};
  const [row] = normalizeOpenLiga([source]);
  assert.match(evidence.checkOpenLiga(match, [row]), /Horaire et score concordants/);
  assert.match(evidence.checkOpenLiga(match, [{...row, score:[1,0]}]), /Écart entre les scores/);
  assert.match(evidence.checkOpenLiga(match, [{...row, kickoff:'2026-12-01T19:30:00Z'}]), /Écart entre les horaires/);
  assert.match(evidence.checkOpenLiga(match, [{...row, score:null}]), /Score final à confirmer/);
  assert.match(evidence.checkOpenLiga(match, [{...row, home:7, away:40}]), /sans correspondance/);
  assert.match(evidence.checkOpenLiga(match, [row,row]), /sans correspondance unique/);
  assert.equal(normalizeOpenLiga([{...source, matchIsFinished:false}])[0].score,null);
});

test('the published historical benchmark reconciles to the imported match archive', () => {
  const data = JSON.parse(readFileSync(new URL('../public/data/wyscout-2017-18.json',import.meta.url),'utf8'));
  const rows = readFileSync(new URL('../data/wyscout-2017-18.csv',import.meta.url),'utf8').trim().split('\n').slice(1);
  const totals = {};
  const keys = new Set();
  for (const row of rows) {
    const [league,id,kickoff,,,,,hc,ac,hf,af] = row.split(',');
    assert.match(kickoff,/^201[78]-/);
    assert.ok(!keys.has(id));
    keys.add(id);
    const bucket = totals[league] ??= {matches:0,corners:0,fouls:0};
    bucket.matches++;
    bucket.corners += Number(hc) + Number(ac);
    bucket.fouls += Number(hf) + Number(af);
  }
  assert.equal(rows.length,1826);
  assert.deepEqual(totals,data.leagues);
});
