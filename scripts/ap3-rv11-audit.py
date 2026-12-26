"""RV11: standalone standard-library raw evidence audit; no JavaScript evaluator import.
Usage: python scripts/ap3-rv11-audit.py NEW_ZIP_DIR REFERENCE_DIR MANIFEST BASELINE OUTPUT
NEW_ZIP_DIR: cautious-d0.zip, cautious-d3.zip, balanced-d0.zip, balanced-d3.zip, probe.zip.
REFERENCE_DIR: same case names as subdirectories with diagnostic.log, diagnostic-verdict.json and original extended verdict.
"""
import collections, hashlib, json, math, pathlib, re, sys, zipfile

NAMES = ['cautious-d0', 'cautious-d3', 'balanced-d0', 'balanced-d3']
ARTIFACTS = {
 'cautious-d0': (17936217443, '1f50e785d5e0174a95f0bd640ae417d7a584ede668a9fa18bee341cff3a78139'),
 'cautious-d3': (17935987902, '56d47783abcd0dabf29c41ab81a21e1b1924588089edfa9b2d7506b8980a44a7'),
 'balanced-d0': (17935658945, 'af76f3b6e76b46b634139210aa3c8f439b9817602ef4914949422b0ba777a564'),
 'balanced-d3': (17936404227, 'f5e57c4ad6c0d7878e525ced73edc27651318ac4f0d5d2b4bf19087c0c049c70'),
 'probe': (17936158848, '8a08cd3fe97beab7d7e17f415807c3e8548abc42a3a994efbeb5600c6640e420'),
}
RECOGNIZED = set('income:sponsor income:media_income income:ticket_sales expense:wages expense:coach_wages expense:operations expense:facility_maintenance expense:academy income:cup_ticket_sales income:cup_prize income:player_sale income:loan expense:player_purchase expense:stadium_upgrade expense:facility_upgrade expense:interest expense:loan_repayment expense:cup_operations'.split())
I_KEYS = set('income:sponsor income:media_income income:ticket_sales'.split())
E_KEYS = set('expense:wages expense:coach_wages expense:operations expense:facility_maintenance expense:academy'.split())
LEAGUES = ['Superliga','1. division','2. division','3. division']
OPS = dict(zip(LEAGUES,[42000,34000,28000,22000]))
MEDIA = dict(zip(LEAGUES,[90000,75000,60000,80000]))
SPONSOR = [55000,40000,28000,35000]
ROUNDS = [3,6,9,12,16,20]
PRIZES = [50000,100000,150000,250000,400000,750000]
SHA_MANIFEST='11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d'
SHA_METRICS='e87d26c70254f2c2c55f7b3df84a811213e7bfcc28f2a31733ce5b7a96e0102a'
SEED='ap3-r3r4-y3-validation-02'
RUN=52010694217
COMMIT='f626c9ceeb84997eb17b49653110fdc6f3a4986a'

