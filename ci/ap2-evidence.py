import sys,pathlib,subprocess,hashlib,json
source,out=map(pathlib.Path,sys.argv[1:3])
old='4f9bb6c6c1091e80c5c1de0456bff04afad27d73'
new='062c2e75f3184a3d87e668ef6723a6e5ba038d19'
p=pathlib.Path(__file__).with_name('AP2-aggregate.json')
assert hashlib.sha256(p.read_bytes()).hexdigest()=='c197bc08e8f46cc149d4102d7c4259930c75e405da8a8763eef5516fa4bb547c'
a=json.loads(p.read_bytes())
g=lambda *args:subprocess.check_output(['git','-C',str(source),*args],text=True).strip()
assert g('rev-parse','HEAD')==new
changed=g('diff','--name-only',old,new).splitlines()
assert set(changed)=={'scripts/ap3-economy-stress-v2.ts','scripts/ap3-p10-controlled-recovery.ts','scripts/ap3-b2-balanced-cover.test.ts','scripts/ap3-final-test-contract-draft.mjs','scripts/ap3-manager-policy-v2.ts','scripts/ap3-preflight-v2.test.ts'}
assert a['revision']==old and a['counts']=={'PASS':60,'FAIL':0,'INCOMPLETE':0}
assert sorted(r['index'] for r in a['records'])==list(range(60))
assert all(r['status']==r['summary']['status']=='PASS' and r['summary']['commit']==old and r['summary']['index']==r['index'] and r['summary']['weeks']==440 and r['summary']['terminal']=='completed' for r in a['records'])
out.write_text(json.dumps({'status':'PASS','kind':'AP2-regression-evidence-bridge','sourceRun':52715344229,'from':old,'to':new,'changedTestOnlyFiles':changed,'counts':a['counts'],'weeks':26400,'aggregateSha256':'c197bc08e8f46cc149d4102d7c4259930c75e405da8a8763eef5516fa4bb547c'},indent=2))
