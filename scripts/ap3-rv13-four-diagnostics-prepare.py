"""Generate one isolated manager variant of the exact RV13 runner; never execute a career.
Usage: python SCRIPT SOURCE ID GENERATED_FILE METADATA
"""
import hashlib,json,sys
from pathlib import Path
assert __debug__
source,id,target,meta=sys.argv[1:]; source=Path(source);target=Path(target);meta=Path(meta)
raw=source.read_bytes()
blob=lambda b:hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
assert blob(raw)=='31add4232642f5e065cac5da71960f0df97753dd', 'reference runner changed'
s=raw.decode()
def replace(old,new):
 global s
 assert s.count(old)==1, (id,old[:150],s.count(old))
 s=s.replace(old,new,1)
if id=='D1':
 # One factor: apply the existing balanced purchase predicate to aggressive.
 replace("if(strategy!=='balancedYouth'&&strategy!=='balanced')return true;",
         "if(strategy!=='balancedYouth'&&strategy!=='balanced'&&strategy!=='aggressive')return true;")
 replace("    return referenceSustainablePurchase({cash:state.budget,price:price(candidate),wages,",
         "    const allowed=referenceSustainablePurchase({cash:state.budget,price:price(candidate),wages,")
 replace("      candidateAge:candidate.age,reserve:profile.reserve});\n  };\n  const buy=",
         "      candidateAge:candidate.age,reserve:profile.reserve});\n    diagEvaluated++;if(!allowed)diagRejected++;return allowed;\n  };\n  const buy=")
elif id=='D2':
 # One factor: an additional forward reserve veto on the existing expand action.
 replace("""        }else if(demand>capacity&&state.budget-500000>=profile.reserve){
          actions=mount(state);assert.equal(action(()=>actions.changeStadium('expand',500)),null);
        }""","""        }else if(demand>capacity&&state.budget-500000>=profile.reserve){
          const postCash=state.budget-500000;
          const after=getWeekForecast(state,{cash:postCash,stadiumCapacity:capacity+500,stadiumBookValue:state.economy.stadiumBookValue+500000});
          const ordinaryWeeklyExpenses=after.averageWeekIncome-after.averageWeekNet-after.interestCost-after.principalRepayment;
          const required=Math.max(profile.reserve,0.25*22*ordinaryWeeklyExpenses);
          const conservativeProjectedCash=postCash-22*Math.max(0,-after.averageWeekNet);
          const allowed=conservativeProjectedCash>=required;
          diagEvaluated++;if(!allowed)diagRejected++;
          console.log(JSON.stringify({kind:'RCA13-D2-reserve-decision',season,week,demand,capacity,postCash,ordinaryWeeklyExpenses,averageWeekNet:after.averageWeekNet,required,conservativeProjectedCash,allowed}));
          if(allowed){actions=mount(state);assert.equal(action(()=>actions.changeStadium('expand',500)),null);}
        }""")
elif id=='D3':
 # One factor: a cohort concentration weight in cautious purchase ranking only.
 replace("    const available=(emergency:boolean)=>Object.values(state.transferMarket)",
 """    const cohort=(age:number)=>age<25?0:age<30?1:age<35?2:3;
    const ageSpreadRank=(p:Player)=>rank(p,strategy)*(1+squad().filter(q=>cohort(q.age)===cohort(p.age)).length);
    const available=(emergency:boolean)=>Object.values(state.transferMarket)""")
 replace(":rank(a,strategy)-rank(b,strategy)||a.id.localeCompare(b.id));",
         ":ageSpreadRank(a)-ageSpreadRank(b)||a.id.localeCompare(b.id));")
 replace("    const result=action(()=>actions.addPlayer(candidate));return result===true;",
 """    const cohort=(age:number)=>age<25?0:age<30?1:age<35?2:3;
    const cohortCount=Object.values(state.squad.players).filter(p=>cohort(p.age)===cohort(candidate.age)).length;
    const result=action(()=>actions.addPlayer(candidate));
    diagEvaluated++;if(cohortCount>0)diagRejected++;
    console.log(JSON.stringify({kind:'RCA13-D3-purchase-rank',season:state.season,week:state.week,age:candidate.age,cohortCount,baseRank:rank(candidate,strategy),weightedRank:rank(candidate,strategy)*(1+cohortCount),price:price(candidate),bought:result===true}));
    return result===true;""")
