"""Matched D1-D4 preliminary evidence for R consolidation; not complete new RV.
Usage: python SCRIPT RAW_DIR FROZEN_PLAN STATIC_BASELINES OUTPUT
"""
from pathlib import Path
import collections,json,hashlib,sys,zipfile,runpy
assert __debug__
raw,planpath,basepath,output=map(Path,sys.argv[1:])
sha=lambda x:hashlib.sha256(x).hexdigest()
plan=json.loads(planpath.read_bytes());base=json.loads(basepath.read_bytes())
assert sha(basepath.read_bytes())==plan['staticEvidenceSha256']=='beb0c298cb94eb51a90dc715b9150a87cca62b8a1a627c8cf7ac038f35399a0c'
# Reuse the independent, hash-checked RCA13 ledger bridge routine, not the acceptance classifier.
aggregate=runpy.run_path(str(Path(__file__).with_name('ap3-rv13-root-cause.py')))['aggregate']
out={}
for i,id,artifact,expectedzip in [(0,'D1',17961555166,'fa92118a3408e150d3760766f95d0ddd89308bd88f5c5fcc653a76e82599697e'),(1,'D2',17960438784,'9acf058c9c047f71fbe8a9c6e1f9ad868051a1bfa01e1665726ab8ebac46704b'),(2,'D3',17961555834,'70a097badc04d5d65fe7027fe95107efbd35de7d317047803593cd88f65eec3b'),(3,'D4',17961112884,'b713f2b3d0dd0eeab83f84892c9c305ded8f0df67724857c94452a0be8fa6d82')]:
 p=raw/(str(artifact)+'.zip');assert sha(p.read_bytes())==expectedzip
 c=plan['cases'][i];b=base['baselines'][i];assert (c['id'],c['baseJob'],c['baseZipSha256'],c['baseLogSha256'])==(id,b['job']['id'],b['zipSha256'],b['logSha256'])
 with zipfile.ZipFile(p) as z:
  assert z.testzip() is None
  assert z.read('revision.txt').decode().strip()=='c1c28df20db2119e5e944db2c525942d8936e4f2'
  v=json.loads(z.read('variant.json'));assert v['id']==id and v['diagnosticOnly'] is True and v['sourceBlob']==plan['referenceRunnerBlob']
  assert v['args']==c['args'] and sha(z.read('generated-'+id+'.ts'))==v['generatedSha256']==c['generatedSha256']
  log=z.read('career.log');assert sha(log)==z.read('log.sha256').decode().split()[0]
  assert z.read('process-exit-code.txt').strip()==b'0'
 rows=[json.loads(line) for line in log.decode().splitlines() if line.strip()]
 r=[l['result'] for l in rows if 'result' in l];assert len(r)==1;r=r[0]
 y=int(c['args'][3]);assert (r['weeks'],r['actualPlayedWeeks'],r['season'],r['status'],r['strategy'],r['seed'],r['stadiumPolicy'],r['r2Recruitment'],r['recoveryMode'])==(22*y,22*y,y if y==20 else y+1,'complete' if y==20 else 'partial',c['args'][1],c['args'][2],c['args'][5],'position','reference')
 assert next(l for l in rows if l.get('rootCauseAudit') and l['season']==1)==b['firstPreRecruitment']
 ld=[l for l in rows if l.get('kind')=='AP3-season-ledger-v1'];assert len(ld)==y
 ls=[l for l in rows if l.get('kind')=='AP3-R4-dynamic-charge-v1'];cs=[l for l in rows if l.get('kind')=='AP3-R4-cup-scope-charge-v1'];assert len(ls)==len(cs)==22*y
 ys=collections.defaultdict(collections.Counter);negative=[]
 for n,(l,s) in enumerate(zip(ls,cs)):
  t,w=n//22+1,n%22+1;assert (l['season'],l['week'],s['season'],s['week'])==(t,w,t,w)
  assert l['fans']==s['fans'] and l['capacity']==s['capacity'] and l['home']==s['leagueHome']
  assert l['fee']==s['fee']==120 and l['referenceCapacity']==s['referenceCapacity']==500
  gate=min(l['fans'],l['capacity']) if l['home'] else 0
  home=s['record'] is not None and s['record']['homeTeamId']==s['clubId']
  cupgate=min(s['fans'],s['capacity']) if home else 0
  lf=max(0,gate-500)*120;cf=max(0,cupgate-500)*120
  assert (l['attendance'],l['extra'],l['posted'])==(gate,lf,l['baselineOperations']+lf)
  assert (s['cupHome'],s['attendance'],s['charge'],s['postedCharge'],s['ticketRevenue'],s['postedTickets'],s['postedCount'],s['ticketCount'])==(home,cupgate,cf,cf,cupgate*150,cupgate*150,int(home),int(home))
  assert s['afterCash']-s['beforeCash']==s['forecastNet']
  ys[t].update({'expense:operations':l['posted'],'income:media_income':l['media'],'income:ticket_sales':gate*150,'expense:cup_operations':cf,'income:cup_ticket_sales':cupgate*150})
  if s['afterCash']<0:negative.append((t,w,s['afterCash']))
  if w==22:assert s['afterCash']==ld[t-1]['closingCash']
 assert len(negative)==r['negativeWeeks']
 for i,l in enumerate(ld):
  assert (l['season'],l['week'])==(i+1,22)
  if i:assert l['openingCash']==ld[i-1]['closingCash']
  a=aggregate([l]);assert a['closing']-a['opening']==l['cashDelta']==l['ledgerNet'] and l['deltaVsSeasonLabel']==0
  for k,val in ys[i+1].items():assert val==l['byCategory'].get(k,0)
 a=aggregate(ld);assert a['closing']==r['cash'] and a['loanPrincipalNet']==r['finalDebt']
 term=next(l for l in rows if l.get('kind')=='RCA13-terminal-evidence')
 assert term['openingCash']==term['closingCash']==r['cash'] and term['terminalNet']==0 and term['terminalEntries']==[]
 save=next(l for l in rows if l.get('storageRecovery'));assert save['activeSaveReadable'] and save['independentMemoryReference'] and save['committedSavePoints']==save['verifiedCommittedSavePoints']==save['primaryWriteCompletions']
 assert next(l for l in rows if l.get('regression')=='browser-save-history-backup-restore-reset')['status']=='passed'
 yr=aggregate(ld[-1:])
 # D3 original is blocked S17; compare completed checkpoints through S15,
 # never subtract different horizons as if they were like for like.
 compare_y=15 if id=='D3' else y
 compare_a=aggregate(ld[:compare_y])
 ref=b['firstLedger'] if y==1 else next(w['cumulative'] for w in b['windows'] if w['end']==compare_y)
 delta={k:compare_a[k]-ref[k] for k in ('ordinaryNet','cupNet','playerNet','stadiumUpgrade','facilityUpgrade','loanPrincipalNet','interest','closing')}
 assert sum(v for k,v in delta.items() if k!='closing')==delta['closing']
 first=next(l for l in rows if l.get('recruitmentOutcome') and l['season']==1)
 windows=[]
 for end in (5,10,15,20):
  if end>y:continue
  yrend=aggregate(ld[end-1:end]);five=aggregate(ld[end-5:end])
  balance=(five['I']-five['E'])/(five['I']+five['E']);reserve=yrend['closing']/yrend['E']
  bounds={'balanced':(-.05,.10),'cautious':(0,.15)}[r['strategy']]
  windows.append({'end':end,'ordinaryMargin':(five['I']-five['E'])/five['I'],'weightBalance':balance,'B1':'PASS' if bounds[0]<=balance<=bounds[1] else 'FAIL','reserve':reserve,'B2':'PASS' if .25<=reserve<=3 else 'FAIL','closingCash':yrend['closing']})
 retired=[l for l in rows if l.get('retirementAudit')]
 assert sum(l['retired'] for l in retired)==r['retired']
 assert r['r2Balance']['leagueKickoffs']==r['weeks'] and r['r2Balance']['minimumStarters']>=4
 longest=streak=0
 for s in cs:
  streak=streak+1 if s['afterCash']<0 else 0
  longest=max(longest,streak)
 assert longest==r['liquidityDiagnostic']['maxConsecutiveNegative']
 out[id]={'artifactId':artifact,'zipSha256':expectedzip,'logSha256':sha(log),'generatedSha256':v['generatedSha256'],'baseJob':b['job']['id'],'baseLogSha256':b['logSha256'],'matchedLoggedInitialState':True,'weeks':22*y,'years':y,'variantBridge':a,'matchedHorizonYears':compare_y,'matchedVariantBridge':compare_a,'referenceBridge':ref,'delta':delta,'windows':windows,'careerStatus':r['status'],'retired':r['retired'],'maxRetiredOneSettlement':max(l['retired'] for l in retired),'academySignings':r['academySignings'],'finalPlayers':r['players'],'stadiumCapacity':r['stadium'],'maxConsecutiveNegative':longest,'referenceWindows':[{k:w[k] for k in ('end','reserve','B1','B2')} for w in b['windows']],'B2LastYear':a['closing']/yr['E'],'firstNegative':negative[0] if negative else None,'negativeWeeks':len(negative),'firstRecruitment':first,'terminal':term,'reportedSavePoints':save['committedSavePoints'],'reportedBrowserPass':True,'stadiumDecisions':[l for l in rows if l.get('kind') in ('RCA13-D2-reserve-decision','RCA13-D4-payback-decision')]}
output.write_text(json.dumps({'scope':'Four completed diagnostic artifacts; matched preliminary accounting/control analysis, not final full RV or formal acceptance','run':52072534753,'revision':'c1c28df20db2119e5e944db2c525942d8936e4f2','cases':out},indent=2,sort_keys=True)+'\n')
