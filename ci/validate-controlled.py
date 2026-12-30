import json,pathlib,hashlib,sys
ev=pathlib.Path(sys.argv[1]);id=sys.argv[2];out=pathlib.Path(sys.argv[3])
sha=lambda b:hashlib.sha256(b).hexdigest()
read=lambda p:json.loads((ev/p).read_text())
rev='31b555cb129a1d9bf08a101dbabd60ce88d995a9'
base=read('checkpoint.json');fix=read('controlled/fixture.json');opening=read('controlled/after-retirement.json');filled=read('controlled/after-recruitment.json');final=read('controlled/after-first-week.json')
m=read('controlled/manifest.json');r=read('controlled/report.json')
n=read(f'{id}/manifest-final.json');nr=read(f'{id}.p10.json');audit=read(f'{id}.audit.json')
assert n['revision']==r['sourceRevision']==m['sourceRevision']==rev and n['scenarioId']==id and r['division']==n['scenario']['division']
assert nr['status']=='PASS' and audit['rawIntegrity']=='PASS' and audit['accountingReconciled'] and audit['primaryAndMemoryVerified'] and audit['settledRows']==132
assert r['status']=='PASS' and r['checkpointSha256']==m['checkpointSha256']==sha((ev/'checkpoint.json').read_bytes())
for pre,manifest in [(id+'/',n),('controlled/',m)]:
 for f in manifest['files']:
  b=(ev/(pre+f['name'])).read_bytes();assert len(b)==f['bytes'] and sha(b)==f['sha256']
assert (base['season'],base['week'])==(5,22) and (opening['season'],opening['week'])==(6,1) and (final['season'],final['week'])==(6,2)
bp=base['squad']['players'];fp=fix['squad']['players'];op=opening['squad']['players'];fl=filled['squad']['players']
assert set(bp)==set(fp) and len(op)==10 and 11<=len(fl)<=22
retired=set(bp)-set(op);assert len(retired)==r['retired']
for i,p in fp.items():
 assert p['age']==(39 if i in retired else bp[i]['age'])
 p['age']=bp[i]['age']
assert base==fix
assert set(fl)-set(op)==set(r['acquired']) and r['filled']==11 and len(set(filled['startingLineup']) & set(fl))==11
assert r['actualLeagueMatch'] and r['firstWeekSettled'] and r['saveReloadVerified']
assert opening['budget']==r['openingCash'] and final['budget']==r['closingCash'] and opening['economy']['debt']==final['economy']['debt']==0
assert any(x['season']==6 and x['week']==1 and x['isUserMatch'] for x in final['leagueMatches'])
events=[json.loads(l) for l in (ev/'controlled/events.jsonl').read_text().splitlines()]
for k in ['actual-retirement','first-week-settled']:
 b=next(e['ledgerBridge'] for e in events if e['event']==k)
 net=sum(v*(1 if k.startswith('income:') else -1) for k,v in b['byCategory'].items())
 assert b['complete'] and b['cashMismatch']==b['debtMismatch']==0 and b['to']['cash']-b['from']['cash']==net
rows=[json.loads(l) for l in (ev/id/'events.jsonl').read_text().splitlines()]
w=next(x for x in rows if x.get('kind')=='AP3-week-ledger-v2' and x['season']==5 and x['week']==22)
assert w['settlementOpeningCash']==base['budget'] and w['settlementOpeningDebt']==base['economy']['debt']
out.write_text(json.dumps({'kind':'controlled-P10-RV','status':'PASS','sourceRevision':rev,'scenarioId':id,'division':r['division'],'reportSha256':sha((ev/'controlled/report.json').read_bytes()),'checkpointSha256':r['checkpointSha256'],'opening':10,'filled':r['filled'],'roster':len(fl)},indent=2))
