import assert from 'node:assert/strict';
import { it } from 'node:test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createNewClubGameState, getCurrentFixture, getMatchTacticalSetup, getStartingBudget, getUpcomingCupFixture, type GameState } from '../context/GameContext';
import { LEAGUES, getSeasonFixtures, simulateDetailedMatch, type ScheduledMatch } from './leagues';
import { getTableZone } from './promotion';
import { calculateSquadStrength } from './players';
import { calculateClubSolvency, calculateLoanOffer, calculateSquadValue, calculateSquadWageBill } from '../lib/economy';
import { getAccountingEntries, getArchivedTransactionCount } from '../lib/economyHistory';
import { getWeekForecast } from '../lib/economyPreview';
import { recommendLineup } from '../lib/formations';
import { getAcademyWeeklyCost, ACADEMY_RULES, RETIREMENT_AGE, type AcademyLevel } from '../lib/academyRules';
import { getAcademySaleWeeksRemaining } from '../lib/academy';
import { getCareerSummary, isCareerComplete, isGameOver } from '../lib/career';
import { MIN_MATCH_SQUAD_SIZE } from '../types/squads';
import type { Player, PlayerPosition } from '../types/player';
import { withAp2Harness } from './ap2Harness';

const strategies = [
  {name:'forsigtig',reserve:.42,reserveMin:500_000,academy:1,coach:0,target:[1,4,4,2],loanFraction:0,stressWeeks:8},
  {name:'balanceret',reserve:.28,reserveMin:350_000,academy:2,coach:1,target:[2,5,4,3],loanFraction:.15,stressWeeks:5},
  {name:'aggressiv',reserve:.12,reserveMin:150_000,academy:4,coach:3,target:[2,5,5,3],loanFraction:.35,stressWeeks:2},
] as const;
const seeds=[101,202,303,404,505] as const;
const positions:readonly PlayerPosition[]=['GK','DF','MF','FW'];
const starters=[1,4,4,2];
const index=Number(process.env.AP2_CAREER_INDEX ?? 'NaN');
const directory=process.env.AP2_RAW_DIR??'ap2-raw';
const cost=(p:Player)=>p.askingPrice??p.value;
const rank=(p:Player,strategy:number)=>strategy===0
  ? -(cost(p)+22*p.salary)
  : strategy===1 ? p.asi/Math.max(1,cost(p)+22*p.salary) : p.asi;
const allPlayers=(s:GameState)=>({...s.transferMarket,...s.squad.players});
const positionCount=(s:GameState,p:PlayerPosition)=>Object.values(s.squad.players).filter(x=>x.position===p).length;
const ordered=(players:Player[],strategy:number)=>players.sort((a,b)=>rank(b,strategy)-rank(a,strategy)||a.age-b.age||a.id.localeCompare(b.id));
const snapshot=(s:GameState)=>({cash:s.budget,debt:s.economy.debt,stadiumValue:s.economy.stadiumBookValue,squadValue:calculateSquadValue(s.squad.players),
  wages:calculateSquadWageBill(s.squad.players),club:s.selectedClub?.id,league:s.selectedClub?.league,season:s.season,week:s.week,
  bankrupt:s.economy.isBankrupt,transactionSequence:s.economy.transactionSequence,leagueMatches:s.leagueMatches.length,
  archives:s.seasonHistory.length,academy:s.academy.level,coach:s.coachLevel,lineup:s.startingLineup,
  marketCount:Object.keys(s.transferMarket).length,players:Object.values(s.squad.players).sort((a,b)=>a.id.localeCompare(b.id)).map(p=>({id:p.id,age:p.age,position:p.position,asi:p.asi,value:p.value,salary:p.salary})),
  strength:calculateSquadStrength(Object.values(s.squad.players)).overall});

