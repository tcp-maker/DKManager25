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
  valid=(d/'source-revision.txt').read_text().strip()=='4f9bb6c6c1091e80c5c1de0456bff04afad27d73'
 except (OSError,ValueError,AssertionError):valid=False
 for index in range(batch*5,batch*5+5):
  r={'index':index,'status':'INCOMPLETE'}
  try:
   p=d/f'index-{index}'
   s=json.loads((p/f'career-{index}-summary.json').read_text())
   assert valid and s['index']==index and s['commit']=='4f9bb6c6c1091e80c5c1de0456bff04afad27d73'
   r.update(summary=s,status='PASS' if (p/'test.exit').read_text().strip()=='0' and s['status']=='PASS' else 'FAIL')
  except (OSError,KeyError,ValueError,AssertionError):pass
  records.append(r)
counts={s:sum(r['status']==s for r in records) for s in ['PASS','FAIL','INCOMPLETE']}
out.write_text(json.dumps({'revision':'4f9bb6c6c1091e80c5c1de0456bff04afad27d73','expected':60,'counts':counts,'records':records},indent=2))
print(counts)
sys.exit(0 if counts['PASS']==60 else 1)
