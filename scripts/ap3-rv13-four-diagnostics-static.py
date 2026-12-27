"""Static D4 and four RV13 baseline identities. No gameplay.
Usage: python SCRIPT RAW_DIR RV13_RESULTS RCA13_RESULTS OUTPUT
"""
from pathlib import Path
import hashlib, json, zipfile, math, sys
assert __debug__
raw, rvpath, rcapath, output = map(Path, sys.argv[1:])
sha=lambda x: hashlib.sha256(x).hexdigest()
assert sha(rvpath.read_bytes())=='3bce95630545aa73f9a6d129dfc68b754036449fe9982a436062f358385c3995'
assert sha(rcapath.read_bytes())=='cfae520cab6624f775213d7c33f94d86eca7542228a3564cc95012d7ad74a4af'
rv=json.loads(rvpath.read_bytes()); rca=json.loads(rcapath.read_bytes())
ids=[
 'economy-d3-aggressive-ap3-material-v1-a-s20-legacy',
 'stadium-d3-balanced-ap3-material-v1-a-s20-expand',
 'economy-d3-cautious-ap3-material-v1-a-s20-legacy',
 'economy-d1-cautious-ap3-material-v1-a-s20-legacy']
baselines=[]
for id in ids:
 c=next(x for x in rv['cases'] if x['job']['id']==id)
 q=next(x for x in rca['cases'] if x['job']['id']==id)
 p=raw/(str(c['artifactId'])+'.zip')
 assert sha(p.read_bytes())==c['zipSha256']
 with zipfile.ZipFile(p) as z:
  b=z.read('career.log');assert sha(b)==c['logSha256']
  rows=[json.loads(s) for s in b.decode().splitlines()]
 lgs=[l for l in rows if l.get('kind')=='AP3-R4-dynamic-charge-v1']
 ld=[l for l in rows if l.get('kind')=='AP3-season-ledger-v1']
 assert len(lgs)==c['weeks'] and len(ld)==c['ledgers']
 baselines.append({'job':c['job'],'artifactId':c['artifactId'],'jobId':c['jobId'],'zipSha256':c['zipSha256'],'logSha256':c['logSha256'],
    'weeklyFingerprint':c['weeklyFingerprint'],'outcome':c['outcome'],'weeks':c['weeks'],'cash':c['cash'],'B3':c['B3'],
    'firstLedger':q['firstLedger'],'firstNegative':q['firstNegative'],'windows':q['windows'],
    'firstPreRecruitment':next(x for x in rows if x.get('rootCauseAudit') and x['season']==1),
    'retirements':[{'season':x['season'],'week':x['week'],'retired':x['retired']} for x in rows if x.get('retirementAudit')]})
 # B4 fixed observed path, last baseline only.
 if id==ids[-1]:
  years=[]
  for l in ld:
   y=l['season']; home=[x for x in lgs if x['season']==y and x['home']]
   assert len(home)==11
   w1=next(x for x in lgs if x['season']==y and x['week']==1)
   rec=next(x for x in rows if x.get('recruitmentOutcome') and x['season']==y)
   years.append({'season':y,'capacity':l['stadiumCapacity'],'postRecruitCash':rec['cashAfter'],
    'week1Fans':w1['fans'],'homeFull':sum(x['fans']>=x['capacity'] for x in home),
    'homeCouldFill2500More':sum(x['fans']>=x['capacity']+2500 for x in home),
    'capex':l['byCategory'].get('expense:stadium_upgrade',0),'closingCash':l['closingCash']})
# Source constants on tested revision: pinned source in report. At full demand
# sponsor and operations increments are integral multiples of rounding unit.
seats=2500;cost=2500000;ticket=150;fee=120;sponsor=12;operations=6
weekly_ticket_net=seats*(ticket-fee)/2
weekly_sponsor_delta=seats*sponsor
weekly_operations_delta=seats*operations
net=weekly_ticket_net+weekly_sponsor_delta-weekly_operations_delta
payback=math.ceil(cost/net)
assert (net,payback)==(52500,48)
assert all(x['capacity']==1800 and x['capex']==0 for x in years)
assert all(x['homeCouldFill2500More']==11 and x['postRecruitCash']-cost>=3000000 for x in years[9:])
out={'kind':'AP3-RV13-four-diagnostics-static-v1','revision':rv['revision'],'rv13Sha256':sha(rvpath.read_bytes()),'rca13Sha256':sha(rcapath.read_bytes()),'baselines':baselines,
 'D4':{'seats':seats,'cost':cost,'weeklyTicketNet':weekly_ticket_net,'weeklySponsorDelta':weekly_sponsor_delta,
 'weeklyOperationsDelta':weekly_operations_delta,'maxAverageWeekNetDelta':net,'minPaybackWeeks':payback,'legacyMaxPaybackWeeks':44,
 'years':years,'fullAdditionalDemandAndReserveS10toS20':11,
 'limits':'Observed demand and post-recruitment cash are not unobserved exact decision-time state. Static forecast upper bound is structural for capacity >=500; no claim of simulated return or changed match outcomes.'}}
output.write_text(json.dumps(out,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
print(json.dumps(out['D4'],ensure_ascii=False,indent=2))
