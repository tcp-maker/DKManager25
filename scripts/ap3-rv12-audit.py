"""RV12 independent raw-data audit using Python standard library and RV11 primitive checks.
Usage: python scripts/ap3-rv12-audit.py ZIP_DIR ARTIFACTS_JSON MANIFEST OUTPUT
ZIP_DIR contains all 19 artifacts, names without ap3-breadth- prefix.
No workflow JS evaluator or pair aggregator is imported.
"""
import collections, hashlib, importlib.util, json, math, pathlib, re, sys, zipfile

spec=importlib.util.spec_from_file_location('rv11',pathlib.Path(__file__).with_name('ap3-rv11-audit.py'))
rv=importlib.util.module_from_spec(spec);spec.loader.exec_module(rv)
eq,near,sha,rows,select,only,sums,ordinary,signed=rv.eq,rv.near,rv.sha,rv.rows,rv.select,rv.only,rv.sums,rv.ordinary,rv.signed
RUN=52014089360
COMMIT='d412ec8599cdf653e234d45041f3da8e090e346c'
PROFILES={'cautious':dict(target=14,reserve=3000000,coach=3,academy=3,facility=1,loan=False),
          'balanced':dict(target=16,reserve=2000000,coach=3,academy=3,facility=2,loan=False),
          'aggressive':dict(target=18,reserve=500000,coach=5,academy=5,facility=5,loan=True)}
MANAGERS={'cautious':'Z4S3','balanced':'Z4','aggressive':'Y3'}
POLICIES={'cautious':'expand','balanced':'expand','aggressive':'legacy'}
CELLS=[(s,d) for s in ('cautious','balanced','aggressive') for d in (range(4) if s=='aggressive' else (1,2))]
SCOPES=('league-only','league-cup')
SHA_PROTECTED={'scripts/ap3-material-manifest-v1.json':rv.SHA_MANIFEST,'scripts/ap3-material-metrics.mjs':rv.SHA_METRICS,'src/lib/academyRules.ts':'db78c292146617285217091acc45f8be2a26d1b0184b4476fd8dda53c83b72f2'}

def identity(strategy,scope):
    return dict(manager=MANAGERS[strategy],strategy=strategy,scope=scope,fee=120,referenceCapacity=500,seed=rv.SEED,policy=POLICIES[strategy],profile=PROFILES[strategy])

def inspect_scope(ls,rs,lg,r,scope):
    cs=select(rs,'AP3-R4-cup-scope-charge-v1');eq(len(cs),440)
    enabled=scope=='league-cup';year=collections.defaultdict(collections.Counter);fixtures=set()
    played=home=charged=total=tickets=prize=streak=longest=negative=0
    events=[]
    for i,(c,l) in enumerate(zip(cs,lg)):
        for k in ('season','week','club','fans','capacity','referenceCapacity','fee'):eq(c[k],l[k])
        eq(c['leagueHome'],l['home'])
        rec=c['record'];h=False;p=0
        if rec is not None:
            played+=1
            assert rec['isUserMatch'] is True and rec['season']==c['season'] and rec['week']==c['week']
            assert type(rec['round'])==int and 0<=rec['round']<6 and rv.ROUNDS[rec['round']]==c['week']
            assert isinstance(rec['fixtureId'],str) and rec['fixtureId'] and rec['fixtureId'] not in fixtures
            fixtures.add(rec['fixtureId']);assert rec['homeTeamId']!=rec['awayTeamId']
            assert c['clubId'] in (rec['homeTeamId'],rec['awayTeamId']) and rec['winnerId'] in (rec['homeTeamId'],rec['awayTeamId'])
            h=rec['homeTeamId']==c['clubId']
            p=rv.PRIZES[rec['round']] if rec['winnerId']==c['clubId'] else 250000 if rec['round']==5 else 0
        g=min(c['fans'],c['capacity']) if h else 0
        cost=max(0,g-500)*120 if enabled else 0;ticket=g*150
        eq((c['cupHome'],c['attendance'],c['charge'],c['ticketRevenue']),(h,g,cost,ticket))
        eq((c['postedCount'],c['ticketCount'],c['postedCharge'],c['postedTickets']),(int(enabled and h),int(h),cost,ticket))
        eq(c['afterCash']-c['beforeCash'],c['forecastNet'])
        if c['afterCash']<0:
            streak+=1;negative+=1;longest=max(longest,streak)
            nxt=cs[i+1] if i+1<len(cs) else None
            events.append(dict(season=c['season'],week=c['week'],beforeCash=c['beforeCash'],afterCash=c['afterCash'],forecastNet=c['forecastNet'],cupCharge=cost,leagueHome=c['leagueHome'],nextAfterCash=nxt['afterCash'] if nxt else None))
        else: streak=0
        if c['week']==22:eq(c['afterCash'],ls[c['season']-1]['closingCash'])
        home+=h;charged+=cost>0;total+=cost;tickets+=ticket;prize+=p
        year[c['season']].update({'expense:cup_operations':cost,'income:cup_ticket_sales':ticket,'income:cup_prize':p})
    for y in ls:
        for k,v in year[y['season']].items():eq(y['byCategory'].get(k,0),v)
    for k,v in [('cupPlayed',played),('gate',tickets),('pokal',prize),('negativeWeeks',negative)]:eq(r[k],v)
    eq(played,r['r2Balance']['cupKickoffs']);eq(longest,r['liquidityDiagnostic']['maxConsecutiveNegative'])
    eq(min(ls[0]['openingCash'],*(c['afterCash'] for c in cs)),r['minCash'])
    return dict(played=played,homeGames=home,chargedGames=charged,totalCharge=total,totalTickets=tickets,totalPrizes=prize,negativeWeeks=negative,maxNegativeStreak=longest,exposed=charged>0,negativeEvents=events),cs

