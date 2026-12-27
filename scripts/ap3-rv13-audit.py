"""RV13: standard-library independent audit of run 52067552696.
Usage: python ap3-rv13-audit.py RAW_DIR ARTIFACTS_JSON JOBS_JSON MANIFEST PLAN OUT
RAW_DIR: original <artifact ID>.zip files. No workflow classifier imported.
Use python without -O: assertions enforce provenance and arithmetic checks.
"""
import collections as C, hashlib, itertools, json, math, pathlib, sys, zipfile
assert __debug__
RUN=52067552696
REV='6e59839670b2d73449db46170565b8b77baa4797'
MANIFEST_SHA='11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d'
LEAGUES=['Superliga','1. division','2. division','3. division']
OPS=dict(zip(LEAGUES,[42000,34000,28000,22000]))
MEDIA=dict(zip(LEAGUES,[90000,75000,60000,80000]))
SPONSOR=[55000,40000,28000,35000]
ROUNDS=[3,6,9,12,16,20]
PRIZES=[50000,100000,150000,250000,400000,750000]
INC=('income:sponsor','income:media_income','income:ticket_sales')
EXP=('expense:wages','expense:coach_wages','expense:operations','expense:facility_maintenance','expense:academy')
OTHER=('expense:cup_operations','income:cup_ticket_sales','income:cup_prize','income:player_sale','income:loan','expense:player_purchase','expense:stadium_upgrade','expense:facility_upgrade','expense:interest','expense:loan_repayment')
ALL=set(INC+EXP+OTHER)
def sha(b):return hashlib.sha256(b).hexdigest()
def eq(a,b):assert a==b,(a,b)
def near(a,b):
 if a is None or b is None: eq(a,b)
 else: assert math.isclose(a,b,abs_tol=1e-12,rel_tol=1e-12),(a,b)
def only(xs):eq(len(xs),1);return xs[0]
def select(rows,k):return [r for r in rows if r.get('kind')==k]
def sums(d,keys):return sum(d.get(k,0) for k in keys)
def round1000(v):return math.floor(v/1000+0.5)*1000
def verdict(v,lo,hi):return 'PASS' if lo<=v<=hi else 'FAIL'
def totals(d):
 assert set(d)<=ALL and all(type(v)==int and v>=0 for v in d.values())
 return sums(d,INC),sums(d,EXP),sum(v if k.startswith('income:') else -v for k,v in d.items())
def expected_jobs(m):
 out=[]
 for group in ('economy','stadium'):
  x=m['plannedMatrices'][group]
  strategies=x.get('strategies',[x.get('strategy')])
  for d,s,seed,policy in itertools.product(x['divisions'],strategies,x['seeds'],x.get('policies',['legacy'])):
   out.append(dict(id=f'{group}-d{d}-{s}-{seed}-s20-{policy}',group=group,division=d,strategy=s,seed=seed,seasons=20,policy=policy))
 return {x['id']:x for x in out}