it('AP2.3/AP2.4: natural-start seeded career; accounting, season, transfer, academy, save continuity', {timeout:1_200_000},()=>{
  assert.ok(Number.isInteger(index)&&index>=0&&index<60,'AP2_CAREER_INDEX must be 0..59');
  const division=Math.floor(index/15), strategyIndex=Math.floor(index%15/5), seedIndex=index%5;
  const seed=seeds[seedIndex], strategy=strategies[strategyIndex], club=LEAGUES[division].teams[seedIndex];
  const result={index,division:LEAGUES[division].name,strategy:strategy.name,seed,club:club.id,commit:process.env.GITHUB_SHA??'local',
    plannedWeeks:440,weeks:0,status:'ERROR',terminal:'not_started',error:'',startCash:getStartingBudget(club.league)};
  mkdirSync(directory,{recursive:true});
  const raw=join(directory,`career-${index}.jsonl`);
  const summary=join(directory,`career-${index}-summary.json`);
  writeFileSync(raw,'');
  const emit=(value:unknown)=>appendFileSync(raw,JSON.stringify(value)+'\n');
  emit({type:'scenario',...result,configuration:strategy,seedIndex,startingClub:club.name});
  try {
    withAp2Harness(seed,h=>{
      const read=h.read;
      h.mount(createNewClubGameState(club)); h.actions().selectClub(club);
      let current=read();
      assert.equal(current.budget,result.startCash);
      assert.equal(Object.keys(current.squad.players).length,0);
      assert.equal(current.economy.debt,0);
      writeFileSync(join(directory,`career-${index}-initial.json`),JSON.stringify(current));
      const canonicalClubs=LEAGUES.flatMap(l=>l.teams.map(t=>t.id)).sort();
      const initialReserve=Math.round(result.startCash*strategy.reserve);
      const signNeeded=(position:PlayerPosition)=>{
        const choice=ordered(read().academy.candidates.map(c=>c.player).filter(p=>p.position===position),strategyIndex)[0];
        if(!choice)return false;
        const before=read();
        const error=h.actions().signAcademyPlayer(choice.id);
        if(error)return false;
        const after=read();
        assert.ok(after.squad.players[choice.id]&&!after.academy.candidates.some(c=>c.player.id===choice.id));
        assert.equal(after.budget,before.budget,'academy signing charges unexpected cash');
        emit({type:'academy_sign',season:before.season,week:before.week,player:choice});
        return true;
      };
      const buy=(position:PlayerPosition,maximum:number,required:boolean)=>{
        const before=read();
        const available=Object.values(before.transferMarket).filter(p=>p.position===position&&p.age<RETIREMENT_AGE&&cost(p)<=Math.max(0,maximum));
        let p=ordered(available,strategyIndex)[0];
        // Critical positions may spend more than their planned share, but never exceed actual cash.
        if(!p&&required) p=Object.values(before.transferMarket).filter(x=>x.position===position&&x.age<RETIREMENT_AGE&&cost(x)<=before.budget)
          .sort((a,b)=>cost(a)-cost(b)||a.id.localeCompare(b.id))[0];
        if(!p)return false;
        assert.equal(h.actions().addPlayer(p),true,'legal purchase rejected');
        const after=read();
        assert.equal(after.budget,before.budget-cost(p));
        assert.ok(after.squad.players[p.id]&&!after.transferMarket[p.id]);
        emit({type:'buy',season:before.season,week:before.week,player:p,price:cost(p)});
        return true;
      };
      const manage=()=>{
        let s=read();
        if(isGameOver(s))return;
        const reserve=s.season===1&&s.week===1?initialReserve:Math.max(strategy.reserveMin,Math.round(calculateSquadWageBill(s.squad.players)*strategy.stressWeeks));
        const severe=s.budget<reserve&&getWeekForecast(s).averageWeekNet<0;
        // Adapt spending to liquidity, without adding money or modifying player skills/wages.
        const level:AcademyLevel=severe?0:strategy.academy;
        const coach=severe?0:strategy.coach;
        if(s.academy.level!==level)assert.equal(h.actions().setAcademyLevel(level),null);
        if(s.coachLevel!==coach)assert.equal(h.actions().setCoachLevel(coach),null);
        s=read();
        if(severe) {
          // Sell surplus only; keep position coverage for the registered formation.
          const surplus=Object.values(s.squad.players).filter(p=>positionCount(s,p.position)>starters[positions.indexOf(p.position)]&&
            getAcademySaleWeeksRemaining(s.academy,p.id,s.season,s.week)===0).sort((a,b)=>b.salary-a.salary||a.id.localeCompare(b.id));
          const p=surplus[0]; if(p){
            const before=read();assert.equal(h.actions().sellPlayer(p.id),true);const after=read();
            assert.equal(after.budget,before.budget+p.value);assert.ok(!after.squad.players[p.id]&&after.transferMarket[p.id]);
            emit({type:'sell',season:before.season,week:before.week,player:p,price:p.value});
          }
        }
        s=read();
        // One deliberate financing decision per season for strategies that permit debt.
        if(strategy.loanFraction>0&&s.week===1&&s.budget<reserve) {
          const offer=calculateLoanOffer({cash:s.budget,debt:s.economy.debt,stadiumBookValue:s.economy.stadiumBookValue,squadValue:calculateSquadValue(s.squad.players)});
          const amount=Math.floor(offer.amount*strategy.loanFraction);
          if(amount>0){assert.equal(h.actions().takeLoan(amount),null);const after=read();
            assert.equal(after.budget,s.budget+amount);assert.equal(after.economy.debt,s.economy.debt+amount);
            assert.ok(after.economy.debt<=offer.maxDebt);assert.notEqual(h.actions().takeLoan(1),null);
            emit({type:'loan',season:s.season,week:s.week,amount,maxDebt:offer.maxDebt});}
        }
        for(const [targets,required] of [[starters,true],[strategy.target,false]] as const) {
          for(const [i,p] of positions.entries()){
            while(positionCount(read(),p)<targets[i]){
              if(signNeeded(p))continue;
              const st=read();
              const missing=positions.reduce((n,pos,j)=>n+Math.max(0,targets[j]-positionCount(st,pos)),0);
              const budget=Math.floor(Math.max(0,st.budget-reserve)/Math.max(1,missing));
              if(!buy(p,budget,required))break;
            }
          }
        }
        s=read();
        h.actions().setStartingLineup(recommendLineup(Object.values(s.squad.players),s.formation));
      };
      const play=(fixture:ScheduledMatch)=>{
        const s=read();
        const lineup=s.startingLineup.filter(Boolean);
        if(lineup.length<MIN_MATCH_SQUAD_SIZE){emit({type:'blocked_lineup',state:snapshot(s)});writeFileSync(join(directory,`career-${index}-blocked.json`),JSON.stringify(s));}
        assert.ok(lineup.length>=MIN_MATCH_SQUAD_SIZE,'strategy could not field legal lineup');
        assert.equal(new Set(lineup).size,lineup.length);
        const setup=getMatchTacticalSetup(s,fixture);assert.ok(setup);
        const score=simulateDetailedMatch(setup.homeRating,setup.awayRating,fixture.isHome?s.selectedClub!.name:fixture.opponent,
          fixture.isHome?fixture.opponent:s.selectedClub!.name,Math.random,setup.modifiers);
        h.actions().recordMatchResult(fixture,fixture.isHome?score.homeGoals:score.awayGoals,
          fixture.isHome?score.awayGoals:score.homeGoals,score.details);
        return {id:fixture.id,isHome:fixture.isHome,homeGoals:score.homeGoals,awayGoals:score.awayGoals,probabilities:setup.probabilities};
      };
      for(let elapsed=0;elapsed<440&&!isGameOver(current);elapsed++){
        const s0=current, season=s0.season, week=s0.week, key=`${season}-${week}`;
        manage(); current=read();
        if(isGameOver(current))break;
        const league=getCurrentFixture(current); assert.ok(league,`missing fixture ${key}`);
        const leagueResult=play(league);
        const cup=getUpcomingCupFixture(read());const cupResult=cup?play(cup):null;
        const before=read(), forecast=getWeekForecast(before);
        const expectedBankruptcy=forecast.projectedSolvency.isBankrupt;
        const prePlayers=allPlayers(before);
        const preAccounts=before.economy.transactionSequence;
        assert.notEqual(h.actions().handleNextWeek(key),null,`settlement blocked ${key}`);
        current=read();
        // Emit raw observations BEFORE assertions so failure is diagnosable.
        const entries=getAccountingEntries(current.economy,season,week);
        emit({type:'week',key,opening:snapshot(s0),preSettlement:snapshot(before),closing:snapshot(current),
          leagueResult,cupResult,forecast,entries,academyCandidates:current.academy.candidates.map(c=>c.player),
          retired:current.academy.lastRetirement,archive:week===22?current.seasonHistory.at(-1):undefined});
        result.weeks++;
        assert.equal(current.budget,forecast.cashAfterSettlement,`forecast/cash ${key}`);
        assert.equal(current.economy.debt,before.economy.debt-forecast.principalRepayment);
        assert.equal(current.economy.lastProcessedWeekKey,key);
        assert.ok(current.economy.transactionSequence>preAccounts);
        assert.equal(current.economy.transactionSequence,getArchivedTransactionCount(current.economy.archivedWeeks)+current.economy.transactions.length);
        assert.equal(new Set(current.economy.transactions.map(t=>t.id)).size,current.economy.transactions.length);
        const amount=(category:string)=>entries.filter(t=>t.category===category).reduce((n,t)=>n+t.amount,0);
        const net=entries.reduce((n,t)=>n+(t.type==='income'?t.amount:-t.amount),0);
        assert.equal(s0.budget+net,current.budget,`opening/ledger/closing ${key}`);
        assert.equal(amount('interest'),forecast.interestCost);assert.equal(amount('loan_repayment'),forecast.principalRepayment);
        assert.equal(amount('academy'),getAcademyWeeklyCost(before.academy.level));
        assert.equal(current.economy.loanBalances.reduce((n,l)=>n+l.remaining,0),current.economy.debt);
        const postSolvency=calculateClubSolvency(current.budget,calculateSquadValue(current.squad.players),current.economy.stadiumBookValue,current.economy.debt);
        assert.equal(current.economy.isBankrupt,expectedBankruptcy||postSolvency.isBankrupt);
        const ids=[...Object.keys(current.squad.players),...Object.keys(current.transferMarket),...current.academy.candidates.map(c=>c.player.id)];
        assert.equal(new Set(ids).size,ids.length,'duplicate player identity');
        const postPlayers=allPlayers(current);
        if(!expectedBankruptcy){
          for(const [id,p] of Object.entries(prePlayers)){
            const aged=p.age+(week===22?1:0);
            if(week===22&&aged>=RETIREMENT_AGE){assert.ok(!postPlayers[id],`retirement not applied ${id}`);continue;}
            assert.ok(postPlayers[id],`player lost ${id}`);assert.equal(postPlayers[id].age,aged);
            assert.ok(Number.isFinite(postPlayers[id].value)&&postPlayers[id].value>=0);
            assert.ok(postPlayers[id].asi>=1&&postPlayers[id].asi<=100);
          }
          if(week===22){
            const retirees=Object.values(prePlayers).filter(p=>p.age+1>=RETIREMENT_AGE).length;
            assert.equal(Object.keys(postPlayers).length,Object.keys(prePlayers).length-(season===20?retirees:0));
          }
          if(before.academy.level>0&&before.academy.paidWeeks===21&&!(week===22&&season===20)){
            const effective=Math.floor((before.academy.levelSum+before.academy.level)/22);
            const rule=ACADEMY_RULES[effective];
            assert.equal(current.academy.candidates.length,rule.talents);
            assert.ok(current.academy.candidates.every(c=>c.player.asi>=rule.minAsi&&c.player.asi<=rule.maxAsi));
          }
        }
        assert.deepEqual(Object.values(current.leagueMembership).flat().sort(),canonicalClubs);
        assert.ok(Object.values(current.leagueMembership).every(ids=>ids.length===12));
        assert.equal(current.leagueMatches.filter(m=>m.isUserMatch).length,result.weeks);
        assert.equal(new Set(current.leagueMatches.map(m=>`${m.season}:${m.fixtureId}`)).size,current.leagueMatches.length);
        const unchanged=h.primary();assert.equal(h.actions().handleNextWeek(key),null);assert.equal(h.primary(),unchanged,'duplicate settlement mutated save');
        if(week===22){
          const archive=current.seasonHistory.at(-1);assert.ok(archive);
          assert.equal(archive.season,season);assert.equal(archive.matchesPlayed,22);
          assert.equal(archive.standings.length,12);assert.ok(archive.standings.every(t=>t.played===22&&t.points===3*t.won+t.drawn));
          assert.equal(current.seasonHistory.length,season);
          assert.equal(current.leagueMatches.filter(m=>m.season===season).length,132);
          const movement=getTableZone(archive.leagueName,archive.finalPosition!,12);
          const li=LEAGUES.findIndex(l=>l.name===archive.leagueName);
          assert.equal(archive.nextLeagueName,LEAGUES[li+(movement==='up'?-1:movement==='down'?1:0)].name);
          if(season<20&&!current.economy.isBankrupt){assert.equal(current.season,season+1);assert.equal(current.week,1);
            assert.equal(getSeasonFixtures(current.selectedClub,current.leagueMembership).length,22);}
        }
        if(week===22||current.economy.isBankrupt||elapsed===10){
          const original=snapshot(current);const reloaded=h.reload();
          assert.deepEqual(snapshot(reloaded),original,'save/reload changed career identity or balances');
          assert.deepEqual(JSON.parse(JSON.stringify(reloaded.leagueMatches)),current.leagueMatches);assert.deepEqual(JSON.parse(JSON.stringify(reloaded.seasonHistory)),current.seasonHistory);
          current=reloaded;
        }
      }
      result.terminal=current.economy.isBankrupt?'bankruptcy':isCareerComplete(current)?'completed':'blocked';
      assert.ok(isGameOver(current),'career neither completed nor legitimately bankrupt');
      if(!current.economy.isBankrupt){assert.equal(result.weeks,440);assert.equal(current.seasonHistory.length,20);}
      const terminal=h.primary();assert.equal(h.actions().handleNextWeek(),null);assert.notEqual(h.actions().takeLoan(1),null);
      assert.equal(h.primary(),terminal,'closed career allowed mutation');
      writeFileSync(join(directory,`career-${index}-final.json`),JSON.stringify(current));
      emit({type:'terminal',terminal:result.terminal,summary:getCareerSummary(current),state:snapshot(current)});
      result.status='PASS';
    });
  }catch(error){result.error=String(error);emit({type:'error',error:result.error});throw error;}
  finally {writeFileSync(summary,JSON.stringify(result,null,2));}
});
