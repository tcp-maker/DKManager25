// Shared technical evidence classifier: distinct owned starters and occupied chains
// were checked against GameContext in the stress runner, not inferred from roster size.
const positions=['GK','DF','MF','FW'];
const validContract=c=>!!c&&c.playable===true&&Number.isInteger(c.starters)&&c.starters>=4&&c.starters<=11&&
  positions.every(p=>Number.isInteger(c.chains?.[p])&&c.chains[p]>=1)&&positions.reduce((n,p)=>n+c.chains[p],0)===c.starters;
const validCareerEvidence=r=>Number.isInteger(r.weeks)&&r.weeks>=0&&r.r2Balance?.leagueKickoffs===r.weeks&&
  Number.isInteger(r.r2Balance.minimumStarters)&&r.r2Balance.minimumStarters>=4&&r.r2Balance.minimumStarters<=11;
module.exports={validContract,validCareerEvidence};
