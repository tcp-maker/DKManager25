"""Negative controls for independent RV13 audit, no modifications to original archives."""
import importlib.util, pathlib, json, zipfile, io, copy, sys
p=pathlib.Path(__file__).with_name('ap3-rv13-audit.py')
spec=importlib.util.spec_from_file_location('rv13',p);rv=importlib.util.module_from_spec(spec);spec.loader.exec_module(rv)
raw,artfile,jobsfile,mfile=map(pathlib.Path,sys.argv[1:])
meta=json.loads(artfile.read_text());jobs=json.loads(jobsfile.read_text());m=json.loads(mfile.read_text());T=m['thresholds'];expected=rv.expected_jobs(m)
a=next(a for a in meta if a['name']=='candidate-economy-d2-cautious-ap3-material-v1-b-s20-legacy')
j=expected[a['name'].removeprefix('candidate-')];job=next(x for x in jobs if x['name']==j['id'])
with zipfile.ZipFile(raw/f"{a['id']}.zip") as z:
 original=[json.loads(l) for l in z.read('career.log').decode().splitlines()];report=json.loads(z.read('result.json'))
def pack(rows, rep):
 f=io.BytesIO()
 with zipfile.ZipFile(f,'w') as z:
  z.writestr('career.log','\n'.join(json.dumps(r) for r in rows)+'\n');z.writestr('result.json',json.dumps(rep))
 f.seek(0)
 return zipfile.ZipFile(f)
def first(rows,k):return next(r for r in rows if r.get('kind')==k)
mutations={
 'annual ledger':lambda rs,r: first(rs,'AP3-season-ledger-v1')['byCategory'].__setitem__('income:sponsor',0),
 'weekly operations':lambda rs,r:first(rs,'AP3-R4-dynamic-charge-v1').__setitem__('posted',1),
 'cup scope':lambda rs,r:first(rs,'AP3-R4-cup-scope-charge-v1').__setitem__('postedCount',1),
 'scenario seed':lambda rs,r:next(x['result'] for x in rs if 'result'in x).__setitem__('seed','wrong'),
 'liquidity summary':lambda rs,r:next(x['result'] for x in rs if 'result'in x)['liquidityDiagnostic'].__setitem__('maxConsecutiveNegative',12),
 'classifier verdict':lambda rs,r:r.__setitem__('status','FAIL'),
 'classifier window':lambda rs,r:r['detail']['windows'][0].__setitem__('reserve',3.5),
 'storage verification':lambda rs,r:next(x for x in rs if x.get('storageRecovery')).__setitem__('verifiedCommittedSavePoints',0),
}
assert rv.audit_case(pack(original,report),j,job,T)['classification']=='PASS'
for name,modify in mutations.items():
 rs=copy.deepcopy(original);rep=copy.deepcopy(report);modify(rs,rep)
 try:rv.audit_case(pack(rs,rep),j,job,T)
 except (AssertionError,ValueError,KeyError):print(name+': rejected')
 else:raise AssertionError('Accepted tampered '+name)
print('Positive baseline accepted; all 8 altered copies rejected.')
