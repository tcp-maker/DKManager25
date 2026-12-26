"""Consolidate verified RV11/RV12 reports, not a new raw-data audit.
Usage: python scripts/ap3-rv11-rv12-consolidate.py RV11_JSON RV12_JSON MANIFEST OUT
"""
import hashlib, json, pathlib, sys
from itertools import product

def read(p):
    data=pathlib.Path(p).read_bytes()
    return json.loads(data),hashlib.sha256(data).hexdigest()

def require(x,msg):
    if not x: raise ValueError(msg)

def main():
    a,ha=read(sys.argv[1]); b,hb=read(sys.argv[2]); m,hm=read(sys.argv[3])
    require(a['status']==b['status']=='verified','unverified source audit')
    require(a['manifestSha256']==b['manifestSha256']==hm,'changed manifest')
    require((a['run'],b['run'])==(52010694217,52014089360),'unexpected runs')
    require((a['commit'],b['commit'])==('f626c9ceeb84997eb17b49653110fdc6f3a4986a','d412ec8599cdf653e234d45041f3da8e090e346c'),'unexpected source commits')
    require(ha=='3cc1ed4d6d1e6f35713e81973dd162fc9302d659a5cb420d82572f6b71f531df' and hb=='0607bf0e5f4ecaab26c0d890c639f43cce5c1036b43918cc6159df2c3e80b811','audit source hash mismatch')
    t=m['thresholds']; cases=[]; historical_fails=[]
    for c in a['cases']:
        s,d=c['case'].split('-d')
        require(c['status']=='verified','RV11 case incomplete')
        cases.append(dict(strategy=s,division=int(d),source='RV11',candidateCash=c['cash'],controlCash=c['referenceCash'],cashDelta=c['cashDelta'],cupCost=c['cup']['totalCharge'],otherNetDelta=c['otherNetDelta'],sportSame=c['sportSame'],otherAnnualIdentical=c['otherAnnualIdentical'],leagueRowsIdentical=c['leagueRowsIdentical'],windows=c['windows'],B3=c['cup']['maxNegativeStreak'],B3_pass=c['B3_pass'],negativeWeeks=c['cup']['negativeWeeks'],minCash=c['minCash'],controlMinCash=c['referenceMinCash'],artifact=c['artifact'],controlArtifact=c['referenceArtifact'],seasons=c['seasons'],weeks=c['weeks']))
        for w in c['referenceWindows']:
            for k in ('B1','B2'):
                if not w[k+'_pass']:historical_fails.append(dict(case=c['case'],end=w['end'],test=k,value=w[k]))
    for c in b['cases']:
        if c['scope']!='league-cup':continue
        p=next(x for x in b['pairs'] if (x['strategy'],x['division'])==(c['strategy'],c['division']))
        ctrl=next(x for x in b['cases'] if (x['strategy'],x['division'],x['scope'])==(c['strategy'],c['division'],'league-only'))
        require(c['material']=='PASS' and c['cup']['exposed'],'RV12 candidate incomplete/not exposed')
        cases.append(dict(strategy=c['strategy'],division=c['division'],source='RV12',candidateCash=c['cash'],controlCash=ctrl['cash'],cashDelta=p['cashDelta'],cupCost=c['cup']['totalCharge'],otherNetDelta=p['otherNetDelta'],sportSame=p['sportSame'],otherAnnualIdentical=p['otherAnnualIdentical'],leagueRowsIdentical=p['leagueRowsIdentical'],windows=c['windows'],B3=c['cup']['maxNegativeStreak'],B3_pass=c['B3_pass'],negativeWeeks=c['cup']['negativeWeeks'],minCash=c['minCash'],controlMinCash=ctrl['minCash'],artifact=c['artifact'],controlArtifact=ctrl['artifact'],seasons=c['seasons'],weeks=c['weeks'],negativeEvents=c['cup']['negativeEvents']))
    profiles=['cautious','balanced','aggressive']; expected=set(product(profiles,range(4)))
    require(len(cases)==12 and {(c['strategy'],c['division']) for c in cases}==expected,'grid not complete')
    cases.sort(key=lambda c:(profiles.index(c['strategy']),c['division']))
    margins=[]; count=dict(B1=0,B2=0,B3=0,B1observations=0,B2observations=0)
    for c in cases:
        s,d=c['strategy'],c['division']
        require((c['seasons'],c['weeks'])==(20,440),'unequal horizon')
        require(c['cupCost']>0 and c['cashDelta']==c['candidateCash']-c['controlCash']==c['otherNetDelta']-c['cupCost'],'cash bridge incorrect')
        require(c['B3_pass'] and c['B3']<=t['B3']['aggressiveMaxNegativeWeeks' if s=='aggressive' else 'prudentMaxNegativeWeeks'],'B3 fail')
        count['B3']+=1
        require([w['end'] for w in c['windows']]==t['B1']['checkpoints'],'missing checkpoint')
        for w in c['windows']:
            require(abs((w['I']-w['E'])/(w['I']+w['E'])-w['B1'])<1e-10,'B1 mismatch')
            require(abs(w['cash']/w['annualExpense']-w['B2'])<1e-10,'B2 mismatch')
            if s=='aggressive':
                require(w['B1_pass'] is None and w['B2_pass'] is None,'aggressive mislabeled binding')
                count['B1observations']+=1;count['B2observations']+=1
                continue
            lo,hi=t['B1'][s]['min'],t['B1'][s]['max']
            low,high=t['B2']['minAnnualExpenseMultiple'],t['B2']['maxAnnualExpenseMultiple']
            require(w['B1_pass'] is True and lo<=w['B1']<=hi,'B1 fail')
            require(w['B2_pass'] is True and low<=w['B2']<=high,'B2 fail')
            count['B1']+=1;count['B2']+=1
            margins.append(dict(strategy=s,division=d,source=c['source'],end=w['end'],B1=w['B1'],B2=w['B2'],B1lower=w['B1']-lo,B1upper=hi-w['B1'],B2lower=w['B2']-low,B2upper=high-w['B2'],B2lowerCash=w['cash']-low*w['annualExpense'],B2upperCash=high*w['annualExpense']-w['cash']))
    require(count==dict(B1=32,B2=32,B3=12,B1observations=16,B2observations=16),'wrong checkpoint totals')
    require(len(historical_fails)==1 and historical_fails[0]['case']=='cautious-d0' and historical_fails[0]['test']=='B2','unexpected historical failure registry')
    count.update(bindingTotal=sum(count[k] for k in ('B1','B2','B3')),candidateCases=len(cases),candidateSeasons=sum(c['seasons'] for c in cases),candidateWeeks=sum(c['weeks'] for c in cases),candidateNegativeWeeks=sum(c['negativeWeeks'] for c in cases),directCupCost=sum(c['cupCost'] for c in cases),otherNetDelta=sum(c['otherNetDelta'] for c in cases),cashDelta=sum(c['cashDelta'] for c in cases))
    require(count['cashDelta']==count['otherNetDelta']-count['directCupCost'],'aggregate bridge wrong')
    res=dict(kind='AP3-RV11-RV12-consolidated-v1',sourceAuditSha256=[ha,hb],manifestSha256=hm,counts=count,historicalControlFailures=historical_fails,marginRankings={k:sorted(margins,key=lambda x:x[k])[:5] for k in ('B1lower','B1upper','B2lower','B2upper','B2lowerCash','B2upperCash')},cases=cases,limits=['Single diagnostic seed. Cross-run RV11 controls are historical matched references; RV12 controls contemporaneous same run.','No product promotion. No 120-case acceptance.','Static B5 cells are repeated 3 times (60 unique required cases + 20 observations), not 180 distinct scenarios.'])
    pathlib.Path(sys.argv[4]).write_text(json.dumps(res,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps(count,indent=2))

if __name__=='__main__':main()