def windows(ls,strategy,T,reported):
    if strategy!='aggressive':return rv.window_checks(ls,strategy,T,reported)
    result=[]
    for end in T['B1']['checkpoints']:
        win=ls[end-5:end];I,E=ordinary(sums(win));lastE=ordinary(win[-1]['byCategory'])[1]
        b1=(I-E)/(I+E);b2=win[-1]['closingCash']/lastE
        w=next(x for x in reported if x['end']==end)
        for k,v in [('I',I),('E',E),('weightBalance',b1),('reserve',b2),('netCash',win[-1]['closingCash'])]:near(w[k],v)
        eq(w['B1']['status'],'N/A');eq(w['B2']['status'],'N/A')
        result.append(dict(end=end,I=I,E=E,B1=b1,B2=b2,B1_pass=None,B2_pass=None,annualExpense=lastE,cash=win[-1]['closingCash']))
    return result

def validate_runtime(p,strategy,scope):
    for k,v in identity(strategy,scope).items():eq(p[k],v)
    eq(p['hashes'],SHA_PROTECTED)
    for k in ('sourceHashes','sharedSourceHashes'):
        eq(set(p[k]),{'src/lib/economy.ts','src/context/GameContext.tsx','scripts/economy-stress.ts','src/types/economy.ts','src/components/EconomyView.tsx'})
        for h in p[k].values():assert re.fullmatch('[a-f0-9]{64}',h)

