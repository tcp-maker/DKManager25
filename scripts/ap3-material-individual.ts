import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LEAGUES } from '../src/data/leagues';
import { getTeamSquad, selectMatchSquad } from '../src/data/players';
import { projectAiSquad, hasAiNaturalXI } from '../src/lib/aiSquadDevelopment';
import { createNewClubGameState } from '../src/context/GameContext';
import { getWeekForecast } from '../src/lib/economyPreview';
import { calculateWeeklySponsorIncome, calculateWeeklyMediaIncome, calculateTicketRevenue, calculateStadiumChange, getStartingStadiumCapacity, type MatchEconomyResult } from '../src/lib/economy';
import { manifest, payback } from './ap3-candidate-material-metrics.mjs';

const mode=process.argv[2];
const R=['none','loss','draw','win'] as const;
const checks: {id:string,status:'PASS'|'FAIL',detail:string}[]=[];
const observed: unknown[]=[];
function check(id:string,fn:()=>void){
 try{fn();checks.push({id,status:'PASS',detail:''});}
 catch(e){checks.push({id,status:'FAIL',detail:String(e)});}
}
const clubs=LEAGUES.map(l=>({...l.teams[0],baseRating:60}));
// Explicit AP3 provisional source profile, not a change to the frozen B thresholds.
const sourceProfile=[{sponsor:55000,media:90000},{sponsor:40000,media:80000},{sponsor:35000,media:70000},{sponsor:28000,media:60000}];
const rawBonus={none:0,loss:2000,draw:12000,win:30000};
const sponsor=(club:typeof clubs[number],fan:number,mood:number,cap:number,r:MatchEconomyResult)=>calculateWeeklySponsorIncome(club,fan,mood,cap,r);
if(mode==='commercial'){
  for(const [d,club] of clubs.entries()){
    for(const fans of [0,2000,2500,3000,4000])for(const result of R)check('I-U2.1-D'+d+'-F'+fans+'-'+result,()=>{
      const expected=Math.round((sourceProfile[d].sponsor+60*850+Math.min(fans,3000)*12+50*480+rawBonus[result])/1000)*1000;
      assert.equal(sponsor(club,fans,50,3000,result),expected);
      assert.ok(sponsor(club,fans,60,3000,result)>=expected);
      assert.ok(sponsor(club,fans+100,50,3000,result)>=expected);
      assert.ok(sponsor(club,fans,50,3500,result)>=expected);
      assert.equal(calculateWeeklyMediaIncome(club),sourceProfile[d].media);
    });
    check('I-U2.1-direction-D'+d,()=>{
      const vals=R.map(r=>sponsor(club,3000,50,3000,r));assert.ok(vals.every((v,i)=>i===0||v>=vals[i-1]));
    });
    const base=sponsor(club,0,0,3000,'none')-60*850;
    const media=calculateWeeklyMediaIncome(club);
    const monotoneBase=d===3?Math.min(base,sourceProfile[2].sponsor):base;
    const monotoneMedia=d===3?Math.min(media,sourceProfile[2].media):media;
    observed.push({division:d,base,media,diagnosticMonotone:{sponsor:monotoneBase,media:monotoneMedia},
      existingEquivalentSeparateSupport:{sponsor:base-monotoneBase,media:media-monotoneMedia,totalAnnual:22*(base-monotoneBase+media-monotoneMedia)},
      note:'provisional graduated source profile; arithmetic comparison only; no final approval of rates, no native policy change'});
  }
}else if(mode==='ai'){
  const teams=LEAGUES.flatMap(l=>l.teams);
  check('I-U1.2-all-48-clubs',()=>assert.equal(teams.length,48));
  for(const team of teams){
    const roster=getTeamSquad(team);
    for(const season of [1,5,10,20])for(const week of [1,22])check('I-U1.2-'+team.id+'-S'+season+'W'+week,()=>{
      const proj=projectAiSquad(roster,season,week,team.id,team.baseRating,new Set());
      const starters=selectMatchSquad(proj);
      assert.ok(proj.length>=14,'AI projected canonical squad below 14');
      assert.equal(new Set(proj.map(p=>p.id)).size,proj.length);
      assert.equal(starters.length,11);
      assert.equal(new Set(starters.map(p=>p.id)).size,11);
      assert.ok(hasAiNaturalXI(starters),'AI starting XI must cover real natural positions');
      assert.ok(starters.every(p=>proj.some(q=>q.id===p.id)));
    });
  }
  observed.push({scope:'canonical projected AI squads; relocated-player/transfer-adjusted match state not proven by this fixture'});
}else if(mode==='stadium'){
  const steps=[500,1000,1500,2000,2500];
  const annual=(club:typeof clubs[number],fans:number,cap:number)=>{
    const sponsorIncome=22*sponsor(club,fans,50,cap,'none');
    const tickets=11*calculateTicketRevenue(fans,cap);
    const initial=createNewClubGameState(club);
    const home=getWeekForecast(initial,{fanCount:fans,stadiumCapacity:cap,fanMood:50,matchResult:'none',isHome:true,cupRecord:undefined});
    const away=getWeekForecast(initial,{fanCount:fans,stadiumCapacity:cap,fanMood:50,matchResult:'none',isHome:false,cupRecord:undefined});
    const expenses=11*(home.operationsCost+away.operationsCost);
    return {sponsorIncome,tickets,expenses,net:sponsorIncome+tickets-expenses};
  };
  for(const [d,club] of clubs.entries()){
    check('A4-start-D'+d,()=>assert.equal(getStartingStadiumCapacity(club.league),[3000,1800,1000,500][d]));
    check('A4-min-D'+d,()=>assert.equal(calculateStadiumChange(500,'reduce',500),null));
    for(const seats of steps) {
      for(const frac of [0,.25,.5,1]){
        const cap=2000,next=cap+seats,fans=cap+frac*seats;
        const id='B5-D'+d+'-expand-'+seats+'-F'+frac;
        check('A4-'+id,()=>{
          const p=calculateStadiumChange(cap,'expand',seats);
          assert.equal(p?.nextCapacity,next);assert.equal(p?.cost,seats*1000);
          const before=annual(club,fans,cap),after=annual(club,fans,next);
          assert.equal(after.tickets-before.tickets,Math.min(fans-cap,seats)*150*11);
          assert.ok(after.expenses>=before.expenses);
          assert.ok(after.sponsorIncome>=before.sponsorIncome);
          assert.equal(calculateWeeklyMediaIncome(club),sourceProfile[d].media);
        });
        const p=calculateStadiumChange(cap,'expand',seats);
        const before=annual(club,fans,cap),after=annual(club,fans,next);
        const verdict=payback(p?.cost,after.net-before.net,frac);
        observed.push({...verdict,id,d,seats,frac,fans,before,after,investment:p?.cost});
      }
      const cap=5000,next=cap-seats;
      for(const fans of [next,cap]){
        check('A4-reduction-D'+d+'-'+seats+'-fans'+fans,()=>{
          const p=calculateStadiumChange(cap,'reduce',seats);
          assert.equal(p?.nextCapacity,next);assert.equal(p?.cost,seats*100);
          const before=annual(club,fans,cap),after=annual(club,fans,next);
          const net=after.net-before.net;
          assert.ok(fans===next?net>0:net<0);
          observed.push({id:'reduction',d,seats,fans,before,after,net,constructionCost:p?.cost,payback:net>0?p!.cost/net:null,classification:'OBSERVATION'});
        });
      }
    }
  }
}else throw Error('mode commercial | ai | stadium');
const material=mode==='stadium'?observed.filter((x:any)=>x.id?.startsWith('B5-D')&&x.status!=='OBSERVATION') as any[]:[];
const counts=(arr:{status:string}[])=>arr.reduce((a,x)=>(a[x.status]=(a[x.status]??0)+1,a),{} as Record<string,number>);
const expectedTechnical={commercial:84,ai:385,stadium:128}[mode];
const expectedMaterial=mode==='stadium'?60:0;
const technicalOk=checks.length===expectedTechnical&&checks.every(x=>x.status==='PASS');
const materialComplete=material.length===expectedMaterial&&material.every(x=>['PASS','FAIL'].includes(x.status));
const materialOk=materialComplete&&material.every(x=>x.status==='PASS');
const report={kind:'AP3-individual-source-v1',mode,technical:counts(checks),material:counts(material),expectedTechnical,expectedMaterial,technicalOk,materialComplete,materialOk,checks,observed};
const output=process.argv[3]??('individual-'+mode+'.json');
fs.writeFileSync(output,JSON.stringify(report,null,2),{flag:'wx'});
console.log(JSON.stringify({kind:report.kind,mode,technical:report.technical,material:report.material,technicalOk,materialComplete,materialOk}));
if(!technicalOk||!materialComplete) process.exitCode=2;
else if(mode==='stadium'&&!materialOk)process.exitCode=1;
