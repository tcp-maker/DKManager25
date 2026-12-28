import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
export const manifest = JSON.parse(fs.readFileSync(new URL('./ap3-reference/ap3-material-manifest-v1.json', import.meta.url), 'utf8'));
const T=manifest.thresholds;
const incomeKeys=['income:sponsor','income:media_income','income:ticket_sales'];
const expenseKeys=['expense:wages','expense:coach_wages','expense:operations','expense:facility_maintenance','expense:academy'];
const otherKeys=['expense:cup_operations','income:cup_ticket_sales','income:cup_prize','income:player_sale','income:loan','expense:player_purchase','expense:stadium_upgrade','expense:facility_upgrade','expense:interest','expense:loan_repayment'];
const allKeys=new Set([...incomeKeys,...expenseKeys,...otherKeys]);
const nonnegInt=x=>Number.isSafeInteger(x)&&x>=0;
const record=(id,actual,min,max)=>({id,actual,min,max,status:Number.isFinite(actual)?(actual>=min&&actual<=max?'PASS':'FAIL'):'INCOMPLETE'});
export function balance(I,E) {
  return nonnegInt(I)&&nonnegInt(E)&&I+E>0&&Number.isSafeInteger(I+E)?(I-E)/(I+E):null;
}
export function annualAmounts(row) {
  if(!row||!row.byCategory||typeof row.byCategory!=='object'||Array.isArray(row.byCategory)) throw Error('missing categorized ledger');
  let ledgerNet=0;
  for(const [key,value] of Object.entries(row.byCategory)){
    if(!allKeys.has(key)||!nonnegInt(value))throw Error('unknown/invalid ledger category: '+key);
    ledgerNet+=key.startsWith('income:')?value:-value;
  }
  if(![row.openingCash,row.closingCash,row.cashDelta,row.ledgerNet,row.deltaVsSeasonLabel,row.debt,ledgerNet].every(Number.isSafeInteger)||row.debt<0)
    throw Error('invalid ledger cash/debt evidence');
  if(row.closingCash-row.openingCash!==row.cashDelta||ledgerNet!==row.ledgerNet||row.ledgerNet!==row.cashDelta||row.deltaVsSeasonLabel!==0)throw Error('ledger mismatch');
  const sum=keys=>keys.reduce((a,k)=>a+(row.byCategory[k]??0),0);
  const I=sum(incomeKeys),E=sum(expenseKeys),wages=sum(['expense:wages','expense:coach_wages']);
  if(row.week===22&&(I<=0||E<=0))throw Error('full-year ordinary income/expense missing');
  return {I,E,wages,ledgerNet,loan:sum(['income:loan']),principal:sum(['expense:loan_repayment'])};
}
export function economicWindow(rows,strategy,end,{requireAll=true}={}) {
  const relevant=rows.filter(r=>r.week===22&&r.season>end-T.B1.windowSeasons&&r.season<=end).sort((a,b)=>a.season-b.season);
  if(relevant.length!==T.B1.windowSeasons||relevant.some((r,i)=>r.season!==end-T.B1.windowSeasons+1+i)){
    if(requireAll) return {end,status:'INCOMPLETE',reason:'missing unique full-season ledger window'};
    return {end,status:'N/A',reason:'horizon ended before full window'};
  }
  const yearly=relevant.map(annualAmounts);
  const I=yearly.reduce((n,r)=>n+r.I,0),E=yearly.reduce((n,r)=>n+r.E,0),wages=yearly.reduce((n,r)=>n+r.wages,0);
  const B=balance(I,E), reserve=yearly.at(-1).E>0?relevant.at(-1).closingCash/yearly.at(-1).E:null;
  const prudent=T.B1[strategy];
  return {end,I,E,weightBalance:B,ordinaryMargin:I>0?(I-E)/I:null,wageRatio:I>0?wages/I:null,reserve,netCash:relevant.at(-1).closingCash-relevant.at(-1).debt,
    B1:prudent?record('B1',B,prudent.min,prudent.max):{id:'B1',status:'N/A'},
    B2:prudent?record('B2',reserve,T.B2.minAnnualExpenseMultiple,T.B2.maxAnnualExpenseMultiple):{id:'B2',status:'N/A'},
    O:wages/I<T.O.wageRatioLow||wages/I>T.O.wageRatioHigh};
}
export function liquidity(r){
  const max=r?.liquidityDiagnostic?.maxConsecutiveNegative;
  const limit=r?.strategy==='aggressive'?T.B3.aggressiveMaxNegativeWeeks:T.B3.prudentMaxNegativeWeeks;
  return record('B3',nonnegInt(max)?max:null,0,limit);
}
export function payback(cost,annualNet,utilization){
  if(!nonnegInt(cost)||cost===0||!Number.isFinite(annualNet)||![0,0.25,0.5,1].includes(utilization))
    return {id:'B5',status:'INCOMPLETE'};
  const years=annualNet>0?cost/annualNet:null;
  if(utilization===0)return {id:'B5',years,annualNet,status:annualNet<=T.B5.noDemandMaxAnnualNet?'PASS':'FAIL'};
  if(utilization===0.25)return {id:'B5',years,annualNet,status:'OBSERVATION'};
  const bounds=utilization===1?T.B5.full:T.B5.half;
  return {...record('B5',years,bounds.min,bounds.max),years,annualNet,status:annualNet<=0?'FAIL':record('B5',years,bounds.min,bounds.max).status};
}
export function evaluateCareer(rows,{historical=false,expected}={}){
  const results=rows.filter(x=>x.result);
  if(results.length!==1)throw Error('expected exactly one final result');
  const r=results[0].result;
  if(!historical&&!expected)throw Error('new independent evaluation requires expected manifest identity');
  if(expected){
    const matrices=manifest.plannedMatrices;
    const valid=expected.stadiumPolicy==='legacy'
      ? matrices.economy.divisions.includes(expected.division)&&matrices.economy.strategies.includes(expected.strategy)&&matrices.economy.seeds.includes(expected.seed)
      : matrices.stadium.divisions.includes(expected.division)&&expected.strategy===matrices.stadium.strategy&&matrices.stadium.policies.includes(expected.stadiumPolicy)&&matrices.stadium.seeds.includes(expected.seed);
    if(!valid)throw Error('not a frozen new material scenario');
    const divisionNames=['Superliga','1. division','2. division','3. division'];
    if(r.division!==divisionNames[expected.division]||r.seed!==expected.seed||r.strategy!==expected.strategy||r.stadiumPolicy!==expected.stadiumPolicy)
      throw Error('scenario identity mismatch');
  }
  if(!['cautious','balanced','aggressive','balancedYouth'].includes(r.strategy))throw Error('unknown strategy');
  if(r.r2Recruitment!=='position'||r.recoveryMode!=='reference')throw Error('incorrect test-manager variant');
  if(!nonnegInt(r.weeks)||r.weeks>440||!['complete','bankrupt'].includes(r.status))throw Error('invalid career status');
  if(r.status==='complete'&&(r.weeks!==440||r.season!==20))throw Error('complete career lacks 20 seasons');
  if(r.status==='bankrupt'){
    const assets=r.equity-r.cash+r.finalDebt+Math.max(r.cash,0);
    if(r.liquidityDiagnostic?.bankruptcyWeeks!==1||![r.equity,r.cash,r.finalDebt,assets].every(Number.isSafeInteger)||assets<0||r.equity>=0||r.equity>Math.floor(-0.5*assets))
      throw Error('missing or inconsistent bankruptcy threshold evidence');
  }
  const rb=r.r2Balance;
  if(rows.some(x=>x.rosterBlock===true)||!rb||rb.leagueKickoffs!==r.weeks||!Number.isInteger(rb.minimumStarters)||rb.minimumStarters<4||rb.minimumStarters>11)throw Error('R2 tactical coverage missing');
  const s=rows.filter(x=>x.storageRecovery===true);
  if(s.length!==1||!s[0].independentMemoryReference||!s[0].activeSaveReadable||!nonnegInt(s[0].committedSavePoints)||s[0].committedSavePoints===0||s[0].committedSavePoints!==s[0].verifiedCommittedSavePoints||s[0].committedSavePoints!==s[0].primaryWriteCompletions)throw Error('R1 independent storage evidence missing');
  const b=rows.filter(x=>x.regression==='browser-save-history-backup-restore-reset');
  if(b.length!==1||b[0].status!=='passed')throw Error('browser regression missing');
  const ledgers=rows.filter(x=>x.kind==='AP3-season-ledger-v1').sort((a,b)=>a.season-b.season);
  if(ledgers.length!==Math.ceil(r.weeks/22)||ledgers.some((l,i)=>l.season!==i+1||!Number.isInteger(l.week)||l.week<1||l.week>22||
     (i<ledgers.length-1&&l.week!==22)||(i>0&&l.openingCash!==ledgers[i-1].closingCash)))throw Error('missing/duplicate/discontinuous annual ledger');
  if(ledgers.filter(l=>l.week===22).length!==Math.floor(r.weeks/22)||ledgers.at(-1)?.closingCash!==r.cash)throw Error('ledger horizon/terminal cash mismatch');
  const annual=ledgers.map(annualAmounts);
  if(annual.reduce((n,a)=>n+a.loan-a.principal,0)!==r.finalDebt)throw Error('principal/debt mismatch');
  const prudent=['cautious','balanced'].includes(r.strategy);
  const windows=T.B1.checkpoints.map(end=>economicWindow(ledgers,r.strategy,end,{requireAll:prudent}));
  if(r.stadiumPolicy!=='legacy'&&(!historical||r.strategy==='balanced')&&(r.status!=='complete'||r.primaryQuotaFailures!==0||r.quotaRejectedWrites!==0))
    throw Error('mandatory stadium horizon or strict storage requirement failed');
  const B2Career={id:'B2-career',status:prudent?(r.status==='complete'?'PASS':'FAIL'):'N/A'};
  const B3=liquidity(r);
  const checks=[B2Career,B3,...windows.flatMap(w=>w.status==='INCOMPLETE'?[{id:'B1/B2-'+w.end,status:'INCOMPLETE'}]:[w.B1,w.B2].filter(Boolean))];
  const status=checks.some(x=>x.status==='FAIL')?'FAIL':checks.some(x=>x.status==='INCOMPLETE')?'INCOMPLETE':'PASS';
  return {kind:'AP3-material-career-v1',mode:historical?'HISTORICAL_DIAGNOSTIC':'NEW_EVALUATION',status,seed:r.seed,club:r.club,division:r.division,strategy:r.strategy,stadiumPolicy:r.stadiumPolicy,outcome:r.status,
    B2Career,B3,windows,checks,technicalEvidence:'present',negativeWithoutLoan:r.liquidityDiagnostic?.negativeWithoutLoan,naturalCoverage:rb.naturalGapWeeks===undefined?null:1-rb.naturalGapWeeks/Math.max(1,r.weeks)};
}
export function parseRows(text){
  return text.split(/\r?\n/).flatMap(l=>{try{return [JSON.parse(l)]}catch{return []}});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [file,mode,...args]=process.argv.slice(2);
  if(!file||!['historical','new'].includes(mode))throw Error('usage: log historical | log new division strategy seed stadiumPolicy');
  const expected=mode==='new'?{division:Number(args[0]),strategy:args[1],seed:args[2],stadiumPolicy:args[3]}:undefined;
  const result=evaluateCareer(parseRows(fs.readFileSync(file,'utf8')),{historical:mode==='historical',expected});
  console.log(JSON.stringify(result));
  if(mode==='new'&&result.status!=='PASS')process.exitCode=1;
}