def read_case(root,meta,T,strategy,division,scope):
    name=f'{strategy}-d{division}-{scope}';p=root/(name+'.zip');m=meta[name]
    with zipfile.ZipFile(p) as z:
        raw=z.read('diagnostic.log');report_bytes=z.read('breadth-verdict.json');d=json.loads(report_bytes);v=json.loads(z.read('diagnostic-verdict.json'))
        patch=select(rows(z.read('runtime-patch.log')),'AP3-R4-breadth-prepare-v1');eq(len(patch),1);validate_runtime(patch[0],strategy,scope)
    rs=rows(raw);r=only(rs,'result')['result']
    eq((r['division'],r['strategy'],r['seed'],r['status'],r['weeks'],r['season'],r['stadiumPolicy'],r['recoveryMode'],r['r2Recruitment']),(rv.LEAGUES[division],strategy,rv.SEED,'complete',440,20,POLICIES[strategy],'cost-reduction','position'))
    eq(r['actualPlayedWeeks'],440)
    ids=select(rs,'AP3-R4-breadth-identity-v1');eq(len(ids),1);eq(ids[0],dict(kind='AP3-R4-breadth-identity-v1',**identity(strategy,scope)))
    eq(d['identity'],ids[0]);eq(d['division'],division)
    b=select(rs,'AP3-R3-behaviour-profile-v1');eq(len(b),1);eq(b[0]['profile'],PROFILES[strategy]);eq((b[0]['strategy'],b[0]['recoveryMode'],b[0]['noAutomaticSeasonLoan']),(strategy,'cost-reduction',True))
    if strategy!='aggressive':
        x=select(rs,'AP3-R3-prudent-profile-v1');eq(len(x),1);eq(x[0]['arm'],MANAGERS[strategy]);eq(x[0]['profile'],PROFILES[strategy])
    # All sixteen observed careers happened to have zero debt, not a new aggressive requirement.
    ls=rv.verify_ledger(rs,r);lg=rv.verify_league(ls,rs,division)
    cup,cs=inspect_scope(ls,rs,lg,r,scope)
    other=rv.other_evidence(rs,ls,r,PROFILES[strategy])
    ws=windows(ls,strategy,T,v['windows']);eq(v['windows'],d['windows'])
    limit=T['B3']['aggressiveMaxNegativeWeeks' if strategy=='aggressive' else 'prudentMaxNegativeWeeks']
    ok3=cup['maxNegativeStreak']<=limit
    eq(v['B3']['actual'],cup['maxNegativeStreak']);eq(v['B3']['max'],limit);eq(v['B3']['status'],'PASS' if ok3 else 'FAIL');eq(v['B3'],d['B3'])
    material='PASS' if all(w['B1_pass'] is not False and w['B2_pass'] is not False for w in ws) and ok3 else 'FAIL'
    eq(v['materialDiagnostic'],material);eq(d['materialDiagnostic'],material)
    for k in d['cup']:eq(d['cup'][k],cup[k])
    eq(d['cash'],r['cash']);eq(d['annual'],ls);eq(d['technicalEvidence'],'verified')
    eq(d['sourceHashes'],patch[0]['sourceHashes']);eq(d['sharedSourceHashes'],patch[0]['sharedSourceHashes']);eq(d['protectedHashes'],SHA_PROTECTED)
    sport={k:r[k] for k in ('win','draw','loss','leaguePath','promotions','relegations','championships','cupTitles','finalDivision','stadium','fans')}
    near(d['sporting']['pointsPerLeagueMatch'],(3*r['win']+r['draw'])/440)
    return dict(name=name,strategy=strategy,division=division,scope=scope,artifact=m['artifact'],zipSha256=m['sha256'],logSha256=sha(raw),verdictSha256=sha(report_bytes),seasons=20,weeks=440,material=material,openingCash=ls[0]['openingCash'],cash=r['cash'],minCash=r['minCash'],finalDebt=r['finalDebt'],B3_pass=ok3,cup=cup,windows=ws,other=other,annual=ls,categories=sums(ls),leagueRows=lg,sport=sport,pointsPerMatch=(3*r['win']+r['draw'])/440,patch=patch[0])

def pair(a,b,summary):
    eq((a['strategy'],a['division'],a['scope']),(b['strategy'],b['division'],'league-only'));eq(b['scope'],'league-cup')
    eq(a['openingCash'],b['openingCash']);eq(a['patch']['sharedSourceHashes'],b['patch']['sharedSourceHashes']);eq(a['patch']['hashes'],b['patch']['hashes'])
    for p in ('src/types/economy.ts','src/components/EconomyView.tsx'):eq(a['patch']['sourceHashes'][p],b['patch']['sourceHashes'][p])
    for p in ('src/lib/economy.ts','src/context/GameContext.tsx','scripts/economy-stress.ts'):assert a['patch']['sourceHashes'][p]!=b['patch']['sourceHashes'][p]
    eq(a['cup']['totalCharge'],0)
    old,new=a['categories'],b['categories']
    delta={k:new.get(k,0)-old.get(k,0) for k in sorted(set(old)|set(new))}
    cost=b['cup']['totalCharge'];eq(delta.get('expense:cup_operations',0),cost)
    cashDelta=b['cash']-a['cash'];net=sum(signed(k,v) for k,v in delta.items());eq(net,cashDelta)
    other=net+cost
    eq(summary['strategy'],a['strategy']);eq(summary['division'],a['division'])
    for k,v in [('cashDelta',cashDelta),('directCupCost',cost),('otherNetDelta',other),('categoryDelta',delta),('comparisonScope','equal-horizon'),('exposed',b['cup']['exposed'])]:eq(summary[k],v)
    for x,k in ((a,'control'),(b,'candidate')):
        q=summary[k];eq((q['weeks'],q['cash'],q['material']),(x['weeks'],x['cash'],x['material']))
    identical=all({k:v for k,v in y['byCategory'].items() if k!='expense:cup_operations'}==x['byCategory'] for x,y in zip(a['annual'],b['annual']))
    return dict(strategy=a['strategy'],division=a['division'],controlCash=a['cash'],candidateCash=b['cash'],cashDelta=cashDelta,directCupCost=cost,otherNetDelta=other,categoryDelta=delta,
      otherAnnualIdentical=identical,leagueRowsIdentical=a['leagueRows']==b['leagueRows'],sportSame=a['sport']==b['sport'],controlPoints=a['pointsPerMatch'],candidatePoints=b['pointsPerMatch'],controlMinCash=a['minCash'],candidateMinCash=b['minCash'],controlB3=a['cup']['maxNegativeStreak'],candidateB3=b['cup']['maxNegativeStreak'])

