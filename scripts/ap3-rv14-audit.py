"""Reproducible RV14 raw diagnostic audit, no simulation or acceptance classifier.
Usage: python SCRIPT DIAG_RAW RV13_RAW REGISTER MANIFEST PLAN RV13_RESULTS RUNNER GENERATOR OUT
Place ap3-rv13-audit.py and ap3-rv13-root-cause.py beside SCRIPT (frozen prior audit helpers).
"""
import collections as C, copy, hashlib, json, math, pathlib as P, runpy, subprocess, sys, tempfile, zipfile
assert __debug__
old=runpy.run_path(str(P.Path(__file__).with_name('ap3-rv13-audit.py')))
for key in ('sha','eq','near','only','select','sums','round1000','verdict','totals','LEAGUES','OPS','MEDIA','ROUNDS','PRIZES','INC','EXP'):
 globals()[key]=old[key]
aggregate=runpy.run_path(str(P.Path(__file__).with_name('ap3-rv13-root-cause.py')))['aggregate']
RUN=52072534753; REV='c1c28df20db2119e5e944db2c525942d8936e4f2'
def flagged(rows,k):return [x for x in rows if x.get(k)]
def loadrows(b):return [json.loads(l) for l in b.splitlines() if l.strip()]
def audit(rows,plan,T):
 id=plan['id'];d,st,seed,y,_,policy=plan['args'];d=int(d);y=int(y);n=y*22
 r=only([x['result'] for x in rows if 'result'in x])
 eq((r['division'],r['strategy'],r['seed'],r['stadiumPolicy'],r['r2Recruitment'],r['recoveryMode']),(LEAGUES[d],st,seed,policy,'position','reference'))
 eq((r['weeks'],r['actualPlayedWeeks'],r['season'],r['status']),(n,n,y if y==20 else y+1,'complete' if y==20 else 'partial'))
 lg=select(rows,'AP3-R4-dynamic-charge-v1');cs=select(rows,'AP3-R4-cup-scope-charge-v1');ls=select(rows,'AP3-season-ledger-v1');eq((len(lg),len(cs),len(ls)),(n,n,y))
 yr=C.defaultdict(C.Counter);seen=set();negative=[];longest=streak=0;fixtures=homes=0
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
  eq(c['afterCash']-c['beforeCash'],c['forecastNet']);yr[s].update({'expense:cup_operations':cost,'income:cup_ticket_sales':ticket,'income:cup_prize':p});homes+=h
  if c['afterCash']<0:
   negative.append((s,w,c['afterCash']));streak+=1;longest=max(longest,streak)
  else:streak=0
  if w==22:eq(c['afterCash'],ls[s-1]['closingCash'])
 eq((fixtures,fixtures,sum(y['income:cup_ticket_sales'] for y in yr.values()),sum(y['income:cup_prize'] for y in yr.values())),(r['cupPlayed'],r['r2Balance']['cupKickoffs'],r['gate'],r['pokal']))
 liq=r['liquidityDiagnostic'];eq((len(negative),longest,streak),(r['negativeWeeks'],liq['maxConsecutiveNegative'],liq['negativeStreak']))
 diags=[x for x in rows if x.get('diagnostic')=='A2-D1'];eq([(x['season'],x['week'],x['cash']) for x in diags if x['cash']<0],negative)
 eq((sum(x['cash']<0 and x['debt']==0 for x in diags),sum(x['cash']<0 and x['debt']>0 for x in diags),sum(x['bankrupt'] for x in diags),sum(x['cash']<0 and x['operatingNet']>0 for x in diags)),(liq['negativeWithoutLoan'],liq['negativeWithLoan'],0,liq['negativeWithPositiveOperatingNet']))
 eq(liq['bankruptcyWeeks'],0)
 annual=[];totalcats=C.Counter()
 for i,l in enumerate(ls):
  s=i+1;eq((l['season'],l['week'],l['division'],l['strategy'],l['stadiumPolicy'],l['recoveryMode']),(s,22,d,st,policy,'reference'))
  if i:eq(l['openingCash'],ls[i-1]['closingCash'])
  I,E,net=totals(l['byCategory']);eq((net,net,net,0),(l['closingCash']-l['openingCash'],l['cashDelta'],l['ledgerNet'],l['deltaVsSeasonLabel']))
  assert I>0 and E>0;eq(yr[s]['home'],11)
  for k,v in yr[s].items():
   if k!='home':eq(v,l['byCategory'].get(k,0))
  totalcats.update(l['byCategory']);eq(l['debt'],totalcats['income:loan']-totalcats['expense:loan_repayment'])
  annual.append((I,E))
 eq((r['cash'],r['finalDebt'],r['loanTotal'],r['stadium'],r['players']),(ls[-1]['closingCash'],ls[-1]['debt'],totalcats['income:loan'],ls[-1]['stadiumCapacity'],ls[-1]['squadSize']))
 eq(flagged(rows,'rosterBlock'),[])
 term=only(select(rows,'RCA13-terminal-evidence'));eq((term['lastLedgerSeason'],term['openingCash'],term['closingCash'],term['terminalNet'],term['terminalEntries']),(y,r['cash'],r['cash'],0,[]))
 assert 0<=term['diagRejected']<=term['diagEvaluated']
 windows=[]
 for end in T['B1']['checkpoints']:
  if end>y or st=='aggressive':continue
  I=sum(a[0] for a in annual[end-5:end]);E=sum(a[1] for a in annual[end-5:end]);b=(I-E)/(I+E);res=ls[end-1]['closingCash']/annual[end-1][1]
  bounds=T['B1'][st];windows.append({'end':end,'balance':b,'reserve':res,'B1':verdict(b,bounds['min'],bounds['max']),'B2':verdict(res,T['B2']['minAnnualExpenseMultiple'],T['B2']['maxAnnualExpenseMultiple'])})
 retire=flagged(rows,'retirementAudit');academy=flagged(rows,'academyTransitionAudit');recruit=flagged(rows,'recruitmentOutcome');pre=flagged(rows,'rootCauseAudit')
 contract=select(rows,'R2-match-contract-v1');played=select(rows,'R2-match-played-v1')
 eq([len(x) for x in (retire,academy,recruit,pre,contract,played)],[y]*6)
 for i,(t,a,q,p,k,m,l) in enumerate(zip(retire,academy,recruit,pre,contract,played,ls)):
  s=i+1;eq([x['season'] for x in (t,a,q,p,k,m,l)],[s]*7)
  eq((t['week'],t['before']-t['after'],t['after'],t['cash']),(22,t['retired'],l['squadSize'],l['closingCash']))
  eq(a['after']-a['before'],a['signed']);eq(q['before'],len(p['squadAges']));assert q['after']>=q['before']
  for x in (k,m):eq((x['week'],x['r2Recruitment'],x['naturalMissing']),(1,'position',[]))
  for f in ('club','headcount','contract'):eq(k[f],m[f])
  con=k['contract'];eq((con['playable'],con['starters'],sum(con['chains'].values())),(True,11,11));assert k['headcount']>=11 and set(con['chains'])=={'GK','DF','MF','FW'} and min(con['chains'].values())>=1
 eq((sum(t['retired'] for t in retire),sum(a['signed'] for a in academy)),(r['retired'],r['academySignings']))
 checks=flagged(rows,'economicCheckpoint');eq([x['season'] for x in checks],[s for s in (1,5,10,15,20) if s<=y])
 cats={'cumulativeSponsorIncome':'income:sponsor','cumulativeMediaIncome':'income:media_income','cumulativeTicketIncome':'income:ticket_sales','cumulativeWages':'expense:wages','cumulativeOperations':'expense:operations'}
 for x in checks:
  s=x['season'];l=ls[s-1];eq((x['cash'],x['debt'],x['squadSize'],x['equity']),(l['closingCash'],l['debt'],l['squadSize'],x['cash']+x['stadiumBookValue']+x['squadValue']-x['debt']))
  for k,c in cats.items():eq(x[k],sum(t['byCategory'].get(c,0) for t in ls[:s]))
 rb=r['r2Balance'];eq((rb['leagueKickoffs'],rb['minimumStarters'],rb['belowElevenWeeks'],rb['naturalGapWeeks'],rb['tacticalRepairMatches']),(n,11,0,0,0));eq(rb['missingNaturalWeeks'],dict(GK=0,DF=0,MF=0,FW=0))
 save=only(flagged(rows,'storageRecovery'));assert save['activeSaveReadable'] and save['independentMemoryReference'] and save['verifiedSavePoints']>=save['committedSavePoints']>0
 eq((save['committedSavePoints'],save['quotaRejectedWrites'],save['primaryQuotaRetries'],r['quotaRejectedWrites'],r['primaryQuotaFailures']),(save['verifiedCommittedSavePoints'],0,0,0,0));eq(save['committedSavePoints'],save['primaryWriteCompletions'])
 eq(only([x for x in rows if x.get('regression')=='browser-save-history-backup-restore-reset'])['status'],'passed')
 decisions=[]
 if id=='D1':
  assert term['diagRejected']>0
 elif id=='D2':
  decisions=select(rows,'RCA13-D2-reserve-decision');eq(len({x['season'] for x in decisions}),len(decisions))
  for x in decisions:
   s=x['season'];assert x['demand']>x['capacity'];eq(x['week'],1)
   need=max(2000000,.25*22*x['ordinaryWeeklyExpenses']);cash=x['postCash']-22*max(0,-x['averageWeekNet'])
   eq((x['required'],x['conservativeProjectedCash'],x['allowed']),(need,cash,cash>=need))
   eq(ls[s-1]['byCategory'].get('expense:stadium_upgrade',0),500000*int(x['allowed']))
   eq(ls[s-1]['stadiumCapacity'],x['capacity']+500*int(x['allowed']))
  eq((term['diagEvaluated'],term['diagRejected']),(len(decisions),sum(not x['allowed'] for x in decisions)))
 elif id=='D3':
  decisions=select(rows,'RCA13-D3-purchase-rank')
  cohort=lambda age: 0 if age<25 else 1 if age<30 else 2 if age<35 else 3
  for i,p in enumerate(pre):
   ages=[a['age'] for a in p['squadAges']];spent=0;count=0
   for x in [a for a in decisions if a['season']==i+1]:
    eq(x['week'],1);eq(x['cohortCount'],sum(cohort(a)==cohort(x['age']) for a in ages));near(x['weightedRank'],x['baseRank']*(1+x['cohortCount']))
    if x['bought']:ages.append(x['age']);spent+=x['price'];count+=1
   eq((spent,count),(ls[i]['byCategory'].get('expense:player_purchase',0),recruit[i]['after']-recruit[i]['before']))
  eq((term['diagEvaluated'],term['diagRejected']),(len(decisions),sum(x['cohortCount']>0 for x in decisions)))
 elif id=='D4':
  decisions=select(rows,'RCA13-D4-payback-decision');eq(len(decisions),y)
  for i,x in enumerate(decisions):
   eq((x['season'],x['week']),(i+1,1))
   cash=recruit[i]['cashAfter'];eligible=cash-2500000>=3000000 and x['demand']>=x['capacity'];eq(x['otherwiseEligible'],eligible)
   # Compare recorded net to capped additional demand: 30/2 gate yield + rounded sponsorship - 15k OPS.
   added=max(0,min(2500,x['demand']-x['capacity']))
   assert x['netChange'] in (15*added+1000*math.floor(12*added/1000)-15000,15*added+1000*math.ceil(12*added/1000)-15000)
   pay=math.ceil(2500000/x['netChange']) if x['netChange']>0 else None;eq(x['paybackWeeks'],pay)
   eq((x['oldRule'],x['newRule']),(x['otherwiseEligible'] and pay is not None and pay<=44,x['otherwiseEligible'] and pay is not None and pay<=66))
   eq(ls[i]['byCategory'].get('expense:stadium_upgrade',0),2500000*int(x['newRule']));eq(ls[i]['stadiumCapacity'],x['capacity']+2500*int(x['newRule']))
  eq((term['diagEvaluated'],term['diagRejected']),(sum(x['otherwiseEligible'] for x in decisions),sum(x['otherwiseEligible'] and not x['newRule'] for x in decisions)))
 return {'years':y,'weeks':n,'cupFixtures':fixtures,'homeCupFixtures':homes,'kickoffPairs':y,'terminal':term,'windows':windows,'reportedSavePoints':save['committedSavePoints'],'retired':r['retired'],'maxRetiredOneSettlement':max(x['retired'] for x in retire),'academySignings':r['academySignings'],'finalPlayers':r['players'],'negativeWeeks':len(negative),'firstNegative':negative[0] if negative else None,'maxConsecutiveNegative':longest,'B3Observed':verdict(longest,0,T['B3']['aggressiveMaxNegativeWeeks' if st=='aggressive' else 'prudentMaxNegativeWeeks']),'bridge':aggregate(ls),'decisions':decisions,'firstRecruitment':recruit[0]}
