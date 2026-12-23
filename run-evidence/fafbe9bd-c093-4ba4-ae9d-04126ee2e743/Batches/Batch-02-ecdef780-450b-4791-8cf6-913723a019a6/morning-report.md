# NightGuard · HOLD

Run ecdef780-450b-4791-8cf6-913723a019a6 · 2026-12-23T08:37:25.034Z → 2026-12-23T08:47:50.405Z
Exploration batch: 2 · compared 1600 fresh input cases
Stable: f8bd4a794e49e342ccb86df69a5cc99ddb46825b · Candidate: f8bd4a794e49e342ccb86df69a5cc99ddb46825b · 0 changed paths
SonarQube: OK · Proposed: BLOCKED · Merged: NOT EVALUATED

## First decision
Review harmonicMean differs on 13 inputs before deploying.
## Findings
- error · Differential · harmonicMean differs on 13 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"harmonicMean","args": 250 ,"expected":"1.025e-320","actual":"actual=0; expected=1.025e-320; equal inputs=1.025e-320, n=14","repairFiles": "src/harmonic mean.js" }
- error · Differential · standardDeviation differs on 96 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"standardDeviation","args": 200 ,"expected":"1e+250","actual":"actual=Infinity; expected=1e+250; symmetric scale=1e+250","repairFiles": "src/standard deviation.js" }
- error · Differential · sampleCorrelation differs on 96 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"sampleCorrelation","args": 200 ,"expected":"1","actual":"actual=NaN; expected=1; identical vector scale=1e+250","repairFiles": "src/sample correlation.js" }
- error · Differential · linearRegression differs on 96 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"linearRegression","args": 200 ,"expected":"1","actual":"actual=NaN; expected=1; linear y=x scale=1e+250","repairFiles": "src/linear regression.js" }
- error · Differential · sampleSkewness differs on 147 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"sampleSkewness","args": 200 ,"expected":"0","actual":"actual=NaN; expected=0; symmetric scale=1e+250","repairFiles": "src/sample skewness.js" }
- error · Differential · sampleKurtosis differs on 173 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"sampleKurtosis","args": 200 ,"expected":"-6","actual":"actual=NaN; expected=-6; symmetric pairs scale=1e+250","repairFiles": "src/sample kurtosis.js" }
- error · Differential · probit differs on 184 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"probit","args": 200 ,"expected":"finite","actual":"actual=-Infinity; expected=finite; p=1e-201","repairFiles": "src/probit.js" }
## Reproduction
Configure the two revisions above and run pnpm shift with unit, differential. Use the same operator policy and pinned tests.
## Evidence
- plan: {"checks": "unit","differential" ,"choice":"candidate","targets":  ,"previous":{"id":"fafbe9bd-c093-4ba4-ae9d-04126ee2e743","errors":7},"qualityIssues":22,"testsPreserved":true}
- stable: {"tests":true,"findings":  ,"latencies":  }
- triage: {"choice":"engineering"}
- repair-1: {"id":"d7791695-db5d-4af6-9d36-bf5576d7cdcb","sha":"328b0eff3c04927109c5ca40bdc64d4fdce31a40","exit":0,"path":"artifacts/d7791695-db5d-4af6-9d36-bf5576d7cdcb/proposal","ended":"2026-12-23T08:39:41.871Z","files": "src/standard deviation.js" ,"status":"PROPOSED","started":"2026-12-23T08:38:32.491Z","summary":"src/standard deviation.js | 27 +++++++++++++++++++++++---- n 1 file changed, 23 insertions(+), 4 deletions(-)","instructions":"Repair only src/standard deviation.js. Read with read slice, edi
- repair-2: {"id":"cca5bdd9-ed05-445c-9244-20952f9a2f12","sha":"561d136e0330f17e61edff983c322a05c9340203","exit":0,"path":"artifacts/cca5bdd9-ed05-445c-9244-20952f9a2f12/proposal","ended":"2026-12-23T08:40:59.306Z","files": "src/standard deviation.js" ,"status":"PROPOSED","started":"2026-12-23T08:39:55.891Z","summary":"src/standard deviation.js | 28 ++++++++++++++++++++++++---- n 1 file changed, 24 insertions(+), 4 deletions(-)","instructions":"Repair only src/standard deviation.js. Read with read slice, ed
- verify-1: {"sha":"328b0eff3c04927109c5ca40bdc64d4fdce31a40","tests":false,"status":"REJECTED","quality":{"gate":"UNAVAILABLE"},"reasons": "Node suite failed or empty: not ok 3 - zero-length array corner case not ok 77 - standardDeviation error: 'Missing expected exception.' operator: 'throws' error: '1 subtest failed'" ,"findings": {"title":"Node suite failed or empty","source":"node:test","evidence":"not ok 3 - zero-length array corner case not ok 77 - standardDeviation error: 'Missing expected exception
- candidate: {"tests":true,"findings":  ,"latencies":  }
- diagnosis: {"errors":7,"findings": {"title":"harmonicMean differs on 13 inputs","source":"Differential","evidence":"{ "file ": "src/nightguard statistics adapter.mjs ", "probe ": "harmonicMean ", "args ": 250 , "expected ": "1.025e-320 ", "actual ": "actual=0; expected=1.025e-320; equal inputs=1.025e-320, n=14 ", "repairFiles ":  "src/harmonic mean.js " }","severity":"error"},{"title":"standardDeviation differs on 96 inputs","source":"Differential","evidence":"{ "file ": "src/nightguard statistics adapter.
- environment: {"image":"sha256:10434b512cda4bf15161beb3b89f4919d081187fcb23604dcdfe084ecdde90a1","stable":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b","candidate":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b"}
- investigate: {"order": "candidate","stable" ,"parallel":1}
- differential: {"inputs":1600,"ranges": {"max":399,"min":200,"file":"src/nightguard statistics adapter.mjs","name":"harmonicMean"},{"max":399,"min":200,"file":"src/nightguard statistics adapter.mjs","name":"standardDeviation"},{"max":399,"min":200,"file":"src/nightguard statistics adapter.mjs","name":"sampleCorrelation"},{"max":399,"min":200,"file":"src/nightguard statistics adapter.mjs","name":"linearRegression"},{"max":399,"min":200,"file":"src/nightguard statistics adapter.mjs","name":"sampleSkewness"},{"ma
- intelligence: {"count":0,"files":  ,"github":{"status":"LOCAL"},"stable":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b","quality":{"gate":"OK","issues": {"line":3,"rule":"javascript:S6534","severity":"MAJOR"},{"line":3,"rule":"javascript:S6534","severity":"MAJOR"},{"line":3,"rule":"javascript:S6534","severity":"MAJOR"},{"line":4,"rule":"javascript:S6534","severity":"MAJOR"},{"line":4,"rule":"javascript:S6534","severity":"MAJOR"},{"line":4,"rule":"javascript:S6534","severity":"MAJOR"},{"line":5,"rule":"javascript:
- issue-backlog: {"issues": {"title":"harmonicMean returns 0 for very small values (reciprocal overflow)","number":920,"matchedProbes": "harmonicMean" },{"title":"sampleSkewness/sampleKurtosis return NaN at large scale","number":919,"matchedProbes": "sampleSkewness","sampleKurtosis" },{"title":"normalDistribution cumulative returns exactly 0/1 in tails; pdf returns 0 for large sd","number":918,"matchedProbes": "normalDistribution" },{"title":"sampleCorrelation and linearRegression return NaN at large scale (inte
- verify-2: {"status":"REJECTED","sha":"561d136e0330f17e61edff983c322a05c9340203","quality":{"gate":"ERROR","analysis":"fc79003f-65e9-44e7-8f90-928cb6ba90a6","issues": {"rule":"javascript:S6534","severity":"MAJOR","line":3},{"rule":"javascript:S6534","severity":"MAJOR","line":3},{"rule":"javascript:S6534","severity":"MAJOR","line":3},{"rule":"javascript:S6534","severity":"MAJOR","line":4},{"rule":"javascript:S6534","severity":"MAJOR","line":4},{"rule":"javascript:S6534","severity":"MAJOR","line":4},{"rule":
- decision: {"original":"HOLD","gate":"OK","proposed":"BLOCKED","merged":"NOT EVALUATED","validBaseline":true,"humanReview":true}
Tirion operations completed: 2. Token cost not measured.
## Recovery and escalation
- 2026-12-23T08:39:55.717Z · review-1 · REJECTED
- 2026-12-23T08:45:15.908Z · shift · RECOVERED
- 2026-12-23T08:47:50.271Z · review-2 · REJECTED
See summary.json for structured evidence, events.jsonl for the timeline. No changes merged.
