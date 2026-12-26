#!/usr/bin/env node
// AP3 diagnostic gate: separate simulation validity from gameplay balance.
// This is an opt-in audit; it does not change gameplay or the existing CI classifier.
const fs = require('node:fs');
const {validContract}=require('./ap3-r2-contract.cjs');
const [file, horizonText] = process.argv.slice(2);
const horizon = Number(horizonText);
if (!file || ![5, 10, 20].includes(horizon)) {
  console.error('Usage: node scripts/ap3-multiproblem-check.cjs <log> <5|10|20>');
  process.exit(2);
}
const records = fs.readFileSync(file, 'utf8').split(/\r?\n/).flatMap(line => {
  const pos = line.indexOf('{');
  if (pos < 0) return [];
  try { return [JSON.parse(line.slice(pos))]; } catch { return []; }
});
const results = records.filter(r => r.result).map(r => r.result);
if (results.length !== 1) {
  console.error('AP3 DIAGNOSTIC INVALID: expected one result, got ' + results.length);
  process.exit(2);
}
const r = results[0];
const issues = [];
const add = (code, severity, detail) => issues.push({code, severity, detail});
const checkpoints = Array.isArray(r.economicCheckpoints) ? r.economicCheckpoints : [];
if (r.status === 'blocked' || records.some(x => x.rosterBlock === true))
  add('P1', 'critical', 'Career blocked by roster shortage');
if (['complete','partial'].includes(r.status) && !validContract(r.finalMatchContract))
  add('P4', 'critical', 'Final match has no verified playable formation');
if (r.status === 'complete' && r.players < 4)
  add('P1/P4', 'critical', 'Post-settlement squad below four; inspect next recruitment window, not previous kickoff');
else if (r.status === 'complete' && r.players < 11)
  add('P1/P4', 'warning', 'Post-settlement roster below full-XI balance target');
if (r.r2Balance?.naturalGapWeeks>0) add('P2','warning','Natural position coverage gaps: inspect squad balance, not kickoff validity');
if (r.r2Balance?.belowElevenWeeks>0) add('P2','warning','League weeks below full-XI balance target; tactical formation verified separately');
// Checkpoints are recorded after the final weekly settlement, when retirement
// may have occurred and transfers are not yet possible. Affordability alone
// does not prove that the manager refused an eligible purchase.
if (checkpoints.some(c => c.squadSize < 11 && c.cash > 0 && c.marketAffordable > 0))
  add('P2', 'warning', 'Post-settlement roster below 11 with affordable market; inspect next recruitment window');
if (r.cash < 0 && r.status !== 'bankrupt')
  add('P3', 'warning', 'Negative cash without bankruptcy; inspect debt/equity rules');
if (r.status === 'bankrupt')
  add('P3', 'observation', 'Bankruptcy is a valid simulation outcome, but requires balance review');
if (checkpoints.some(c => c.squadSize === 0 && c.cash > 0))
  add('P1/P2', 'warning', 'Cash-rich club has no players after settlement; confirm next season can recruit');
// A real recruitment failure requires an after-fill snapshot, not an end-of-season checkpoint.
if (records.some(c => c.rosterAudit === true && c.phase === 'after-fill' && c.squadSize < 11 && c.cash > 0))
  add('P2', 'warning', 'Roster remains short after recruitment; inspect eligible positions and purchase restrictions');
const report = {diagnostic:'AP3-multiproblem-v1',club:r.club,division:r.division,
  strategy:r.strategy,horizon,status:r.status,issues,
  critical:issues.filter(i=>i.severity==='critical').length,
  warning:issues.filter(i=>i.severity==='warning').length};
console.log(JSON.stringify(report));
if (report.critical) process.exitCode = 1;
