"""Observational accounting / structural analysis of RV13. No gameplay or classifier rerun.
Usage: python ap3-rv13-root-cause.py RAW_DIR RV13_RESULTS OUTPUT
"""
import collections as C, hashlib, itertools, json, pathlib, statistics as S, sys, zipfile
assert __debug__
REV='6e59839670b2d73449db46170565b8b77baa4797'
INC=('income:sponsor','income:media_income','income:ticket_sales')
EXP=('expense:wages','expense:coach_wages','expense:operations','expense:facility_maintenance','expense:academy')
def sha(b):return hashlib.sha256(b).hexdigest()
def amount(d,*ks):return sum(d.get(k,0) for k in ks)
def signed(d):return sum(v if k.startswith('income:') else -v for k,v in d.items())
def stats(xs):
 return {'min':min(xs),'median':S.median(xs),'max':max(xs)} if xs else {}
def aggregate(ls):
 d=C.Counter()
 for l in ls:d.update(l['byCategory'])
 I=amount(d,*INC);E=amount(d,*EXP)
 out={'opening':ls[0]['openingCash'],'closing':ls[-1]['closingCash'],'I':I,'E':E,
 'ordinaryNet':I-E,'wages':d['expense:wages'],'coach':d['expense:coach_wages'],'academy':d['expense:academy'],'maintenance':d['expense:facility_maintenance'],'operations':d['expense:operations'],
 'cupNet':d['income:cup_ticket_sales']+d['income:cup_prize']-d['expense:cup_operations'],
 'playerNet':d['income:player_sale']-d['expense:player_purchase'],'playerPurchase':d['expense:player_purchase'],
 'stadiumUpgrade':-d['expense:stadium_upgrade'],'facilityUpgrade':-d['expense:facility_upgrade'],
 'loanPrincipalNet':d['income:loan']-d['expense:loan_repayment'],'loans':d['income:loan'],'repayment':d['expense:loan_repayment'],'interest':-d['expense:interest']}
 assert out['opening']+sum(out[k] for k in ('ordinaryNet','cupNet','playerNet','stadiumUpgrade','facilityUpgrade','loanPrincipalNet','interest'))==out['closing']
 assert signed(d)==out['closing']-out['opening']
 return out