def audit_probe(z,T):
 b=json.loads(z.read('common-reference-probe.json'));eq((b['expectedReference'],b['fee'],b['checked']),(500,120,20))
 cells=b['details'];eq(len(cells),80);seen=set();count=C.Counter()
 for c in cells:
  d,seats,f=c['division'],c['seats'],c['fraction'];k=(d,seats,f);assert k not in seen;seen.add(k)
  assert d in range(4) and seats in (500,1000,1500,2000,2500) and f in (0,.25,.5,1)
  fans=2000+seats*f
  def net(cap):
   gate=min(fans,cap);sponsor=round1000(SPONSOR[d]+60*850+gate*12+50*480);ops=round1000(OPS[LEAGUES[d]]+cap*6+fans*3)
   return 22*sponsor+11*gate*150-22*ops-11*max(0,gate-500)*120
  annual=net(2000+seats)-net(2000);years=seats*1000/annual if annual>0 else None
  eq(annual,c['annualNet']);near(years,c['years'])
  if f==.25: status='OBSERVATION'
  elif f==0: status='PASS' if annual<=T['B5']['noDemandMaxAnnualNet'] else 'FAIL'
  else:
   limits=T['B5']['half' if f==.5 else 'full'];status='FAIL' if years is None else verdict(years,limits['min'],limits['max'])
  eq(status,c['status']);count[status]+=1
 eq(dict(count),{'PASS':60,'OBSERVATION':20});eq(b['b5'],{'passed':60,'failed':0,'observations':20})
 breadth=json.loads(z.read('breadth-probe.json'));eq((breadth['checked'],breadth['alreadySettledChecks'],breadth['status']),(224,4,'PASS'))
 stale=z.read('h1-stale-negative.log').decode();assert 'H1_INJECTED_STALE_PRIMARY' in stale and 'H1-T6 INDEPENDENT_STATE_MISMATCH' in stale
 individual={}
 for mode,t,m in [('ai',385,0),('commercial',84,0),('stadium',128,60)]:
  x=json.loads(z.read(f'individual-{mode}.json'));eq((x['expectedTechnical'],x['expectedMaterial'],x['technical'],x['material']),(t,m,{'PASS':t},{'PASS':m} if m else {}));assert x['technicalOk'] and x['materialOk'] and x['materialComplete']
  individual[mode]={'reportedTechnicalPass':t,'reportedMaterialPass':m}
 return dict(B5=dict(count),reportedBreadthChecks=224,reportedAlreadySettledChecks=4,reportedLeagueProbeCells=20,reportedStaleNegative=True,individual=individual)
