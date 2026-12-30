import json,pathlib,subprocess,hashlib,sys
source,report,out=map(pathlib.Path,sys.argv[1:4])
ref=json.loads(pathlib.Path(__file__).with_name('approved-ap3-reference.json').read_text())
assert subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD'],text=True).strip()==ref['revision']
assert subprocess.check_output(['git','-C',str(source),'log','-1','--format=%H','--','src'],text=True).strip()==ref['productRevision']
actual={str(f.relative_to(report)):hashlib.sha256(f.read_bytes()).hexdigest() for f in report.rglob('*') if f.is_file()}
assert actual==ref['aggregateFiles'],'approved aggregate byte identity'
r=json.loads((report/'register.json').read_text())
assert r['expected']==120 and r['counts']=={'PASS':120} and r['revision']==ref['revision'] and r['contract']==ref['contract']
assert all(x['status']=='PASS' for x in r['jobs']) and all(v=='0' for v in r['controlsExit'].values())
assert r['controlledP10']=={'expected':4,'passed':4}
assert ref['rvCounts']=={'PASS':120} and ref['rvTotals']['controlled_P10']==4 and ref['naturalP10']=='FAIL' and ref['extendedP10']=='PASS'
p=json.loads((report/'P10-natural.json').read_text());q=json.loads((report/'P10-extended.json').read_text())
assert p['status']=='FAIL' and p['checks']['demonstratedRecovery'] is False
assert q['status']=='PASS' and q['controlledPassed']==4
out.write_text(json.dumps({'status':'PASS','kind':'immutable-approved-AP3-evidence-bridge','approvedRun':ref['approvedRun'],'approvalCommit':ref['approvalCommit'],'revision':ref['revision'],'productRevision':ref['productRevision'],'direct':r['counts'],'controlledP10':r['controlledP10'],'rvTotals':ref['rvTotals'],'naturalP10':'FAIL-not-observed','extendedP10':'PASS','newSimulation':False},indent=2))
