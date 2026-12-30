import json, sys, pathlib, shutil, collections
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
        if not isinstance(report,dict) or report.get('job')!=job or report.get('scenarioId')!=id or report.get('revision')!='4f348693711e561c29fc8a14fedaa6b6c94d8f7f' or report.get('contractId')!='ap3-final-v2.14-A-draft' or report.get('startModel')!='A':
            errors.append('report identity mismatch/missing')
        elif report.get('status') not in ('PASS','FAIL','INCOMPLETE'): errors.append('unexpected classification')
        elif read('.classifier.exit')!=('0' if report['status']=='PASS' else '1'): errors.append('classifier exit/report mismatch')
        elif not errors:
            status=report['status']; shutil.copyfile(d/(id+suffix),reports/(id+suffix))
    except (ValueError,TypeError) as e: errors.append(str(e))
    results.append({'job':job,'status':status,'evidenceErrors':errors})
counts=collections.Counter(r['status'] for r in results)
bygroup={g:dict(collections.Counter(r['status'] for r in results if r['job']['group']==g)) for g in plan['counts']}
controls={}
for mode in ['unit','build','individual-ai','individual-commercial','individual-stadium']:
    p=downloaded/'controls'/f'{mode}.exit'
    controls[mode]=p.read_text().strip() if p.is_file() else 'MISSING'
register={'revision':'4f348693711e561c29fc8a14fedaa6b6c94d8f7f','contract':'ap3-final-v2.14-A-draft','expected':120,'counts':dict(counts),'groups':bygroup,'controlsExit':controls,'approval':False,'jobs':results}
(out/'register.json').write_text(json.dumps(register,indent=2)+'\n')
print(json.dumps({k:v for k,v in register.items() if k!='jobs'},indent=2))
sys.exit(0 if counts['PASS']==120 and all(v=='0' for v in controls.values()) else 1)
