import { getShootoutScore, isPenaltyZone, isLegacyPenaltyZone, penaltyKey, replayShootout, type PenaltyReport } from '../lib/penalties';
import { seededRandom as cupRng } from '../lib/seededRandom';
import { LEAGUES, getTeamById, normalizeLeagueMatchRecord, simulateScore, type LeagueFixture, type LeagueMatchRecord, type LeagueMembership, type ScheduledMatch } from './leagues';

export const CUP_ROUND_WEEKS = [3, 6, 9, 12, 16, 20] as const;
export const CUP_ROUND_NAMES = ['1. runde', '2. runde', 'Ottendedelsfinale', 'Kvartfinale', 'Semifinale', 'Finale'];
export interface CupRecord extends LeagueMatchRecord {
  round: number;
  winnerId: string;
  penalties?: { home: number; away: number };
  penaltyReport?: PenaltyReport;
}
export interface CupSeason { season: number; teamIds: string[]; seededTeamIds: string[]; matches: CupRecord[] }
type UserScore = Pick<LeagueMatchRecord, 'homeGoals' | 'awayGoals' | 'details' | 'tactics'>;

export const roundForWeek = (week: number) => CUP_ROUND_WEEKS.findIndex(value => value === week);
const allIds = LEAGUES.flatMap(league => league.teams.map(team => team.id));
const rating = (id: string) => getTeamById(id)?.baseRating ?? 70;

export const createCupSeason = (season: number, membership: LeagueMembership, seedIds?: string[]): CupSeason => {
  const teamIds = allIds.filter(id => Object.values(membership).some(ids => ids.includes(id)));
  const sl = membership[LEAGUES[0].name];
  const division = [...membership[LEAGUES[1].name]].sort((a,b)=>rating(b)-rating(a)||allIds.indexOf(a)-allIds.indexOf(b));
  const seededTeamIds = seedIds ?? [...sl, ...division.slice(0,4)];
  return {season,teamIds,seededTeamIds,matches:[]};
};

export const getCupRoundFixtures = (cup: CupSeason, round: number): LeagueFixture[] => {
  if (!Number.isInteger(round)||round<0||round>=CUP_ROUND_WEEKS.length) return [];
  let ids: string[];
  if (round===0) ids=cup.teamIds.filter(id=>!cup.seededTeamIds.includes(id));
  else {
    const previous=cup.matches.filter(match=>match.round===round-1);
    if (previous.length!==[16,16,8,4,2,1][round-1]) return [];
    ids=previous.map(match=>match.winnerId);
    if (round===1) ids.push(...cup.seededTeamIds);
  }
  ids.sort();
  const rng=cupRng(`draw:${cup.season}:${round}:${ids.join(',')}`);
  for(let i=ids.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}
  return Array.from({length:ids.length/2},(_,i)=>({
    id:`cup-${cup.season}-${round+1}-${i+1}`,week:CUP_ROUND_WEEKS[round],
    homeTeamId:ids[i*2],awayTeamId:ids[i*2+1],
    homeTeamName:getTeamById(ids[i*2])!.name,awayTeamName:getTeamById(ids[i*2+1])!.name,
  }));
};

export const getCupFixture = (cup:CupSeason|undefined, week:number, clubId:string|undefined):ScheduledMatch|undefined => {
  if(!cup||!clubId)return;
  const fixture=getCupRoundFixtures(cup,roundForWeek(week)).find(f=>[f.homeTeamId,f.awayTeamId].includes(clubId)&&!cup.matches.some(m=>m.fixtureId===f.id));
  if(!fixture)return;
  const isHome=fixture.homeTeamId===clubId,opp=getTeamById(isHome?fixture.awayTeamId:fixture.homeTeamId)!;
  return {id:fixture.id,week,opponentId:opp.id,opponent:opp.name,isHome,opponentRating:opp.baseRating,difficulty:opp.baseRating>78?'Svær':opp.baseRating>66?'Moderat':'Nem'};
};

export const getCupChampion = (cup:CupSeason):string|undefined => cup.matches.find(match=>match.round===5)?.winnerId;

// Automatic fixtures only: 5 kicks each followed by paired sudden death.
const autoPenalties=(key:string)=>{
  const rng=cupRng(key);let home=0,away=0;
  for(let i=0;i<5;i++){home+=Number(rng()<.78);away+=Number(rng()<.78);}
  while(home===away){home+=Number(rng()<.78);away+=Number(rng()<.78);}
  return {home,away};
};

