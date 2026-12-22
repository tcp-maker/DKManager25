import { seededRandom } from './seededRandom';

export const PENALTY_ZONES = ['Venstre oppe','Højre oppe','Venstre nede','Højre nede','Midt i målet'] as const;
export type PenaltyZone = 1|2|3|4|5;
export type LegacyPenaltyZone = 1|2|3|4|5|6|7;
export interface PenaltyReport { startedAt:number; choices:LegacyPenaltyZone[]; zoneCount?:5 }
export const penaltyKey=(fixtureId:string,startedAt:number)=>`${fixtureId}:${startedAt}`;
export interface PenaltyKick { userShoots:boolean; shot:LegacyPenaltyZone; dive:LegacyPenaltyZone; goal:boolean }
export const isPenaltyZone=(zone:unknown):zone is PenaltyZone => typeof zone==='number'&&Number.isInteger(zone)&&zone>=1&&zone<=5;
export const isLegacyPenaltyZone=(zone:unknown):zone is LegacyPenaltyZone => typeof zone==='number'&&Number.isInteger(zone)&&zone>=1&&zone<=7;
export const getShootoutScore=(kicks:PenaltyKick[])=>{
  const user=kicks.filter(k=>k.userShoots),opponent=kicks.filter(k=>!k.userShoots);
  const a=user.filter(k=>k.goal).length,b=opponent.filter(k=>k.goal).length;
  const done=user.length<=5&&opponent.length<=5
    ? a>b+5-opponent.length||b>a+5-user.length
    : user.length===opponent.length&&a!==b;
  return {user:a,opponent:b,done,userKicks:user.length,opponentKicks:opponent.length};
};
// Reconstruct all outcomes from persisted choices. Neither a refresh nor a stale click rerolls a kick.
export const replayShootout=(key:string,choices:LegacyPenaltyZone[],zoneCount:5|7=5):PenaltyKick[]=>{
  const kicks:PenaltyKick[]=[];
  for(const [index,choice] of choices.entries()){
    if(!(zoneCount===7?isLegacyPenaltyZone(choice):isPenaltyZone(choice))||getShootoutScore(kicks).done)break;
    const rng=seededRandom(key+':kick:'+index),other=(1+Math.floor(rng()*zoneCount)) as PenaltyZone;
    const userShoots=index%2===0,shot=userShoots?choice:other,dive=userShoots?other:choice;
    // 25% chance if the goalkeeper guesses the zone; otherwise 90%.
    // With five equally likely zones, expected conversion is 77%.
    kicks.push({userShoots,shot,dive,goal:rng()<(shot===dive ? .25 : (zoneCount===7?.87:.90))});
  }
  return kicks;
};
