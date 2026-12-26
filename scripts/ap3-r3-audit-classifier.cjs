#!/usr/bin/env node
// R3-only audit classifier. This file changes test interpretation, never gameplay.
// Exit 0: valid simulation with separately reported R1/R2 findings.
// Exit 1: crashed, malformed, contradictory or blocked simulation.
const fs = require('node:fs');
const {validContract,validCareerEvidence}=require('./ap3-r2-contract.cjs');
const [file, seasonsText] = process.argv.slice(2);
const seasons = Number(seasonsText);
if (!file || ![5, 10, 20].includes(seasons)) {
  console.error('R3 invalid arguments');
  process.exit(1);
}
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
const results = [];
let rosterBlock = false;
for (const line of lines) {
  const pos = line.indexOf('{');
  if (pos < 0) continue;
  try {
    const record = JSON.parse(line.slice(pos));
    if (record.result) results.push(record.result);
    if (record.rosterBlock === true) rosterBlock = true;
  } catch { /* Other diagnostic output is not necessarily JSON. */ }
}
const fail = reason => {
  console.error('R3 FAIL ' + JSON.stringify({seasons, reason}));
  process.exitCode = 1;
};
if (results.length !== 1) {
  fail('expected exactly one final result; got ' + results.length);
} else {
  const r = results[0];
  const status = r.status;
  const normal = seasons === 20
    ? status === 'complete' && r.season === 20
    : status === 'partial' && r.season === seasons + 1;
  const bankrupt = status === 'bankrupt' && Number.isFinite(r.season) && r.season <= seasons + 1;
  const blocked = status === 'blocked' || rosterBlock;
  if (blocked) fail('R2: squad unable to continue (rosterBlock or blocked)');
  else if (!normal && !bankrupt) fail('unexpected status/season: ' + JSON.stringify({status, season:r.season}));
  if (!validCareerEvidence(r)) fail('missing verified tactical coverage for every league week');
  if (normal && (!validContract(r.finalMatchContract) || r.finalMatchSquad<r.finalMatchContract?.starters))
    fail('career horizon without a verified playable final formation');
  // Economic failure is a valid outcome, not proof of a broken simulation.
  if (bankrupt) console.log('R1 OBSERVATION ' + JSON.stringify({status, season:r.season, cash:r.cash, equity:r.equity}));
  if (typeof r.cash === 'number' && r.cash < 0 && !bankrupt)
    console.log('R1 OBSERVATION ' + JSON.stringify({negativeCash:r.cash, status}));
  if (typeof r.players === 'number' && r.players < 11)
    console.log('R2 OBSERVATION ' + JSON.stringify({players:r.players, status, cash:r.cash}));
  if (normal && !blocked) console.log('R3 VALID SIMULATION ' + JSON.stringify({status, season:r.season, requestedSeasons:seasons}));
  if (bankrupt && !blocked) console.log('R3 VALID TERMINAL OUTCOME ' + JSON.stringify({status, season:r.season, requestedSeasons:seasons}));
}
