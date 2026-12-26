#!/usr/bin/env node
// AP3 P10: a fresh multi-problem test, not a vote over the earlier K stages.
'use strict';
const fs = require('node:fs');
const {validContract,validCareerEvidence}=require('./ap3-r2-contract.cjs');
const assert = require('node:assert/strict');
const SEED = 'ap3-material-v1-p10';
const STRATEGIES = ['cautious', 'balanced', 'balancedYouth'];
const DIVISIONS = [0, 1, 2, 3];
const SEASONS = [1, 2, 3, 4, 5, 6];
const POSITION = ['GK', 'DF', 'MF', 'FW'];
const REQUIRED = ['identity', 'career', 'retirement', 'academy', 'recruitment', 'seasonContinuity', 'squad', 'accounting', 'saveRegression'];
const unique = (rows, label) => { assert.equal(rows.length, 1, label); return rows[0]; };
const whole = n => Number.isInteger(n) && n >= 0;
const finite = n => typeof n === 'number' && Number.isFinite(n);

function scenario(rows, division, strategy, revision) {
  assert.ok(DIVISIONS.includes(division) && STRATEGIES.includes(strategy), 'invalid scenario');
  assert.match(revision, /^[0-9a-f]{40}$/i, 'missing revision identity');
  const r = unique(rows.filter(x => x.result), 'one simulation result').result;
  const bySeason = (key, season, predicate = () => true) =>
    unique(rows.filter(x => x[key] && x.season === season && predicate(x)), key + ' season ' + season);
  const a = SEASONS.map(s => bySeason('academyTransitionAudit', s));
  const n = SEASONS.map(s => bySeason('recruitmentOutcome', s));
  const t = SEASONS.map(s => bySeason('retirementAudit', s, x => x.week === 22));
  const p = SEASONS.map(s => bySeason('rosterAudit', s, x => x.phase === 'after-fill'));
  const save = unique(rows.filter(x => x.regression === 'browser-save-history-backup-restore-reset'), 'one browser regression');
  const checks = {
    identity: r.seed === SEED && r.strategy === strategy && r.stadiumPolicy === 'legacy' &&
      typeof r.club === 'string' && !!r.club && typeof r.division === 'string' && !!r.division &&
      [...a, ...n, ...t].every(x => x.division === division && x.strategy === strategy && x.club === r.club) &&
      p.every(x => x.strategy === strategy && x.club === r.club),
    career: r.status === 'partial' && r.season === 7 && r.weeks === 132 && r.actualPlayedWeeks === 132 &&
      Array.isArray(r.leaguePath) && r.leaguePath.length === 6 && r.leaguePath.every((x,i) => x.season === i + 1),
    retirement: t.every(x => [x.before,x.after,x.retired].every(whole) && x.before-x.after===x.retired),
    academy: a.every(x => [x.before,x.after,x.signed].every(whole) && x.after-x.before===x.signed),
    recruitment: n.every(x => [x.before,x.after,x.affordableAfter].every(whole) &&
      x.after>=11 && x.after>=x.before && [x.cashBefore,x.cashAfter].every(finite) &&
      x.cashAfter<=x.cashBefore && (x.after===x.before || x.cashAfter<x.cashBefore)),
    seasonContinuity: a.every((x,i) => x.after===n[i].before && (i===0 || x.before===t[i-1].after)),
    // P10 intentionally retains the full-XI recruitment quality benchmark in addition to true kickoff validity.
    squad: validContract(r.finalMatchContract) && validCareerEvidence(r) && whole(r.finalMatchSquad) && r.finalMatchSquad>=11 && !rows.some(x => x.rosterBlock) &&
      p.every((x,i) => x.squadSize===n[i].after && POSITION.every(k => whole(x.squadByPosition?.[k])) &&
        POSITION.reduce((sum,k) => sum+x.squadByPosition[k],0)===x.squadSize),
    accounting: ['cash','minCash','maxDebt','finalDebt','equity','loanTotal','interest','operating','transactions'].every(k => finite(r[k])) &&
      r.finalDebt>=0 && r.maxDebt>=r.finalDebt && r.transactions>0 &&
      Array.isArray(r.economicCheckpoints) && [1,5].every(s => r.economicCheckpoints.some(x=>x.season===s && [x.cash,x.debt,x.equity].every(finite))),
    saveRegression: save.status==='passed' && r.quotaRejectedWrites===0 && r.primaryQuotaFailures===0
  };
  return {version:'AP3-P10-final-v1', revision, seed:SEED, division, divisionName:r.division, strategy, club:r.club,
    status:Object.values(checks).every(Boolean)?'PASS':'FAIL', checks, weeks:r.weeks,
    // Shortage after season five is a real interaction case, not an automatic failure.
    shortageRecovery:t[4].after<11 && a[5].before===t[4].after && a[5].after===n[5].before && n[5].after>=11,
    boundaries:SEASONS.map((season,i)=>({season,academy:a[i],recruitment:n[i],retirement:t[i],squad:p[i].squadByPosition})),
    economy:{cash:r.cash, minCash:r.minCash, finalDebt:r.finalDebt, equity:r.equity}};
}
function aggregate(reports, revision) {
  const identities = reports.map(x=>divisionStrategy(x));
  const expected = DIVISIONS.flatMap(d=>STRATEGIES.map(s=>d+':'+s));
  const matched = DIVISIONS.map(d=>reports.filter(x=>x.division===d));
  const checks = {
    exactMatrix: identities.length===12 && new Set(identities).size===12 && expected.every(x=>identities.includes(x)),
    revisionSeed: /^[0-9a-f]{40}$/i.test(revision) && reports.every(x=>x.version==='AP3-P10-final-v1' && x.revision===revision && x.seed===SEED),
    everyScenario: reports.every(x=>x.status==='PASS' && x.weeks===132 &&
      REQUIRED.every(k=>x.checks?.[k]===true) && Object.keys(x.checks||{}).length===REQUIRED.length),
    matchedComparisons: matched.every(group=>group.length===3 && group.every(x=>x.club===group[0].club && x.divisionName===group[0].divisionName)) &&
      new Set(reports.map(x=>x.club)).size===4 && new Set(reports.map(x=>x.divisionName)).size===4,
    demonstratedRecovery: reports.some(x=>x.shortageRecovery===true)
  };
  return {test:'P10', version:'AP3-P10-final-v1', revision, seed:SEED, required:12, received:reports.length,
    passed:reports.filter(x=>x.status==='PASS').length, checks,
    status:Object.values(checks).every(Boolean)?'PASS':'FAIL',
    scope:'Six-season technical interaction and comparison; not H1 quota stress or economic-policy acceptance',
    scenarios:reports};
}
const divisionStrategy=x=>x.division+':'+x.strategy;
function selfTest(){
  const rev='a'.repeat(40);
  const data=DIVISIONS.flatMap(d=>STRATEGIES.map(s=>({version:'AP3-P10-final-v1',revision:rev,seed:SEED,division:d,divisionName:'division'+d,strategy:s,club:'club'+d,status:'PASS',weeks:132,checks:Object.fromEntries(REQUIRED.map(k=>[k,true])),shortageRecovery:d===0&&s==='cautious'})));
  assert.equal(aggregate(data,rev).status,'PASS');
  assert.equal(aggregate(data.slice(1),rev).status,'FAIL');
  assert.equal(aggregate([data[0],...data.slice(0,-1)],rev).status,'FAIL');
  assert.equal(aggregate(data.map((x,i)=>i===0?{...x,revision:'b'.repeat(40)}:x),rev).status,'FAIL');
  assert.equal(aggregate(data.map((x,i)=>i===0?{...x,status:'FAIL'}:x),rev).status,'FAIL');
  assert.equal(aggregate(data.map(x=>({...x,shortageRecovery:false})),rev).status,'FAIL');
  assert.throws(()=>scenario([],0,'cautious',rev));
  console.log('P10 synthetic gate: positive and negative controls PASS');
}
try {
  const [mode,...args] = process.argv.slice(2);
  if(mode==='--self-test') selfTest();
  else if(mode==='scenario'){
    assert.equal(args.length,4,'scenario usage: log division strategy output');
    const [log,d,strategy,output]=args;
    const rows=fs.readFileSync(log,'utf8').split(/\r?\n/).flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
    const report=scenario(rows,Number(d),strategy,process.env.GITHUB_SHA||'');
    fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({division:report.division,strategy,status:report.status,checks:report.checks,shortageRecovery:report.shortageRecovery}));
    if(report.status!=='PASS') process.exitCode=1;
  } else if(mode==='aggregate'){
    const report=aggregate(args.map(file=>JSON.parse(fs.readFileSync(file,'utf8'))),process.env.GITHUB_SHA||'');
    fs.writeFileSync('ap3-p10-final-report.json',JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({test:report.test,status:report.status,required:report.required,passed:report.passed,checks:report.checks}));
    if(report.status!=='PASS') process.exitCode=1;
  } else throw Error('unknown mode');
} catch(error){console.error('P10 TEST_ERROR:',error.message);process.exitCode=2;}
