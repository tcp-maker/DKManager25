import json,sys,pathlib
root,out=map(pathlib.Path,sys.argv[1:3])
read=lambda n:json.loads((root/n).read_text())
checks={}
def gate(name,fn):
 try: checks[name]={'status':'PASS' if fn() else 'FAIL'}
 except Exception as e:checks[name]={'status':'INCOMPLETE','error':str(e)}
gate('AP1-unit-build-controls',lambda:all((root/'controls'/f'{k}.exit').read_text().strip()=='0' for k in ('unit','ap2-bridge','build','individual-ai','individual-commercial','individual-stadium')))
gate('AP0-cross-storage',lambda:all(r['rejected']==0 and r['validSnapshots']==3 and r['exactJsonEquality'] and r['corruptionDetected'] and r['reserveRestore'] and r['cleanup'] and r['peak']<r['quota'] for r in read('AP0-storage/five-copy.json')['results']) and len(read('AP0-storage/five-copy.json')['results'])==2)
gate('AP2-fresh-60',lambda:read('AP2-aggregate/AP2.json')['revision']=='062c2e75f3184a3d87e668ef6723a6e5ba038d19' and read('AP2-aggregate/AP2.json')['counts']=={'PASS':60,'FAIL':0,'INCOMPLETE':0} and all(r['summary']['weeks']==440 and r['summary']['terminal']=='completed' for r in read('AP2-aggregate/AP2.json')['records']))
gate('AP3-approved-exact-revision',lambda:read('AP3-bridge/bridge.json')['status']=='PASS' and read('AP3-bridge/bridge.json')['direct']=={'PASS':120} and read('AP3-bridge/bridge.json')['controlledP10']=={'expected':4,'passed':4})
gate('local-Chromium-practical-evidence',lambda:(lambda b:b['status']=='PASS' and b['sourceRevision']=='062c2e75f3184a3d87e668ef6723a6e5ba038d19' and b['productRevision']=='0133373591b7b23c9f725e4df6221c75c5adadea' and set(b['tests'])=={'export','importRoundtrip','closeReopen'} and all(t['status']=='PASS' for t in b['tests'].values()) and not b['pageErrors'])(json.loads((pathlib.Path(__file__).parent/'browser-evidence/result.json').read_text())))
result={'kind':'AP0:3-cumulative-CI','sourceRevision':'062c2e75f3184a3d87e668ef6723a6e5ba038d19','productRevision':'0133373591b7b23c9f725e4df6221c75c5adadea','AP3NewSimulation':False,'checks':checks,'status':'PASS' if all(x['status']=='PASS' for x in checks.values()) else 'FAIL','approval':False,'note':'Chromium recorded local practical evidence; physical mobile and published PWA not retested here.'}
out.write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2));sys.exit(0 if result['status']=='PASS' else 1)