elif id=='D4':
 # One factor: a commercially plausible three-season payback ceiling rather than 44 weeks.
 replace("preview.paybackWeeks<=44", "preview.paybackWeeks<=66")
 replace("        const preview=getStadiumUpgradePreview(state);",
 """        const preview=getStadiumUpgradePreview(state);
        const otherwiseEligible=state.budget-STADIUM_UPGRADE_COST>=profile.reserve&&state.fanCount>=state.stadiumCapacity;
        if(otherwiseEligible){diagEvaluated++;if(preview.paybackWeeks===null||preview.paybackWeeks>66)diagRejected++;}
        console.log(JSON.stringify({kind:'RCA13-D4-payback-decision',season,week,otherwiseEligible,paybackWeeks:preview.paybackWeeks,netChange:preview.netChange,capacity:state.stadiumCapacity,demand:state.fanCount,oldRule:otherwiseEligible&&preview.paybackWeeks!==null&&preview.paybackWeeks<=44,newRule:otherwiseEligible&&preview.paybackWeeks!==null&&preview.paybackWeeks<=66}));""")
else: raise ValueError(id)
# Read-only diagnostic evidence shared by all cases; not an economic intervention.
replace("  let previousSettlementCash=initial.budget;",
        "  let previousSettlementCash=initial.budget;\n  let diagEvaluated=0,diagRejected=0;")
replace("  const lastSeasonSummary=calculateSeasonSummary(account,state.season);",
"""  const lastLedgerSeason=Math.ceil(weeks/22);
  const terminalEntries=account.filter(entry=>entry.season>lastLedgerSeason);
  const terminalNet=terminalEntries.reduce((n,t)=>n+(t.type==='income'?t.amount:-t.amount),0);
  assert.equal(previousSettlementCash+terminalNet,state.budget,'RCA13: terminal ledger bridge');
  console.log(JSON.stringify({kind:'RCA13-terminal-evidence',lastLedgerSeason,openingCash:previousSettlementCash,closingCash:state.budget,terminalNet,terminalEntries,diagEvaluated,diagRejected,diagCounterMeaning:"""+json.dumps("weighted cohort count > 0, not purchase rejections" if id=='D3' else "rejected evaluations, not unique decisions")+"""}));
  const lastSeasonSummary=calculateSeasonSummary(account,state.season);""")
# Exact variants cannot silently run another profile or matrix.
args={'D1':['3','aggressive','ap3-material-v1-a','1','nolegacy','legacy'],
      'D2':['3','balanced','ap3-material-v1-a','5','nolegacy','expand'],
      'D3':['3','cautious','ap3-material-v1-a','20','nolegacy','legacy'],
      'D4':['1','cautious','ap3-material-v1-a','20','nolegacy','legacy']}[id]
replace("const divisionArg=process.argv[2]", "assert.deepEqual(process.argv.slice(2),"+json.dumps(args)+");\nassert.equal(process.env.AP3_RECOVERY_MODE,'reference');assert.equal(process.env.AP3_R2_RECRUITMENT,'position');assert.notEqual(process.env.AP3_R2_TRACE,'1');assert.notEqual(process.env.H1_INJECT_STALE_SAVE,'1');\nconst divisionArg=process.argv[2]")
target.write_bytes(s.encode())
meta.write_text(json.dumps({'id':id,'sourceBlob':blob(raw),'generatedSha256':hashlib.sha256(s.encode()).hexdigest(),'args':args,'diagnosticOnly':True},indent=2)+'\n')