def check_probe(root,meta,T,scope):
    name='probe-'+scope
    with zipfile.ZipFile(root/(name+'.zip')) as z:
        controls=z.read('controls.log').decode()
        for k,v in [('tests',79),('pass',79),('fail',0),('skipped',0),('cancelled',0)]:eq(int(re.search(r'^# '+k+r' (\d+)$',controls,re.M)[1]),v)
        cup=json.loads(z.read('breadth-probe.json'));eq((cup['scope'],cup['checked'],cup['alreadySettledChecks'],cup['status']),(scope,224,4,'PASS'))
        for strategy in PROFILES:
            ps=select(rows(z.read('runtime-'+strategy+'.log')),'AP3-R4-breadth-prepare-v1');eq(len(ps),1);validate_runtime(ps[0],strategy,scope)
            assert 'typecheck-'+strategy+'.log' in z.namelist()
        b=json.loads(z.read('common-reference-probe.json'));eq((b['expectedReference'],b['fee'],b['checked']),(500,120,20))
        cells=b['details'];eq(len(cells),80);seen=set();passed=obs=0
        for c in cells:
            division,seats,fraction=c['division'],c['seats'],c['fraction'];k=(division,seats,fraction);assert k not in seen;seen.add(k)
            assert division in range(4) and seats in (500,1000,1500,2000,2500) and fraction in (0,.25,.5,1)
            fans=2000+seats*fraction
            def year_net(cap):
                gate=min(fans,cap);sponsor=rv.jsround1000(rv.SPONSOR[division]+60*850+gate*12+50*480)
                ops=rv.jsround1000(rv.OPS[rv.LEAGUES[division]]+cap*6+fans*3)
                fee=max(0,gate-500)*120
                return 22*sponsor+11*gate*150-22*ops-11*fee
            ann=year_net(2000+seats)-year_net(2000);years=seats*1000/ann if ann>0 else None
            eq(ann,c['annualNet']);near(years,c['years'])
            if fraction==.25:expected='OBSERVATION';obs+=1
            elif fraction==0:expected='PASS' if ann<=T['B5']['noDemandMaxAnnualNet'] else 'FAIL'
            else:
                bounds=T['B5']['half' if fraction==.5 else 'full'];expected='PASS' if years is not None and bounds['min']<=years<=bounds['max'] else 'FAIL'
            eq(c['status'],expected);passed+=expected=='PASS'
        eq((passed,obs),(60,20));eq(b['b5'],{'passed':60,'failed':0,'observations':20})
    return dict(scope=scope,artifact=meta[name]['artifact'],zipSha256=meta[name]['sha256'],reportedControls=79,reportedForecastCells=224,reportedAlreadySettled=4,reportedLeagueProbeCells=20,reportedTypecheckProfiles=3,B5RecomputedPassed=passed,B5RecomputedObservations=obs)