def case(c,raw):
 p=raw/(str(c['artifactId'])+'.zip');assert sha(p.read_bytes())==c['zipSha256']
 with zipfile.ZipFile(p) as z:
  b=z.read('career.log');assert sha(b)==c['logSha256'];rows=[json.loads(l) for l in b.decode().splitlines()]
 ls=[x for x in rows if x.get('kind')=='AP3-season-ledger-v1'];lg=[x for x in rows if x.get('kind')=='AP3-R4-dynamic-charge-v1'];cs=[x for x in rows if x.get('kind')=='AP3-R4-cup-scope-charge-v1']
 assert len(ls)==c['ledgers'] and len(lg)==len(cs)==c['weeks']
 r=next(x['result'] for x in rows if 'result'in x)
 total=aggregate(ls)
 total['leagueFee']=sum(x['extra'] for x in lg);total['cupFee']=sum(x['postedCharge'] for x in cs);total['allFee']=total['leagueFee']+total['cupFee']
 total['staticCashWithoutFees']=r['cash']+total['allFee']
 total['ordinaryNetWithoutLeagueFee']=total['ordinaryNet']+total['leagueFee']
 total['wagesStaffAcademyShareOfIncome']=(total['wages']+total['coach']+total['academy'])/total['I']
 initial=next(x for x in rows if x.get('recruitmentOutcome') and x['season']==1)
 initial_week=lg[0];initial_cash=cs[0]['beforeCash']
 initial_diag=next((x for x in rows if x.get('diagnostic')=='A2-D1'),None)
 d={'job':c['job'],'classification':c['classification'],'outcome':c['outcome'],'weeks':c['weeks'],'weeklyFingerprint':c['weeklyFingerprint'],'cash':c['cash'],'debt':c['debt'],'equity':c['equity'],'B3':c['B3'],'initialRecruitment':initial,'firstSettlementBeforeCash':initial_cash,'firstLedger':aggregate(ls[:1]),'total':total,
 'firstNegative':{k:initial_diag[k] for k in ['season','week','cash','debt','openingDebt','principal','operatingNet']} if initial_diag else None,
 'windows':[]}
 for w in c['windows']:
  end=w['end']
  if 'reserve' not in w:continue
  block=ls[:end];a=aggregate(block);year=aggregate(ls[end-1:end]);minimum=0.25*year['E'];maximum=3*year['E'];gap=max(0,minimum-a['closing'])
  # Static arithmetic only: hold every actual transaction except specified fee constant.
  lf=sum(x['extra'] for x in lg if x['season']<=end);cf=sum(x['postedCharge'] for x in cs if x['season']<=end)
  lf_year=sum(x['extra'] for x in lg if x['season']==end)
  x={'end':end,'B1':w['B1'],'B2':w['B2'],'reserve':w['reserve'],'yearI':year['I'],'yearE':year['E'],'lowerCashBound':minimum,'upperCashBound':maximum,'lowerGap':gap,'upperGap':max(0,a['closing']-maximum),
   'cumulative':a,'leagueFee':lf,'cupFee':cf,'yearLeagueFee':lf_year,'staticCashNoFees':a['closing']+lf+cf,'staticReserveNoFees':(a['closing']+lf+cf)/(year['E']-lf_year),
   'staticCashAddStadiumFacility':a['closing']-a['stadiumUpgrade']-a['facilityUpgrade'],'staticCashAddNetTransferSpend':a['closing']-a['playerNet']}
  assert abs(x['reserve']-a['closing']/year['E'])<1e-12
  d['windows'].append(x)
 if r['status']=='blocked':
  d['block']={'recruitment':[x for x in rows if x.get('recruitmentOutcome')],'retirements':[x for x in rows if x.get('retirementAudit')],'ageSnapshots':[x for x in rows if x.get('rootCauseAudit')],'rosterBlock':next(x for x in rows if x.get('rosterBlock')),'cashByYear':[{k:l[k] for k in ('season','openingCash','closingCash','debt','squadSize')} for l in ls],'academySignings':r['academySignings'],'retired':r['retired']}
 return d
def summarize(cases):
 lower=[(c,w) for c in cases for w in c['windows'] if w['B2']=='FAIL' and w['reserve']<.25]
 upper=[(c,w) for c in cases for w in c['windows'] if w['B2']=='FAIL' and w['reserve']>3]
 s5=[(c,w) for c,w in lower if w['end']==5]
 def bucket(xs):
  return {'checks':len(xs),'ordinaryNetNonnegative':sum(w['cumulative']['ordinaryNet']>=0 for c,w in xs),'ordinaryNetNegative':sum(w['cumulative']['ordinaryNet']<0 for c,w in xs),'gap':stats([w['lowerGap'] for c,w in xs]),'ordinaryNet':stats([w['cumulative']['ordinaryNet'] for c,w in xs]),'investmentCashOut':stats([-w['cumulative']['stadiumUpgrade']-w['cumulative']['facilityUpgrade'] for c,w in xs]),'netTransferSpend':stats([-w['cumulative']['playerNet'] for c,w in xs]),'netCup':stats([w['cumulative']['cupNet'] for c,w in xs]),'staticAddCapexAloneMeetsLowerCashBound':sum(w['staticCashAddStadiumFacility']>=w['lowerCashBound'] for c,w in xs),'staticAddNetTransferAloneMeetsLowerCashBound':sum(w['staticCashAddNetTransferSpend']>=w['lowerCashBound'] for c,w in xs),'staticRemoveAllFeesReachesLowerReserve':sum(w['staticReserveNoFees']>=.25 for c,w in xs),'staticRemoveAllFeesWithinReserveBand':sum(.25<=w['staticReserveNoFees']<=3 for c,w in xs),'zeroFee':sum(w['leagueFee']+w['cupFee']==0 for c,w in xs)}
 ag=[c for c in cases if c['job']['strategy']=='aggressive']
 out={'B2Lower':bucket(lower),'B2LowerS5':bucket(s5),'B2Upper':{'checks':len(upper),'ordinaryNetPositive':sum(w['cumulative']['ordinaryNet']>0 for c,w in upper),'excess':stats([w['upperGap'] for c,w in upper]),'staticRemoveAllFeesWorsens':sum(w['staticReserveNoFees']>w['reserve'] for c,w in upper),'byCheckpoint':dict(C.Counter(w['end'] for c,w in upper))},'aggressive':{'count':len(ag),'initialPurchase':stats([c['initialRecruitment']['cashBefore']-c['initialRecruitment']['cashAfter'] for c in ag]),'initialPostFillCash':stats([c['initialRecruitment']['cashAfter'] for c in ag]),'initialLoans':stats([c['firstLedger']['loans'] for c in ag]),'firstNegativeWeek':stats([c['firstNegative']['week'] for c in ag]),'negativeInS1W1to3':sum(c['firstNegative']['season']==1 and c['firstNegative']['week']<=3 for c in ag),'year1OrdinaryNet':stats([c['firstLedger']['ordinaryNet'] for c in ag]),'ordinaryNet':stats([c['total']['ordinaryNet'] for c in ag]),'ordinaryNetWithoutLeagueFee':stats([c['total']['ordinaryNetWithoutLeagueFee'] for c in ag]),'staticCashWithoutFees':stats([c['total']['staticCashWithoutFees'] for c in ag]),'fee':stats([c['total']['allFee'] for c in ag]),'zeroFeeCareers':sum(c['total']['allFee']==0 for c in ag),'wageCoachAcademyShare':stats([c['total']['wagesStaffAcademyShareOfIncome'] for c in ag]),'interest':stats([-c['total']['interest'] for c in ag]),'terminalDebtZero':sum(c['debt']==0 for c in ag)}}
 return out