export const buildCupRoundRecords=(cup:CupSeason,week:number,clubId:string,user?:{fixtureId:string;score:UserScore;deferPenalties?:boolean}):CupRecord[]=>{
  const round=roundForWeek(week),fixtures=getCupRoundFixtures(cup,round);
  if(!fixtures.length||cup.matches.some(match=>match.round===round))return [];
  const userFixture=fixtures.find(f=>[f.homeTeamId,f.awayTeamId].includes(clubId));
  if(userFixture?.id!==user?.fixtureId)return [];
  return fixtures.map(f=>{
    const isUserMatch=f.id===userFixture?.id;
    const score=isUserMatch?user!.score:simulateScore(rating(f.homeTeamId),rating(f.awayTeamId),cupRng(f.id));
    const unresolved=isUserMatch&&user?.deferPenalties&&score.homeGoals===score.awayGoals;
    const penalties=score.homeGoals===score.awayGoals&&!unresolved?autoPenalties(f.id+':penalty'):undefined;
    return {fixtureId:f.id,season:cup.season,week,round,homeTeamId:f.homeTeamId,awayTeamId:f.awayTeamId,
      homeTeamName:f.homeTeamName,awayTeamName:f.awayTeamName,isUserMatch,...score,
      ...(penalties?{penalties}:{}),
      winnerId:unresolved?'':(penalties?penalties.home>penalties.away:score.homeGoals>score.awayGoals)?f.homeTeamId:f.awayTeamId};
  });
};

export const normalizeCupRound=(cup:CupSeason,round:number,raw:unknown,clubId:string,allowUnresolvedUser=false):CupRecord[]|null=>{
  if(!Array.isArray(raw))return null;
  const fixtures=getCupRoundFixtures(cup,round);
  if(!fixtures.length||raw.length!==fixtures.length)return null;
  const byId=new Map(raw.map(m=>[m?.fixtureId,m]));
  const result:CupRecord[]=[];
  for(const f of fixtures){
    const candidate=byId.get(f.id) as CupRecord|undefined;
    const m=normalizeLeagueMatchRecord(candidate);
    if(!m||!candidate||candidate.round!==round||m.season!==cup.season||m.week!==f.week||
      m.homeTeamId!==f.homeTeamId||m.awayTeamId!==f.awayTeamId||m.homeTeamName!==f.homeTeamName||m.awayTeamName!==f.awayTeamName||
      m.isUserMatch!==[f.homeTeamId,f.awayTeamId].includes(clubId))return null;
    const p=candidate.penalties;
    const tied=m.homeGoals===m.awayGoals;
    const unresolved=allowUnresolvedUser&&m.isUserMatch&&tied&&!p&&candidate.winnerId==='';
    if(!unresolved&&tied&&(!p||![p.home,p.away].every(n=>Number.isSafeInteger(n)&&n>=0)||p.home===p.away))return null;
    if(!tied&&p)return null;
    const winnerId=unresolved?'':(tied?p!.home>p!.away:m.homeGoals>m.awayGoals)?f.homeTeamId:f.awayTeamId;
    if(candidate.winnerId!==winnerId)return null;
    let penaltyReport:PenaltyReport|undefined;
    if(candidate.penaltyReport!==undefined){
      const report=candidate.penaltyReport;
      if(!m.isUserMatch||!p||!report||!Number.isSafeInteger(report.startedAt)||report.startedAt<0||
        !Array.isArray(report.choices)||!(report.zoneCount===5?report.choices.every(isPenaltyZone):report.zoneCount===undefined&&report.choices.every(isLegacyPenaltyZone)))return null;
      const kicks=replayShootout(penaltyKey(f.id,report.startedAt),report.choices,report.zoneCount===5?5:7);
      const score=getShootoutScore(kicks),home=m.homeTeamId===clubId;
      if(kicks.length!==report.choices.length||!score.done||p.home!==(home?score.user:score.opponent)||p.away!==(home?score.opponent:score.user))return null;
      penaltyReport={startedAt:report.startedAt,choices:[...report.choices],...(report.zoneCount===5?{zoneCount:5 as const}:{})};
    }
    const {development:_,...record}=m;
    result.push({...record,round,winnerId,...(p?{penalties:{home:p.home,away:p.away}}:{}),...(penaltyReport?{penaltyReport}:{})});
  }
  return result;
};

export const normalizeCupSeasons=(raw:unknown,currentSeason:number,currentWeek:number,clubId:string):CupSeason[]=>{
  if(!Array.isArray(raw))return [];
  const result:CupSeason[]=[];
  for(const candidate of raw){
    if(!candidate||!Number.isSafeInteger(candidate.season)||candidate.season<1||candidate.season>currentSeason||result.some(c=>c.season===candidate.season)
      ||!Array.isArray(candidate.teamIds)||candidate.teamIds.length!==48||new Set(candidate.teamIds).size!==48||!candidate.teamIds.every((id:string)=>allIds.includes(id))
      ||!Array.isArray(candidate.seededTeamIds)||candidate.seededTeamIds.length!==16||new Set(candidate.seededTeamIds).size!==16||!candidate.seededTeamIds.every((id:string)=>allIds.includes(id))
      ||!Array.isArray(candidate.matches))continue;
    const cup:CupSeason={season:candidate.season,teamIds:[...allIds],seededTeamIds:[...candidate.seededTeamIds],matches:[]};
    for(let round=0;round<6;round++){
      if(cup.season===currentSeason&&CUP_ROUND_WEEKS[round]>currentWeek)break;
      const records=normalizeCupRound(cup,round,candidate.matches.filter((m:CupRecord)=>m?.round===round),clubId);
      if(!records)break;
      cup.matches.push(...records);
    }
    result.push(cup);
  }
  return result.sort((a,b)=>a.season-b.season);
};
