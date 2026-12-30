import json,pathlib,sys,hashlib
root,out=map(pathlib.Path,sys.argv[1:3])
records=[]
for batch in range(12):
 d=root/f'ap2-batch-{batch}'
 hashes={}
 try:
  for line in (d/'SHA256SUMS').read_text().splitlines():
   h,p=line.split('  ',1);p=p.removeprefix('./');hashes[p]=h
  assert all(hashlib.sha256((d/p).read_bytes()).hexdigest()==h for p,h in hashes.items())
  valid=(d/'source-revision.txt').read_text().strip()=='062c2e75f3184a3d87e668ef6723a6e5ba038d19'
 except (OSError,ValueError,AssertionError):valid=False
 for index in range(batch*5,batch*5+5):
  r={'index':index,'status':'INCOMPLETE'}
  try:
   p=d/f'index-{index}'
   s=json.loads((p/f'career-{index}-summary.json').read_text())
   assert valid and s['index']==index and s['commit']=='062c2e75f3184a3d87e668ef6723a6e5ba038d19'
   r.update(summary=s,status='PASS' if (p/'test.exit').read_text().strip()=='0' and s['status']=='PASS' else 'FAIL')
  except (OSError,KeyError,ValueError,AssertionError):pass
  records.append(r)
counts={s:sum(r['status']==s for r in records) for s in ['PASS','FAIL','INCOMPLETE']}
out.write_text(json.dumps({'revision':'062c2e75f3184a3d87e668ef6723a6e5ba038d19','expected':60,'counts':counts,'records':records},indent=2))
print(counts)
sys.exit(0 if counts['PASS']==60 else 1)