def main():
 raw,rvfile,out=map(pathlib.Path,sys.argv[1:]);rv=json.loads(rvfile.read_bytes());assert sha(rvfile.read_bytes())=='3bce95630545aa73f9a6d129dfc68b754036449fe9982a436062f358385c3995';assert rv['revision']==REV and len(rv['cases'])==72
 cases=[case(c,raw) for c in rv['cases']]
 distinct={}
 for c in cases:
  previous=distinct.setdefault(c['weeklyFingerprint'],c)
  for field in ('total','windows','cash','debt','equity'):
   assert previous[field]==c[field], (field, previous['job']['id'],c['job']['id'])
 assert len(distinct)==51
 pairs=[]
 for d,s in itertools.product(range(4),'abc'):
  base=f'd{d}-balanced-ap3-material-v1-{s}-s20-'
  group={p:next(c for c in cases if c['job']['id']=='stadium-'+base+p) for p in ('hold','expand','adapt')}
  a=group['hold'];wa=next(w for w in a['windows'] if w['end']==5)
  for p in ('expand','adapt'):
   b=group[p];wb=next(w for w in b['windows'] if w['end']==5)
   delta={k:wb['cumulative'][k]-wa['cumulative'][k] for k in ('ordinaryNet','cupNet','playerNet','stadiumUpgrade','facilityUpgrade','loanPrincipalNet','interest','closing')}
   assert sum(v for k,v in delta.items() if k!='closing')==delta['closing']
   pairs.append({'division':d,'seed':s,'policy':p,'holdB2S5':wa['reserve'],'policyB2S5':wb['reserve'],'holdB2Status':wa['B2'],'policyB2Status':wb['B2'],'holdS5Cash':wa['cumulative']['closing'],'policyS5Cash':wb['cumulative']['closing'],'delta':delta,'sameWeeklySequence':a['weeklyFingerprint']==b['weeklyFingerprint']})
 result={'kind':'AP3-RV13-root-cause-observational-v1','revision':REV,'rv13Sha256':sha(rvfile.read_bytes()),'all72':summarize(cases),'distinct51':summarize(list(distinct.values())),'matchedStadiumPairs':pairs,'cases':cases,
 'limits':['Cash add-backs are mechanical accounting sensitivities on an unchanged observed path; not simulations or causal effect estimates.','Pairs match division, seed, strategy; policies may induce further sporting/recruitment effects.','Reported manager actions are limited to logged summaries; no claim of root-cause exclusivity.']}
 out.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'),sort_keys=True)+'\n')
 print(json.dumps({k:result[k] for k in ['all72','distinct51']},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
