#!/usr/bin/env node
// Diagnostic-only M1/T1-T4: no game rules or manager decisions are changed.
// T1/T2/T3 expose separate hypotheses; T4 applies the existing R3 classifier.
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const [phase,file,seasonsArg,exitArg]=process.argv.slice(2);
const seasons=Number(seasonsArg),simulationExit=Number(exitArg);
if(!['M1','T1','T2','T3','T4'].includes(phase)||![5,10,20].includes(seasons)||!file||!Number.isInteger(simulationExit))process.exit(2);
const lines=fs.readFileSync(file,'utf8').split(/\r?\n/);
const records=[];
for(const line of lines){const p=line.indexOf('{');if(p<0)continue;try{records.push(JSON.parse(line.slice(p)));}catch{}}
const results=records.filter(r=>r.result).map(r=>r.result);
const r=results[0]||{};
const blocks=records.filter(x=>x.rosterBlock===true);
const economic=records.filter(x=>x.economicDiagnosis===true);
const checkpoints=r.economicCheckpoints||[];
const cash=typeof r.cash==='number'?r.cash:null;
const squad=typeof r.players==='number'?r.players:null;
const report={
 phase,requestedSeasons:seasons,simulationExit,resultCount:results.length,
 status:r.status||null,finalSeason:r.season??null,cash,squad,
 rosterBlocks:blocks.length,firstRosterBlock:blocks[0]||null,
 negativeCash:cash!==null&&cash<0,
 belowPlayableEleven:squad!==null&&squad<11,
 checkpoints:checkpoints.map(c=>({season:c.season,cash:c.cash,debt:c.debt,squadSize:c.squadSize,weeklyRecurringIncome:c.weeklyRecurringIncome,weeklyRecurringExpenses:c.weeklyRecurringExpenses,marketAffordable:c.marketAffordable,missingLineupPositions:c.missingLineupPositions})),
 economicDiagnostics:economic.slice(-3),
 interpretation:phase==='M1'?'baseline timeline and root-cause evidence':phase==='T1'?'R1 economy only':phase==='T2'?'R2 roster only':phase==='T3'?'R1 and R2 joint evidence':'R1/R2 plus revised R3 acceptance'
};
console.log('AP3_INTERMEDIATE_REPORT '+JSON.stringify(report));
if(simulationExit!==0||results.length!==1){console.error('DIAGNOSTIC INVALID: simulator error or missing/duplicate result');process.exit(1);}
if(phase==='T4'){
 const check=spawnSync(process.execPath,['scripts/ap3-r3-audit-classifier.cjs',file,String(seasons)],{encoding:'utf8'});
 process.stdout.write(check.stdout||'');process.stderr.write(check.stderr||'');
 process.exit(check.status===0?0:1);
}
// M1-T3 are diagnostic, not pass/fail judgements on economic health.
// Emit warnings to avoid confusing an executable simulation with a healthy career.
if(['T1','T3'].includes(phase)&&report.negativeCash)console.log('R1 WARNING: negative liquidity; investigate sustainability');
if(['T2','T3'].includes(phase)&&(blocks.length||report.belowPlayableEleven))console.log('R2 WARNING: insufficient squad or blocked career');
console.log('DIAGNOSTIC COMPLETE: findings recorded, not certified healthy');
