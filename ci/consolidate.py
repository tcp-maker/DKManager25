import json, sys, pathlib, shutil, collections, hashlib
source, downloaded, out = map(pathlib.Path, sys.argv[1:4])
out.mkdir(parents=True, exist_ok=True)
reports=out/'direct-reports'; reports.mkdir()
plan=json.loads((source/'scripts/ap3-reference/ap3-candidate-test-plan.json').read_text())
results=[]
for job in plan['jobs']:
    id=job['id']; d=downloaded/('summary-'+id)
    def read(ext):
        p=d/(id+ext)
        return p.read_text().strip() if p.is_file() else None
    status='INCOMPLETE'; errors=[]
    suffix='.p10.json' if job['group']=='P10' else '.matrix.json'
    if read('.exit')!='0' or read('.audit.exit')!='0': errors.append('runner/raw audit not completed')
    if not read('.manifest.sha256') or not read('.audit.json'): errors.append('raw manifest/audit missing')
    try:
        report=json.loads(read(suffix) or 'null')
        if not isinstance(report,dict) or report.get('job')!=job or report.get('scenarioId')!=id or report.get('revision')!='062c2e75f3184a3d87e668ef6723a6e5ba038d19' or report.get('contractId')!='ap3-final-v2.17-A-draft' or report.get('startModel')!='A':
            errors.append('report identity mismatch/missing')
        elif report.get('status') not in ('PASS','FAIL','INCOMPLETE'): errors.append('unexpected classification')
        elif read('.classifier.exit')!=('0' if report['status']=='PASS' else '1'): errors.append('classifier exit/report mismatch')
        elif not errors:
            status=report['status']; shutil.copyfile(d/(id+suffix),reports/(id+suffix))
    except (ValueError,TypeError) as e: errors.append(str(e))
    results.append({'job':job,'status':status,'evidenceErrors':errors})
supp=[]
for j in plan['jobs']:
    if j['group']!='P10' or j['strategy']!='balanced': continue
    id=j['id']; d=downloaded/('summary-'+id)
    row={'job':j,'status':'INCOMPLETE'}
    try:
        p=d/(id+'.controlled.json'); r=json.loads(p.read_text())
        if r.get('status')=='FAIL' and r.get('sourceRevision')=='062c2e75f3184a3d87e668ef6723a6e5ba038d19' and r.get('division')==j['division'] and (d/(id+'.controlled.exit')).read_text().strip()=='1':
            row.update(status='FAIL',report=r)
            supp.append(row); continue
        v=json.loads((d/(id+'.controlled-rv.json')).read_text())
        assert r['status']==v['status']=='PASS' and r['sourceRevision']==v['sourceRevision']=='062c2e75f3184a3d87e668ef6723a6e5ba038d19'
        assert v['scenarioId']==id and v['division']==r['division']==j['division'] and v['reportSha256']==hashlib.sha256(p.read_bytes()).hexdigest()
        assert r['opening']==10 and r['filled']==11 and r['actualLeagueMatch'] and r['saveReloadVerified']
        assert (d/(id+'.controlled.exit')).read_text().strip()==(d/(id+'.controlled-rv.exit')).read_text().strip()=='0'
        direct=next(x for x in results if x['job']==j)
        assert direct['status']=='PASS'
        row.update(status='PASS',report=r,rawValidation=v)
    except (OSError,ValueError,TypeError,KeyError,AssertionError) as e: row['error']=str(e)
    supp.append(row)
(out/'controlled-P10.json').write_text(json.dumps({'expected':4,'passed':sum(x['status']=='PASS' for x in supp),'cases':supp},indent=2))
counts=collections.Counter(r['status'] for r in results)
bygroup={g:dict(collections.Counter(r['status'] for r in results if r['job']['group']==g)) for g in plan['counts']}
controls={}
for mode in ['unit','ap2-bridge','build','individual-ai','individual-commercial','individual-stadium']:
    p=downloaded/'controls'/f'{mode}.exit'
    controls[mode]=p.read_text().strip() if p.is_file() else 'MISSING'
register={'revision':'062c2e75f3184a3d87e668ef6723a6e5ba038d19','contract':'ap3-final-v2.17-A-draft','expected':120,'counts':dict(counts),'groups':bygroup,'controlsExit':controls,'controlledP10':{'expected':4,'passed':sum(x['status']=='PASS' for x in supp)},'approval':False,'jobs':results}
(out/'register.json').write_text(json.dumps(register,indent=2)+'\n')
print(json.dumps({k:v for k,v in register.items() if k!='jobs'},indent=2))
sys.exit(0 if counts['PASS']==120 and len(supp)==4 and all(x['status']=='PASS' for x in supp) and all(v=='0' for v in controls.values()) else 1)