def audit_case(z,j,job,T):
 raw=z.read('career.log');rows=[json.loads(line) for line in raw.decode().splitlines() if line.strip()]
 r=only([x['result'] for x in rows if 'result'in x]);d=j['division'];strategy=j['strategy'];prudent=strategy!='aggressive'
 eq((r['division'],r['strategy'],r['seed'],r['stadiumPolicy'],r['r2Recruitment'],r['recoveryMode']),(LEAGUES[d],strategy,j['seed'],j['policy'],'position','reference'))
 n=r['weeks'];eq(r['actualPlayedWeeks'],n);assert type(n)==int and 0<n<=440
 outcome=r['status'];assert outcome in ['complete','bankrupt','blocked']
 if outcome=='complete':eq((n,r['season']),(440,20))
 lg=select(rows,'AP3-R4-dynamic-charge-v1');cs=select(rows,'AP3-R4-cup-scope-charge-v1');ls=select(rows,'AP3-season-ledger-v1');eq((len(lg),len(cs),len(ls)),(n,n,(n+21)//22))
 yr=C.defaultdict(C.Counter);seen=set();negative=[];longest=streak=0;fixtures=homes=charged=0
 for i,(l,c) in enumerate(zip(lg,cs)):
  s,w=i//22+1,i%22+1
  eq((l['season'],l['week'],c['season'],c['week']),(s,w,s,w))
  for k in ('club','fans','capacity','referenceCapacity','fee'):eq(l[k],c[k])
  eq((l['referenceCapacity'],l['fee'],l['foundingCapacity'],l['variant'],l['mode'],l['home']),(500,120,[3000,1800,1000,500][d],'5A','A120',c['leagueHome']))
  gate=min(l['fans'],l['capacity']) if l['home'] else 0
  base=round1000(OPS[l['actualLeague']]+6*l['capacity']+3*l['fans']);extra=max(0,gate-500)*120
  eq((l['attendance'],l['baselineOperations'],l['extra'],l['posted'],l['media']),(gate,base,extra,base+extra,MEDIA[l['actualLeague']]))
  yr[s].update({'expense:operations':base+extra,'income:media_income':l['media'],'income:ticket_sales':gate*150,'home':int(l['home'])})
  h=False;p=0;rec=c['record']
  if rec is not None:
   fixtures+=1;assert rec['isUserMatch'] is True;eq((rec['season'],rec['week']),(s,w));assert rec['fixtureId'] not in seen;seen.add(rec['fixtureId'])
   eq(ROUNDS[rec['round']],w);assert rec['homeTeamId']!=rec['awayTeamId'];assert c['clubId'] in (rec['homeTeamId'],rec['awayTeamId']) and rec['winnerId'] in (rec['homeTeamId'],rec['awayTeamId'])
   h=rec['homeTeamId']==c['clubId'];p=PRIZES[rec['round']] if rec['winnerId']==c['clubId'] else 250000 if rec['round']==5 else 0
  cg=min(c['fans'],c['capacity']) if h else 0;cost=max(0,cg-500)*120;ticket=cg*150
  eq((c['cupHome'],c['attendance'],c['charge'],c['ticketRevenue'],c['postedCount'],c['ticketCount'],c['postedCharge'],c['postedTickets']),(h,cg,cost,ticket,int(h),int(h),cost,ticket))
  eq(c['afterCash']-c['beforeCash'],c['forecastNet']);yr[s].update({'expense:cup_operations':cost,'income:cup_ticket_sales':ticket,'income:cup_prize':p});homes+=h;charged+=(cost>0)
  if c['afterCash']<0:
   negative.append((s,w,c['afterCash']));streak+=1;longest=max(longest,streak)
  else:streak=0
  if i==n-1 or w==22: eq(c['afterCash'],ls[s-1]['closingCash'])
 eq((fixtures,fixtures,sum(y['income:cup_ticket_sales'] for y in yr.values()),sum(y['income:cup_prize'] for y in yr.values())),(r['cupPlayed'],r['r2Balance']['cupKickoffs'],r['gate'],r['pokal']))
 liq=r['liquidityDiagnostic'];eq((len(negative),longest,streak),(r['negativeWeeks'],liq['maxConsecutiveNegative'],liq['negativeStreak']))
 diags=[x for x in rows if x.get('diagnostic')=='A2-D1'];eq([(x['season'],x['week'],x['cash']) for x in diags if x['cash']<0],negative)
 eq((sum(x['cash']<0 and x['debt']==0 for x in diags),sum(x['cash']<0 and x['debt']>0 for x in diags),sum(x['bankrupt'] for x in diags),sum(x['cash']<0 and x['operatingNet']>0 for x in diags)),(liq['negativeWithoutLoan'],liq['negativeWithLoan'],liq['bankruptcyWeeks'],liq['negativeWithPositiveOperatingNet']))
 if outcome=='bankrupt':
  eq(liq['bankruptcyWeeks'],1);assets=r['equity']-r['cash']+r['finalDebt']+max(r['cash'],0);assert assets>=0 and r['equity']<0 and r['equity']<=math.floor(-.5*assets)
 else: eq(liq['bankruptcyWeeks'],0)
 # Annual journals: category totals, complete/partial horizons, continuity, cash and debt.
 annual=[];totalcats=C.Counter()
 for i,l in enumerate(ls):
  s=i+1;w=22 if i!=len(ls)-1 or n%22==0 else n%22
  eq((l['season'],l['week'],l['division'],l['strategy'],l['stadiumPolicy'],l['recoveryMode']),(s,w,d,strategy,j['policy'],'reference'))
  if i: eq(l['openingCash'],ls[i-1]['closingCash'])
  I,E,net=totals(l['byCategory']);eq((net,net,net,0),(l['closingCash']-l['openingCash'],l['cashDelta'],l['ledgerNet'],l['deltaVsSeasonLabel']))
  if w==22: assert I>0 and E>0;eq(yr[s]['home'],11)
  for k,v in yr[s].items():
   if k!='home':eq(v,l['byCategory'].get(k,0))
  totalcats.update(l['byCategory']);eq(l['debt'],totalcats['income:loan']-totalcats['expense:loan_repayment'])
  annual.append((I,E,sums(l['byCategory'],('expense:wages','expense:coach_wages'))))
 # Block stopped before first settlement of season 17: explicitly preserve terminal evidence gap.
 extra_cash=r['cash']-ls[-1]['closingCash'];extra_debt=r['finalDebt']-ls[-1]['debt'];extra_loan=r['loanTotal']-totalcats['income:loan']
 blocks=[x for x in rows if x.get('rosterBlock')]
 if outcome=='blocked':
  eq(len(blocks),1);block=blocks[0];eq((block['cash'],block['squadSize'],block['affordableMarket']),(r['cash'],0,0));eq((block['season'],block['week']),(n//22+1,1))
  assert extra_cash==extra_debt==extra_loan and extra_cash>0
  diagnosis=only([x for x in rows if x.get('reason')=='roster-shortage']);eq((diagnosis['cash'],diagnosis['debt'],diagnosis['equity']),(r['cash'],r['finalDebt'],r['equity']))
  terminal=dict(status='POST-LEDGER-LOAN-BRIDGE-OBSERVED',extraCash=extra_cash,extraDebt=extra_debt,extraLoan=extra_loan,block=block,diagnosis={k:diagnosis[k] for k in ['cash','debt','equity','loanOffer','marketSize','affordableMarket','squadSize','loansEnabledByTestProfile']})
 else:
  eq((extra_cash,extra_debt,extra_loan),(0,0,0));eq(blocks,[]);terminal={'status':'MATCH'}
 # Recompute B1/B2/B3 from raw annual and weekly inputs. No classifier result used.
 windows=[]
 for end in T['B1']['checkpoints']:
  status='INCOMPLETE' if prudent else 'N/A'
  if end*22>n:windows.append(dict(end=end,status=status));continue
  yr5=annual[end-5:end];I=sum(x[0] for x in yr5);E=sum(x[1] for x in yr5);wages=sum(x[2] for x in yr5)
  balance=(I-E)/(I+E);reserve=ls[end-1]['closingCash']/annual[end-1][1]
  bounds=T['B1'].get(strategy);B1=verdict(balance,bounds['min'],bounds['max']) if prudent else 'N/A'
  B2=verdict(reserve,T['B2']['minAnnualExpenseMultiple'],T['B2']['maxAnnualExpenseMultiple']) if prudent else 'N/A'
  windows.append(dict(end=end,I=I,E=E,weightBalance=balance,reserve=reserve,B1=B1,B2=B2,ordinaryMargin=(I-E)/I,wageRatio=wages/I,netCash=ls[end-1]['closingCash']-ls[end-1]['debt'],O=wages/I<T['O']['wageRatioLow'] or wages/I>T['O']['wageRatioHigh']))
 B3=verdict(longest,0,T['B3']['prudentMaxNegativeWeeks' if prudent else 'aggressiveMaxNegativeWeeks'])
 B2career=('PASS' if outcome=='complete' else 'FAIL') if prudent else 'N/A'
 save=only([x for x in rows if x.get('storageRecovery')]);assert save['independentMemoryReference'] and save['activeSaveReadable'] and save['committedSavePoints']>0
 eq(save['committedSavePoints'],save['verifiedCommittedSavePoints']);eq(save['committedSavePoints'],save['primaryWriteCompletions'])
 eq(only([x for x in rows if x.get('regression')=='browser-save-history-backup-restore-reset'])['status'],'passed')
 rb=r['r2Balance'];eq(rb['leagueKickoffs'],n);assert 4<=rb['minimumStarters']<=11
 if j['group']=='stadium':eq((outcome,r['primaryQuotaFailures'],r['quotaRejectedWrites']),('complete',0,0))
 states=[B2career,B3]+[w.get('status') or w['B1'] for w in windows]+[w['B2'] for w in windows if 'B2' in w]
 material='FAIL' if 'FAIL' in states else 'INCOMPLETE' if 'INCOMPLETE' in states else 'PASS'
 if outcome=='blocked':
  eq('result.json' in z.namelist(),False);eq(job['conclusion'],'failure');classification='BLOCKED-NO-CLASSIFIER'
 else:
  report=json.loads(z.read('result.json'));eq((report['revision'],report['job'],report['status']),(REV,j,material))
  detail=report['detail'];eq(detail['status'],material);eq(detail['outcome'],outcome);eq(detail['B2Career']['status'],B2career);eq((detail['B3']['status'],detail['B3']['actual']),(B3,longest))
  eq(len(detail['windows']),4)
  for w,v in zip(windows,detail['windows']):
   eq(w['end'],v['end'])
   if 'status'in w:eq(w['status'],v['status']);continue
   for k in ('I','E','netCash','O'):eq(w[k],v[k])
   for k in ('weightBalance','reserve','ordinaryMargin','wageRatio'):near(w[k],v[k])
   eq((w['B1'],w['B2']),(v['B1']['status'],v['B2']['status']))
  eq(job['conclusion'],'success' if material=='PASS' else 'failure');classification=material
 reasons=[]
 if outcome=='blocked':reasons.append('ROSTER_BLOCK')
 if outcome=='bankrupt':reasons.append('BANKRUPTCY')
 if B2career=='FAIL':reasons.append('B2_CAREER')
 if B3=='FAIL':reasons.append('B3')
 for key,val,limits in [('B1','weightBalance',T['B1'].get(strategy)),('B2','reserve',{'min':T['B2']['minAnnualExpenseMultiple'],'max':T['B2']['maxAnnualExpenseMultiple']})]:
  if limits:
   for direction,op in [('LOW',lambda x:x<limits['min']),('HIGH',lambda x:x>limits['max'])]:
    if any(w.get(key)=='FAIL' and op(w[val]) for w in windows):reasons.append(key+'_'+direction)
 if any(w.get('status')=='INCOMPLETE' for w in windows):reasons.append('MISSING_WINDOWS')
 return dict(job=j,jobId=job['id'],logSha256=sha(raw),reportSha256=sha(z.read('result.json')) if 'result.json'in z.namelist() else None,classification=classification,independentMaterial=material,outcome=outcome,weeks=n,ledgers=len(ls),fullSeasons=n//22,cash=r['cash'],debt=r['finalDebt'],equity=r['equity'],terminal=terminal,checkedLeagueRows=n,checkedCupRows=n,weeklyFingerprint=sha(json.dumps([lg,cs],sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()),homeCupFixtures=homes,chargedCupFixtures=charged,cupFixtures=fixtures,cupOperations=totalcats['expense:cup_operations'],cupTickets=totalcats['income:cup_ticket_sales'],cupPrizes=totalcats['income:cup_prize'],ordinaryIncome=sums(totalcats,INC),ordinaryExpenses=sums(totalcats,EXP),totalCategories=dict(totalcats),longestNegative=longest,negativeWeeks=len(negative),B3=B3,B2Career=B2career,windows=windows,reasons=reasons,reportedSavePoints=save['committedSavePoints'])
def main():
 raw,artfile,jobsfile,mfile,pfile,out=map(pathlib.Path,sys.argv[1:]);m=json.loads(mfile.read_bytes());eq(sha(mfile.read_bytes()),MANIFEST_SHA);T=m['thresholds'];plan=json.loads(pfile.read_bytes());eq(plan['manifestHash'],MANIFEST_SHA)
 expected=expected_jobs(m);eq(len(expected),72);eq({j['id']:j for j in plan['jobs'] if j['group'] in ('economy','stadium')},expected);eq(len(plan['jobs']),120)
 jobs=json.loads(jobsfile.read_text());jobmap={x['name']:x for x in jobs if x['name'] in expected};eq(set(jobmap),set(expected));assert all(x['head_sha']==REV and x['run_id']==RUN and x['status']=='completed' for x in jobs)
 artifacts=json.loads(artfile.read_text());eq(len(artifacts),73);eq(len({a['id'] for a in artifacts}),73);eq({a['name'] for a in artifacts},{'candidate-'+n for n in expected}|{'ap3-candidate-preflight'})
 cases=[];probe=None
 for a in artifacts:
  eq((a['run'],a['revision'],a['expired']),(RUN,REV,False));b=(raw/f"{a['id']}.zip").read_bytes();eq((len(b),'sha256:'+sha(b)),(a['size'],a['digest']))
  with zipfile.ZipFile(raw/f"{a['id']}.zip") as z:
   assert z.testzip() is None
   if a['name']=='ap3-candidate-preflight':probe=audit_probe(z,T);continue
   name=a['name'].removeprefix('candidate-')
   try:c=audit_case(z,expected[name],jobmap[name],T)
   except Exception as e:raise AssertionError(name) from e
   c['artifactId']=a['id'];c['zipSha256']=sha(b);cases.append(c)
 cases.sort(key=lambda c:c['job']['id'])
 counts={'archiveHashes':len(artifacts),'scenarios':len(cases),'byClassification':dict(C.Counter(c['classification'] for c in cases)),'outcomes':dict(C.Counter(c['outcome'] for c in cases)),'groups':{g:dict(C.Counter(c['classification'] for c in cases if c['job']['group']==g)) for g in ('economy','stadium')},'strategies':{s:dict(C.Counter(c['classification'] for c in cases if c['job']['strategy']==s)) for s in ('cautious','balanced','aggressive')},'byReason':dict(C.Counter(r for c in cases for r in c['reasons']))}
 for key in ('weeks','ledgers','fullSeasons','checkedLeagueRows','checkedCupRows','cupFixtures','homeCupFixtures','chargedCupFixtures','cupOperations','cupTickets','cupPrizes','negativeWeeks','reportedSavePoints'):counts[key]=sum(c[key] for c in cases)
 counts['B3']=dict(C.Counter(c['B3'] for c in cases));counts['B2Career']=dict(C.Counter(c['B2Career'] for c in cases))
 for k in ('B1','B2'):counts[k]=dict(C.Counter(w.get(k,w.get('status')) for c in cases for w in c['windows']))
 counts['byDivision']={str(d):dict(C.Counter(c['classification'] for c in cases if c['job']['division']==d)) for d in range(4)}
 counts['bySeed']={s:dict(C.Counter(c['classification'] for c in cases if c['job']['seed']==s)) for s in sorted({c['job']['seed'] for c in cases})}
 counts['byPolicy']={s:dict(C.Counter(c['classification'] for c in cases if c['job']['policy']==s)) for s in ('legacy','hold','expand','adapt')}
 groups=C.defaultdict(list)
 for c in cases:groups[c['weeklyFingerprint']].append(c['job']['id'])
 counts['distinctRecordedWeeklyTrajectories']=len(groups)
 duplicates=[sorted(v) for v in groups.values() if len(v)>1]
 for d,seed in itertools.product(range(4),m['plannedMatrices']['economy']['seeds']):
  prefix=f'd{d}-balanced-{seed}-s20-'
  a=only([c for c in cases if c['job']['id']=='economy-'+prefix+'legacy'])
  b=only([c for c in cases if c['job']['id']=='stadium-'+prefix+'hold'])
  eq(a['weeklyFingerprint'],b['weeklyFingerprint'])
 counts['legacyHoldIdenticalPairs']=12
 counts['byCheckPoint']={str(end):{k:dict(C.Counter(w.get(k,w.get('status')) for c in cases for w in c['windows'] if w['end']==end)) for k in ('B1','B2')} for end in [5,10,15,20]}
 eq(counts['byClassification'],{'PASS':16,'FAIL':55,'BLOCKED-NO-CLASSIFIER':1})
 result=dict(kind='AP3-RV13-v1',status='VERIFIED_WITH_EXPLICIT_TERMINAL_EVIDENCE_GAP',run=RUN,revision=REV,manifestSha256=MANIFEST_SHA,planSha256=sha(pfile.read_bytes()),counts=counts,duplicateWeeklyTrajectoryGroups=duplicates,probe=probe,cases=cases,limitations=['Independent recomputation from recorded data, not game-engine replay or a native device test.','All 72 original GitHub job conclusions accounted for; one blocked run has terminal cash/debt bridge supported by summaries, but no detailed post-last-settlement journal or classifier result.','H5/P10 not run; no final AP3 acceptance. Some economy legacy and hold cases produce identical trajectories; 72 IDs are not necessarily 72 statistically independent underlying careers.','Reported storage/technical evidence is cross-checked, not reproduced.'])
 out.write_text(json.dumps(result,ensure_ascii=False,indent=2,sort_keys=True)+'\n');print(json.dumps(counts,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
