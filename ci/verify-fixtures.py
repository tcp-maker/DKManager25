import pathlib,sys,hashlib,json
root=pathlib.Path(sys.argv[1])
ref=json.loads(pathlib.Path(__file__).with_name('fixture-provenance.json').read_text())
for x in ref:
 id=x['scenario'];folder=root/id
 p=folder/'terminal-primary.raw';b=p.read_bytes()
 assert hashlib.sha256(b).hexdigest()==x['primarySha256'] and len(b)==x['bytes']
 m=json.loads((folder/'manifest-final.json').read_text())
 assert m['scenarioId']==id and m['githubRunId']=='52781037625' and m['revision']=='062c2e75f3184a3d87e668ef6723a6e5ba038d19'
 assert next(f for f in m['files'] if f['name']=='terminal-primary.raw')['sha256']==x['primarySha256']
print('Four validated long-career fixtures match approved CI')
