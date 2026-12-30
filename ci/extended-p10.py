import json,pathlib,sys
p=pathlib.Path(sys.argv[1])
n=json.loads((p/'P10-natural.json').read_text());c=json.loads((p/'controlled-P10.json').read_text())
checks=n['checks']
natural=all(checks[k] for k in ['exact','uniformRevision','matched','allPass']) and n['received']==n['passed']==12
supp=c['expected']==c['passed']==4 and sorted(x['job']['division'] for x in c['cases'])==list(range(4)) and all(x['status']=='PASS' for x in c['cases'])
report={'kind':'P10-extended-user-approved-controlled','naturalOriginalStatus':n['status'],'naturalDirectPassed':n['passed'],'naturalDemonstratedRecovery':checks['demonstratedRecovery'],'controlledPassed':c['passed'],'status':'PASS' if natural and supp else 'FAIL','approval':False}
(p/'P10-extended.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report))
sys.exit(0 if report['status']=='PASS' else 1)