def main():
    root,metadata,manifest,out=map(pathlib.Path,sys.argv[1:]);m=manifest.read_bytes();eq(sha(m),rv.SHA_MANIFEST);T=json.loads(m)['thresholds']
    items=json.loads(metadata.read_bytes());eq(len(items),19);meta={x['name']:x for x in items};eq(len(meta),19)
    expected={f'{s}-d{d}-{a}' for s,d in CELLS for a in SCOPES}|{'probe-league-only','probe-league-cup','pair-summary'};eq(set(meta),expected)
    for x in items:eq((x['run'],x['commit']),(RUN,COMMIT));eq(sha((root/(x['name']+'.zip')).read_bytes()),x['sha256'])
    cases=[read_case(root,meta,T,s,d,a) for s,d in CELLS for a in SCOPES]
    with zipfile.ZipFile(root/'pair-summary.zip') as z:summary=json.loads(z.read('breadth-pair-summary.json'))
    eq(summary['technicalReports'],16);eq(len(summary['pairs']),8)
    pairs=[]
    for s,d in CELLS:
        a,b=[next(c for c in cases if (c['strategy'],c['division'],c['scope'])==(s,d,o)) for o in SCOPES]
        p=pair(a,b,next(p for p in summary['pairs'] if (p['strategy'],p['division'])==(s,d)));pairs.append(p)
    candidates=[c for c in cases if c['scope']=='league-cup']
    eq(summary['candidateMaterial'],{'passed':sum(c['material']=='PASS' for c in candidates),'failed':sum(c['material']=='FAIL' for c in candidates),'incomplete':0})
    eq(summary['candidateExposed'],sum(c['cup']['exposed'] for c in candidates))
    probes=[check_probe(root,meta,T,a) for a in SCOPES]
    count=dict(archives=len(items),careers=len(cases),pairs=len(pairs),annualLedgers=sum(c['seasons'] for c in cases),leagueWeekRows=sum(c['weeks'] for c in cases),cupWeekRows=sum(c['weeks'] for c in cases),
      B1_pass=sum(w['B1_pass'] is True for c in cases for w in c['windows']),B2_pass=sum(w['B2_pass'] is True for c in cases for w in c['windows']),B3_pass=sum(c['B3_pass'] for c in cases),B1_observed=sum(w['B1_pass'] is None for c in cases for w in c['windows']),B2_observed=sum(w['B2_pass'] is None for c in cases for w in c['windows']))
    for k in ('played','homeGames','chargedGames','totalCharge','totalTickets','totalPrizes','negativeWeeks'):count[k]=sum(c['cup'][k] for c in cases)
    for k in ('contractPairs','staffChoices','stadiumSteps','reportedVerifiedCommittedSavepoints','reportedBrowserRegression'):count[k]=sum(c['other'][k] for c in cases)
    count['candidateMaterialPassed']=sum(c['material']=='PASS' for c in candidates)
    count['candidateExposed']=sum(c['cup']['exposed'] for c in candidates)
    count['controlMaterialPassed']=sum(c['material']=='PASS' for c in cases if c['scope']=='league-only')
    count['candidateB1Passed']=sum(w['B1_pass'] is True for c in candidates for w in c['windows'])
    count['candidateB2Passed']=sum(w['B2_pass'] is True for c in candidates for w in c['windows'])
    count['candidateB3Passed']=sum(c['B3_pass'] for c in candidates)
    # Full ledgers and weekly records were audited; keep their hash-linked summaries in durable output.
    compact=[{k:v for k,v in c.items() if k not in ('annual','leagueRows')} for c in cases]
    result=dict(kind='AP3-RV12-v1',status='verified',run=RUN,commit=COMMIT,manifestSha256=rv.SHA_MANIFEST,artifacts=items,counts=count,probes=probes,pairs=pairs,cases=compact,limits=['Recorded evidence, not replay of game engine or native client.','Unit/forecast/typecheck/storage/browsers are original-run reported evidence; B5 and career ledgers independently recalculated.','Aggressive B1/B2 observations, not failures or binding PASS.','Same diagnostic seed as RV11; formal 120 scenario holdout not started.'])
    out.write_text(json.dumps(result,separators=(",",":"),ensure_ascii=False)+'\n')
    print(json.dumps(count,indent=2))
    for p in pairs:print(p['strategy'],p['division'],'cash',p['controlCash'],p['candidateCash'],'direct',p['directCupCost'],'other',p['otherNetDelta'],'same',p['otherAnnualIdentical'],p['leagueRowsIdentical'],p['sportSame'])
if __name__=='__main__':main()
