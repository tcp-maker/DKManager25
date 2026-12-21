import assert from 'node:assert/strict';
import { it } from 'node:test';
import { encodeGameSave, decodeGameSave } from '../platform/saveCodec';
import { createNewClubGameState } from '../context/GameContext';
import { LEAGUES, simulateDetailedMatch } from './leagues';
import { seededRandom } from '../lib/seededRandom';

it('loads legacy JSON exactly and preserves small plain saves',()=>{
  const state={budget:100000,club:'FC København',notes:['Æ Ø Å','~00','12'],zero:0,negative:-1,flag:true};
  assert.equal(encodeGameSave(state),JSON.stringify(state));
  assert.deepEqual(decodeGameSave(JSON.stringify(state)),state);
});

it('packs a large 20-season match journal losslessly below a conservative 5 MiB UTF-16 budget',()=>{
  const club=LEAGUES[0].teams[0];
  const state=createNewClubGameState(club);
  const base=simulateDetailedMatch(75,72,club.name,'AaB',seededRandom('long-save'));
  const long={...state,season:20,week:22,leagueMatches:Array.from({length:2640},(_,i)=>({
    fixtureId:`fixture-${i}`,season:Math.floor(i/132)+1,week:Math.floor(i%132/6)+1,
    homeTeamName:club.name,awayTeamName:'AaB',homeTeamId:club.id,awayTeamId:'aab',
    homeGoals:base.homeGoals,awayGoals:base.awayGoals,
    isUserMatch:i%6===0,...(i%6===0?{details:simulateDetailedMatch(75,72,club.name,'AaB',seededRandom(`match-${i}`)).details}:{}),
  })),futureFields:{'__proto__':'literal',text:'0',emoji:'⚽',numeric:42}};
  const raw=JSON.stringify(long);
  assert.ok(raw.length>600000);
  const packed=encodeGameSave(long);
  assert.ok(packed.length<raw.length*.75,`packed ${packed.length}, raw ${raw.length}`);
  assert.ok(packed.length*2<5*1024*1024);
  assert.deepEqual(decodeGameSave(packed),JSON.parse(raw));
  assert.deepEqual(decodeGameSave(encodeGameSave(decodeGameSave(packed))),JSON.parse(raw));
});

it('rejects invalid packed saves instead of silently constructing a partial game',()=>{
  assert.throws(()=>decodeGameSave(JSON.stringify({format:'dkm-dictionary-1',dictionary:['key'],data:{0:'99'}})));
  assert.throws(()=>decodeGameSave(JSON.stringify({format:'dkm-dictionary-1',dictionary:[12],data:{}})));
});