def main():
 raw,br,reg,manifest,planfile,prior,runner,generator,out=map(P.Path,sys.argv[1:])
 p=json.loads(planfile.read_bytes());T=json.loads(manifest.read_bytes())['thresholds'];register=json.loads(reg.read_bytes());base=json.loads(prior.read_bytes())
 eq(sha(manifest.read_bytes()),old['MANIFEST_SHA']);eq(sha(prior.read_bytes()),p['rv13Sha256'])
 eq(sha(planfile.read_bytes()),'d780285576232552ffaeef8f904a369b35509d13d1a7809f2816136c06ccbc20')
 blob=lambda b:hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
 eq(blob(generator.read_bytes()),'3ad24c904535251d33c297cf3f341b576d4f17fb');eq(blob(runner.read_bytes()),p['referenceRunnerBlob'])
 eq(len(register['jobs']),5);eq({x['name'] for x in register['jobs']},{'plan',*[f'D{i} - diagnostic only' for i in range(1,5)]})
 for j in register['jobs']:
  eq((j['status'],j['conclusion'],j['run_id'],j['head_sha']),('completed','success',RUN,REV))
  assert all(s['status']=='completed' and s['conclusion']=='success' for s in j['steps'])
 eq((register['sourceComparison']['base'],register['sourceComparison']['head'],register['sourceComparison']['behind']),(p['revision'],REV,0));eq(len(register['sourceComparison']['files']),16);assert all(x['status']=='added' for x in register['sourceComparison']['files'])
 cases={};negatives=[];eq(len(register['artifacts']),4)
 for f in p['cases']:
  id=f['id'];a=only([a for a in register['artifacts'] if a['name']=='rca13-diagnostic-'+id]);eq((a['run'],a['revision'],a['expired']),(RUN,REV,False))
  path=raw/f"{a['id']}.zip";eq((path.stat().st_size,'sha256:'+sha(path.read_bytes())),(a['size'],a['digest']))
  with zipfile.ZipFile(path) as z, tempfile.TemporaryDirectory() as td:
   eq(z.testzip(),None);eq(sorted(z.namelist()),sorted(['career.log','generated-'+id+'.ts','log.sha256','process-exit-code.txt','revision.txt','variant.json']))
   eq(z.read('revision.txt').decode().strip(),REV);eq(z.read('process-exit-code.txt').strip(),b'0')
   v=json.loads(z.read('variant.json'));g=P.Path(td)/'generated.ts';m=P.Path(td)/'meta.json'
   subprocess.run([sys.executable,str(generator),str(runner),id,str(g),str(m)],check=True)
   eq(z.read('generated-'+id+'.ts'),g.read_bytes());eq(v,json.loads(m.read_bytes()));eq(sha(g.read_bytes()),f['generatedSha256'])
   log=z.read('career.log');eq(sha(log),z.read('log.sha256').decode().split()[0]);rows=loadrows(log)
  c=audit(rows,f,T)
  b=only([x for x in base['cases'] if x['job']['id']==f['baseJob']]);eq((b['artifactId'],b['zipSha256'],b['logSha256']),(f['baseArtifactId'],f['baseZipSha256'],f['baseLogSha256']))
  bp=br/f"{b['artifactId']}.zip";eq(sha(bp.read_bytes()),b['zipSha256'])
  with zipfile.ZipFile(bp) as z:
   eq(z.testzip(),None);bl=z.read('career.log');eq(sha(bl),b['logSha256']);brows=loadrows(bl)
   actual=old['audit_case'](z,b['job'],{'id':b['jobId'],'conclusion':'success' if b['classification']=='PASS' else 'failure'},T)
   eq(actual,{k:v for k,v in b.items() if k not in ('artifactId','zipSha256')})
  eq(flagged(rows,'rootCauseAudit')[0],flagged(brows,'rootCauseAudit')[0])
  y=15 if id=='D3' else c['years'];ref=aggregate(select(brows,'AP3-season-ledger-v1')[:y]);now=aggregate(select(rows,'AP3-season-ledger-v1')[:y])
  fields=('ordinaryNet','cupNet','playerNet','stadiumUpgrade','facilityUpgrade','loanPrincipalNet','interest','closing')
  delta={k:now[k]-ref[k] for k in fields};eq(sum(delta[k] for k in fields[:-1]),delta['closing'])
  bn=[(x['season'],x['week'],x['afterCash']) for x in select(brows,'AP3-R4-cup-scope-charge-v1')[:y*22] if x['afterCash']<0]
  c.update(referenceMatchedNegativeWeeks=len(bn),referenceMatchedFirstNegative=bn[0] if bn else None,artifactId=a['id'],zipSha256=a['digest'].split(':')[1],logSha256=sha(log),generatedSha256=f['generatedSha256'],baseJob=b['job']['id'],baseLogSha256=b['logSha256'],baseZipSha256=b['zipSha256'],referenceOutcome=b['outcome'],referenceRetired=sum(x['retired'] for x in flagged(brows,'retirementAudit')),referenceMaxRetiredOneSettlement=max(x['retired'] for x in flagged(brows,'retirementAudit')),referenceFirstRecruitment=flagged(brows,'recruitmentOutcome')[0],referenceWindows=b['windows'],matchedHorizonYears=y,referenceBridge=ref,matchedVariantBridge=now,delta=delta)
  for label,kind,key in [('media','AP3-R4-dynamic-charge-v1','media'),('cup scope','AP3-R4-cup-scope-charge-v1','postedCharge'),('annual ledger','AP3-season-ledger-v1','closingCash'),('terminal','RCA13-terminal-evidence','terminalNet'),('kickoff','R2-match-played-v1','headcount')]:
   bad=copy.deepcopy(rows);select(bad,kind)[0][key]+=1
   try:audit(bad,f,T)
   except AssertionError:negatives.append(id+':'+label)
   else:raise AssertionError(('undetected',id,label))
  if id in ('D2','D3','D4'):
   bad=copy.deepcopy(rows);kind,key={'D2':('RCA13-D2-reserve-decision','required'),'D3':('RCA13-D3-purchase-rank','cohortCount'),'D4':('RCA13-D4-payback-decision','netChange')}[id];select(bad,kind)[0][key]+=1
   try:audit(bad,f,T)
   except AssertionError:negatives.append(id+':decision')
   else:raise AssertionError(('undetected',id,'decision'))
  cases[id]=c
 out.write_text(json.dumps({'scope':'RV14 diagnostic archive audit, not AP3 acceptance','run':RUN,'revision':REV,'sourceRegisterSha256':sha(reg.read_bytes()),'cases':cases,'negativeControls':negatives,'counts':{k:sum(c[k] for c in cases.values()) for k in ('years','weeks','cupFixtures','kickoffPairs','reportedSavePoints')},'limitations':['Logged forecast inputs and full alternative candidate ordering cannot be independently regenerated from partial state logs.','Only season-first kickoff pairs and consistency of reported storage counters independently checked; not browser replay.','One matched seed per diagnostic, D1 and D2 shortened by design; no general acceptance.']},indent=2,sort_keys=True)+'\n')
if __name__=='__main__':main()