def sha(data): return hashlib.sha256(data).hexdigest()
def jsround1000(x): return ((x+500)//1000)*1000
def eq(a,b): assert a==b, (a,b)
def near(a,b):
    if a is None or b is None: eq(a,b)
    else: assert math.isclose(a,b,abs_tol=1e-12,rel_tol=1e-12), (a,b)
def rows(data):
    out=[]
    for line in data.splitlines():
        try: d=json.loads(line)
        except (ValueError,UnicodeDecodeError): continue
        if isinstance(d,dict): out.append(d)
    return out
def select(rs,kind): return [r for r in rs if r.get('kind')==kind]
def only(rs,key):
    matches=[r for r in rs if key in r]
    eq(len(matches),1)
    return matches[0]
def signed(k,v): return v if k.startswith('income:') else -v
def sums(ledgers):
    counts=collections.Counter()
    for l in ledgers: counts.update(l['byCategory'])
    return dict(counts)
def ordinary(d):
    return sum(d.get(k,0) for k in I_KEYS),sum(d.get(k,0) for k in E_KEYS)
def verify_ledger(rs,final):
    ls=select(rs,'AP3-season-ledger-v1');eq(len(ls),20)
    for i,l in enumerate(ls):
        eq((l['season'],l['week']),(i+1,22))
        if i: eq(l['openingCash'],ls[i-1]['closingCash'])
        for k,v in l['byCategory'].items():
            assert k in RECOGNIZED and type(v)==int and v>=0,(k,v)
        net=sum(signed(k,v) for k,v in l['byCategory'].items())
        eq(net,l['ledgerNet']);eq(net,l['cashDelta']);eq(net,l['closingCash']-l['openingCash']);eq(l['deltaVsSeasonLabel'],0)
        assert all(x>0 for x in ordinary(l['byCategory']))
        eq(l['debt'],0)
    eq(ls[-1]['closingCash'],final['cash']);eq(final['finalDebt'],0)
    return ls
def window_checks(ledgers,strategy,T,reported):
    ws=[]
    for end in T['B1']['checkpoints']:
        win=ledgers[end-5:end]; I,E=ordinary(sums(win))
        b1=(I-E)/(I+E); lastE=ordinary(win[-1]['byCategory'])[1]
        b2=win[-1]['closingCash']/lastE
        b1ok=T['B1'][strategy]['min']<=b1<=T['B1'][strategy]['max']
        b2ok=T['B2']['minAnnualExpenseMultiple']<=b2<=T['B2']['maxAnnualExpenseMultiple']
        v=next(x for x in reported if x['end']==end)
        for k,x in [('I',I),('E',E),('weightBalance',b1),('reserve',b2),('netCash',win[-1]['closingCash'])]: near(v[k],x)
        for k,x,ok in [('B1',b1,b1ok),('B2',b2,b2ok)]:
            near(v[k]['actual'],x);eq(v[k]['status'],'PASS' if ok else 'FAIL')
        ws.append(dict(end=end,I=I,E=E,B1=b1,B2=b2,B1_pass=b1ok,B2_pass=b2ok,annualExpense=lastE,cash=win[-1]['closingCash'],headroomMax=3*lastE-win[-1]['closingCash'],headroomMin=win[-1]['closingCash']-lastE/4))
    return ws
def verify_league(ls,rs,division,legacy_reference=False):
    lg=select(rs,'AP3-R4-dynamic-charge-v1');eq(len(lg),440)
    by_year=collections.defaultdict(collections.Counter)
    for i,l in enumerate(lg):
        season,week=divmod(i,22);eq((l['season'],l['week']),(season+1,week+1))
        eq((l['fee'],l['referenceCapacity'],(l['referenceCapacity'] if legacy_reference and division==3 and 'foundingCapacity' not in l else l['foundingCapacity']),l['variant'],l['mode']),(120,500,[3000,1800,1000,500][division],'5A','A120'))
        gate=min(l['fans'],l['capacity']) if l['home'] else 0
        base=jsround1000(OPS[l['actualLeague']]+6*l['capacity']+3*l['fans'])
        extra=max(0,gate-500)*120
        eq((l['attendance'],l['baselineOperations'],l['extra'],l['posted'],l['media']),(gate,base,extra,base+extra,MEDIA[l['actualLeague']]))
        by_year[season+1].update({'expense:operations':base+extra,'income:media_income':MEDIA[l['actualLeague']],'income:ticket_sales':gate*150,'home':int(l['home'])})
    for l in ls:
        d=by_year[l['season']];eq(d.pop('home'),11)
        for k,v in d.items():eq(l['byCategory'].get(k,0),v)
    return lg
def inspect_cup(ls,rs,lg,r):
    cs=select(rs,'AP3-R4-cup-scope-charge-v1');eq(len(cs),440)
    year=collections.defaultdict(collections.Counter);fixture_ids=set()
    played=home=charged=total=tickets=prize=0
    streak=longest=negative=0
    for i,(c,l) in enumerate(zip(cs,lg)):
        for k in ('season','week','club','fans','capacity','referenceCapacity','fee'):eq(c[k],l[k])
        eq(c['leagueHome'],l['home'])
        rec=c['record'];h=False;p=0
        if rec is not None:
            played+=1
            assert rec['isUserMatch'] is True and rec['season']==c['season'] and rec['week']==c['week']
            assert type(rec['round'])==int and 0<=rec['round']<6 and ROUNDS[rec['round']]==c['week']
            assert rec['fixtureId'] not in fixture_ids
            fixture_ids.add(rec['fixtureId'])
            assert rec['homeTeamId']!=rec['awayTeamId']
            assert c['clubId'] in (rec['homeTeamId'],rec['awayTeamId']) and rec['winnerId'] in (rec['homeTeamId'],rec['awayTeamId'])
            h=rec['homeTeamId']==c['clubId']
            p=PRIZES[rec['round']] if rec['winnerId']==c['clubId'] else 250000 if rec['round']==5 else 0
        g=min(c['fans'],c['capacity']) if h else 0;cost=max(0,g-500)*120;ticket=g*150
        eq((c['cupHome'],c['attendance'],c['charge'],c['ticketRevenue']),(h,g,cost,ticket))
        eq((c['postedCount'],c['ticketCount'],c['postedCharge'],c['postedTickets']),(int(h),int(h),cost,ticket))
        eq(c['afterCash']-c['beforeCash'],c['forecastNet'])
        if c['afterCash']<0:
            streak+=1;negative+=1;longest=max(longest,streak)
        else: streak=0
        if c['week']==22: eq(c['afterCash'],ls[c['season']-1]['closingCash'])
        home+=h;charged+=cost>0;total+=cost;tickets+=ticket;prize+=p
        year[c['season']].update({'expense:cup_operations':cost,'income:cup_ticket_sales':ticket,'income:cup_prize':p})
    for y in ls:
        for k,v in year[y['season']].items():eq(y['byCategory'].get(k,0),v)
    eq(played,r['cupPlayed']);eq(played,r['r2Balance']['cupKickoffs']);eq(tickets,r['gate']);eq(prize,r['pokal'])
    eq(negative,r['negativeWeeks']);eq(longest,r['liquidityDiagnostic']['maxConsecutiveNegative'])
    eq(min(ls[0]['openingCash'],*(c['afterCash'] for c in cs)),r['minCash'])
    return dict(played=played,homeGames=home,chargedGames=charged,totalCharge=total,totalTickets=tickets,prizes=prize,negativeWeeks=negative,maxNegativeStreak=longest),cs
def other_evidence(rs,ls,r,profile):
    rb=r['r2Balance']
    eq(rb['leagueKickoffs'],440);eq(rb['minimumStarters'],11);eq(rb['naturalGapWeeks'],0)
    eq(rb['belowElevenWeeks'],0);eq(sum(rb['missingNaturalWeeks'].values()),0)
    eq(r['win']+r['draw']+r['loss'],440)
    pairs=[]
    for kind in ('R2-match-contract-v1','R2-match-played-v1'):
        a=select(rs,kind);eq(len(a),20)
        for i,x in enumerate(a):
            eq((x['season'],x['week']),(i+1,1));eq(x['naturalMissing'],[])
            c=x['contract'];assert c['playable'] and c['starters']==11
            eq(set(c['chains']),{'GK','DF','MF','FW'});assert min(c['chains'].values())>=1;eq(sum(c['chains'].values()),11)
        pairs.append(a)
    for x,y in zip(*pairs):
        for k in ('season','week','club','headcount','naturalMissing','contract','r2Recruitment'):eq(x[k],y[k])
    staff=select(rs,'AP3-R3-D3-staffing-v1');eq(len(staff),20)
    for i,x in enumerate(staff):
        eq(x['season'],i+1);eq(x['reserve'],profile['reserve'])
        eq(sorted(o['level'] for o in x['options']),list(range(profile['coach']+1)))
        options=[o for o in x['options'] if x['cash']+22*o['averageWeekNet']>=profile['reserve']]
        chosen=max(options,key=lambda o:o['level']) if options else next(o for o in x['options'] if o['level']==0)
        eq(x['choice']['level'],chosen['level']);eq(x['choice']['projectedCash'],x['cash']+22*chosen['averageWeekNet']);eq(x['choice']['fallback'],not bool(options))
    steps=select(rs,'AP3-R3R4-D3-step-v1')
    for s in steps: assert s['newCapacity']==s['oldCapacity']+500 and s['cost']==500000 and s['netChange']>0
    eq(sum(s['cost'] for s in steps),sum(y['byCategory'].get('expense:stadium_upgrade',0) for y in ls))
    s=only(rs,'storageRecovery');assert s['activeSaveReadable'] and s['independentMemoryReference']
    eq(s['committedSavePoints'],s['verifiedCommittedSavePoints']);eq(s['committedSavePoints'],s['primaryWriteCompletions'])
    eq(s['quotaRejectedWrites'],0);eq(r['primaryQuotaFailures'],0);eq(r['quotaRejectedWrites'],0)
    eq(only(rs,'regression')['status'],'passed')
    eq(sum(x['retired'] for x in rs if x.get('retirementAudit') is True),r['retired'])
    return dict(contractPairs=20,staffChoices=20,staffLevelCounts=dict(collections.Counter(x['choice']['level'] for x in staff)),stadiumSteps=len(steps),reportedVerifiedCommittedSavepoints=s['committedSavePoints'],reportedBrowserRegression=1)

def read_case(name,newdir,refdir,T,baseline):
    strategy,div=name.split('-d');division=int(div)
    b=next(c for c in baseline['cases'] if c['strategy']==strategy and c['division']==division)
    zp=(newdir/(name+'.zip')).read_bytes();eq(sha(zp),ARTIFACTS[name][1])
    with zipfile.ZipFile(newdir/(name+'.zip')) as z:
        raw=z.read('diagnostic.log');report_bytes=z.read('cup-scope-verdict.json');d=json.loads(report_bytes);v=json.loads(z.read('diagnostic-verdict.json'))
        patch=select(rows(z.read('runtime-patch.log')),'AP3-R4-cup-scope-prepare-v1');eq(len(patch),1)
        eq(patch[0]['hashes']['scripts/ap3-material-manifest-v1.json'],SHA_MANIFEST);eq(patch[0]['hashes']['scripts/ap3-material-metrics.mjs'],SHA_METRICS)
        eq(patch[0]['strategy'],strategy);eq(patch[0]['arm'],b['arm'])
    rs=rows(raw);r=only(rs,'result')['result']
    eq((r['division'],r['strategy'],r['seed'],r['status'],r['weeks'],r['season'],r['stadiumPolicy'],r['recoveryMode'],r['r2Recruitment']),(LEAGUES[division],strategy,SEED,'complete',440,20,'expand','cost-reduction','position'))
    eq(r['actualPlayedWeeks'],440)
    profile=select(rs,'AP3-R3-prudent-profile-v1');eq(len(profile),1);eq(profile[0]['profile'],b['profile']);eq(profile[0]['arm'],b['arm'])
    ls=verify_ledger(rs,r);lg=verify_league(ls,rs,division);cup,cs=inspect_cup(ls,rs,lg,r);other=other_evidence(rs,ls,r,b['profile'])
    ws=window_checks(ls,strategy,T,v['windows']);eq(v['windows'],d['windows'])
    eq(v['B3']['actual'],cup['maxNegativeStreak']);ok3=cup['maxNegativeStreak']<=T['B3']['prudentMaxNegativeWeeks'];eq(v['B3']['status'],'PASS' if ok3 else 'FAIL')
    eq(d['materialDiagnostic'],'PASS' if all(w['B1_pass'] and w['B2_pass'] for w in ws) and ok3 else 'FAIL')
    for k in ('played','homeGames','chargedGames','totalCharge','totalTickets'):eq(d['cup'][k],cup[k])
    eq(d['cup']['exposed'],cup['chargedGames']>0);eq(d['cash'],r['cash'])
    # Reference bytes are independently identified against the frozen baseline.
    rd=refdir/name;refraw=(rd/'diagnostic.log').read_bytes();eq(sha(refraw),b['logSha256'])
    rvbytes=(rd/'diagnostic-verdict.json').read_bytes();eq(sha(rvbytes),b['diagnosticVerdictSha256'])
    extended=next(p for p in rd.glob('*verdict.json') if p.name!='diagnostic-verdict.json')
    eq(sha(extended.read_bytes()),b['verdictSha256'])
    rr=rows(refraw);old=only(rr,'result')['result'];refv=json.loads(rvbytes)
    eq((old['division'],old['strategy'],old['seed'],old['weeks'],old['season'],old['cash']),(r['division'],strategy,SEED,440,20,b['cash']))
    eq(select(rr,'AP3-R3-prudent-profile-v1')[0]['profile'],profile[0]['profile'])
    oldls=verify_ledger(rr,old);oldlg=verify_league(oldls,rr,division,legacy_reference=True)
    refw=window_checks(oldls,strategy,T,refv['windows'])
    for a,c in zip(refw,b['windows']):
        near(a['B1'],c['B1']['actual']);near(a['B2'],c['B2']['actual'])
    newcat,oldcat=sums(ls),sums(oldls)
    diff={k:newcat.get(k,0)-oldcat.get(k,0) for k in sorted(set(newcat)|set(oldcat))}
    eq(sum(signed(k,v) for k,v in diff.items()),r['cash']-old['cash']);eq(ls[0]['openingCash'],oldls[0]['openingCash'])
    eq(diff['expense:cup_operations'],cup['totalCharge'])
    leagueIdentical=lg==oldlg
    otherAnnualIdentical=all({k:v for k,v in x['byCategory'].items() if k!='expense:cup_operations'}==y['byCategory'] for x,y in zip(ls,oldls))
    sport={k:r[k] for k in ('win','draw','loss','leaguePath','promotions','relegations','championships','cupTitles','finalDivision','stadium','fans')}
    sportSame=all(v==old[k] for k,v in sport.items())
    points=(3*r['win']+r['draw'])/440;oldpoints=(3*old['win']+old['draw'])/440
    explicitNetDifference=sum(signed(k,v) for k,v in diff.items() if k!='expense:cup_operations')
    return dict(case=name,artifact=ARTIFACTS[name][0],zipSha256=sha(zp),logSha256=sha(raw),verdictSha256=sha(report_bytes),referenceArtifact=b['artifact'],referenceRun=b['run'],referenceLogSha256=sha(refraw),referenceVerdictSha256=sha(extended.read_bytes()),referenceDiagnosticVerdictSha256=sha(rvbytes),seasons=20,weeks=440,status='verified',cash=r['cash'],referenceCash=old['cash'],cashDelta=r['cash']-old['cash'],minCash=r['minCash'],referenceMinCash=old['minCash'],cup=cup,windows=ws,referenceWindows=refw,B3_pass=ok3,other=other,categoryDelta=diff,otherNetDelta=explicitNetDifference,otherAnnualIdentical=otherAnnualIdentical,leagueRowsIdentical=leagueIdentical,sportSame=sportSame,pointsPerMatch=points,referencePointsPerMatch=oldpoints)

def probe(newdir,T):
    p=newdir/'probe.zip';eq(sha(p.read_bytes()),ARTIFACTS['probe'][1])
    with zipfile.ZipFile(p) as z:
        controls=z.read('controls.log').decode()
        for k,v in [('tests',52),('pass',52),('fail',0),('skipped',0),('cancelled',0)]:eq(int(re.search(r'^# '+k+r' (\d+)$',controls,re.M)[1]),v)
        cup=json.loads(z.read('cup-scope-probe.json'));eq((cup['checked'],cup['alreadySettledChecks'],cup['status']),(224,4,'PASS'))
        b=json.loads(z.read('common-reference-probe.json'));eq((b['expectedReference'],b['fee'],b['checked']),(500,120,20))
        cells=b['details'];eq(len(cells),80);seen=set();passed=obs=0
        for c in cells:
            division,seats,fraction=c['division'],c['seats'],c['fraction'];k=(division,seats,fraction);assert k not in seen;seen.add(k)
            assert division in range(4) and seats in (500,1000,1500,2000,2500) and fraction in (0,.25,.5,1)
            fans=2000+seats*fraction
            def year_net(cap):
                gate=min(fans,cap)
                sponsor=jsround1000(SPONSOR[division]+60*850+gate*12+50*480)
                ops=jsround1000(OPS[LEAGUES[division]]+cap*6+fans*3)
                fee=max(0,gate-500)*120
                return 22*sponsor+11*gate*150-22*ops-11*fee
            ann=year_net(2000+seats)-year_net(2000);years=seats*1000/ann if ann>0 else None
            eq(ann,c['annualNet']);near(years,c['years'])
            if fraction==.25: expected='OBSERVATION';obs+=1
            elif fraction==0: expected='PASS' if ann<=T['B5']['noDemandMaxAnnualNet'] else 'FAIL'
            else:
                bounds=T['B5']['half' if fraction==.5 else 'full'];expected='PASS' if years is not None and bounds['min']<=years<=bounds['max'] else 'FAIL'
            eq(c['status'],expected);passed+=expected=='PASS'
        eq((passed,obs),(60,20));eq(b['b5'],{'passed':60,'failed':0,'observations':20})
    return dict(artifact=ARTIFACTS['probe'][0],zipSha256=ARTIFACTS['probe'][1],reportedControls=52,reportedForecastCells=224,reportedAlreadySettled=4,reportedLeagueProbeCells=20,B5RecomputedPassed=passed,B5RecomputedObservations=obs)

def main():
    newdir,refdir,manifest,baseline,out=map(pathlib.Path,sys.argv[1:]);m=manifest.read_bytes();eq(sha(m),SHA_MANIFEST)
    T=json.loads(m)['thresholds'];b=json.loads(baseline.read_bytes());eq((b['seed'],b['fee'],b['chargeReferenceCapacity']),(SEED,120,500))
    cases=[read_case(n,newdir,refdir,T,b) for n in NAMES]
    p=probe(newdir,T)
    counts=dict(careers=len(cases),annualLedgers=sum(c['seasons'] for c in cases),leagueWeekRows=sum(c['weeks'] for c in cases),cupWeekRows=sum(c['weeks'] for c in cases),cupFixtures=sum(c['cup']['played'] for c in cases),cupHomeFixtures=sum(c['cup']['homeGames'] for c in cases),chargedCupFixtures=sum(c['cup']['chargedGames'] for c in cases),cupCharge=sum(c['cup']['totalCharge'] for c in cases),cupTickets=sum(c['cup']['totalTickets'] for c in cases),cupPrizes=sum(c['cup']['prizes'] for c in cases),negativeWeeks=sum(c['cup']['negativeWeeks'] for c in cases),B1_pass=sum(w['B1_pass'] for c in cases for w in c['windows']),B2_pass=sum(w['B2_pass'] for c in cases for w in c['windows']),B3_pass=sum(c['B3_pass'] for c in cases))
    for k in ('contractPairs','staffChoices','stadiumSteps','reportedVerifiedCommittedSavepoints','reportedBrowserRegression'):counts[k]=sum(c['other'][k] for c in cases)
    result=dict(kind='AP3-RV11-v1',run=RUN,commit=COMMIT,manifestSha256=SHA_MANIFEST,baselineSha256=sha(baseline.read_bytes()),status='verified',counts=counts,probe=p,cases=cases,limitations=['Independent recomputation from recorded evidence; does not replay game engine or access unlogged game events.','Probe forecast and zero-replay checks, storage commits and browser regression have aggregate/reported evidence, not an independent rerun. B5 values independently recomputed.','One matched diagnostic seed, two divisions and two manager profiles; no final AP3/product acceptance.'])
    out.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps(counts,indent=2))
    for c in cases: print(c['case'],c['cashDelta'],c['otherNetDelta'],c['otherAnnualIdentical'],c['leagueRowsIdentical'],c['sportSame'], 'lastB2=',c['windows'][-1]['B2'])
if __name__=='__main__':main()
