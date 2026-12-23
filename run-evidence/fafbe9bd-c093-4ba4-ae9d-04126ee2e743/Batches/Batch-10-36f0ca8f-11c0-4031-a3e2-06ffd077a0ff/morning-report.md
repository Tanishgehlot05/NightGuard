# NightGuard · HOLD

Run 36f0ca8f-11c0-4031-a3e2-06ffd077a0ff · 2026-12-23T10:58:29.441Z → 2026-12-23T10:58:41.833Z
Exploration batch: 10 · compared 1600 fresh input cases
Stable: f8bd4a794e49e342ccb86df69a5cc99ddb46825b · Candidate: f8bd4a794e49e342ccb86df69a5cc99ddb46825b · 0 changed paths
SonarQube: OK · Proposed: NOT EVALUATED · Merged: NOT EVALUATED

## First decision
Review standardDeviation differs on 146 inputs before deploying.
## Findings
- error · Differential · standardDeviation differs on 146 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"standardDeviation","args": 1854 ,"expected":"1.1750000000000001e+154","actual":"actual=Infinity; expected=1.1750000000000001e+154; symmetric scale=1.1750000000000001e+154","repairFiles": "src/standard deviation.js" }
- error · Differential · sampleCorrelation differs on 146 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"sampleCorrelation","args": 1854 ,"expected":"1","actual":"actual=NaN; expected=1; identical vector scale=1.1750000000000001e+154","repairFiles": "src/sample correlation.js" }
- error · Differential · linearRegression differs on 146 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"linearRegression","args": 1854 ,"expected":"1","actual":"actual=NaN; expected=1; linear y=x scale=1.1750000000000001e+154","repairFiles": "src/linear regression.js" }
- error · Differential · sampleSkewness differs on 197 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"sampleSkewness","args": 1803 ,"expected":"0","actual":"actual=NaN; expected=0; symmetric scale=1.175e+103","repairFiles": "src/sample skewness.js" }
- error · Differential · sampleKurtosis differs on 200 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"sampleKurtosis","args": 1800 ,"expected":"-6","actual":"actual=NaN; expected=-6; symmetric pairs scale=1.175e+100","repairFiles": "src/sample kurtosis.js" }
- error · Differential · probit differs on 184 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"probit","args": 1816 ,"expected":"finite","actual":"actual=-Infinity; expected=finite; p=1.0599999999999999e-17","repairFiles": "src/probit.js" }
## Reproduction
Configure the two revisions above and run pnpm shift with unit, differential. Use the same operator policy and pinned tests.
## Evidence
- intelligence: {"stable":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b","candidate":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b","files":  ,"count":0,"quality":{"gate":"OK","analysis":"20a3e57b-672d-4052-9d11-cb37c57d407a","issues": {"rule":"javascript:S6534","severity":"MAJOR","line":3},{"rule":"javascript:S6534","severity":"MAJOR","line":3},{"rule":"javascript:S6534","severity":"MAJOR","line":3},{"rule":"javascript:S6534","severity":"MAJOR","line":4},{"rule":"javascript:S6534","severity":"MAJOR","line":4},{"rule":
- issue-backlog: {"status":"READ","issues": {"number":920,"title":"harmonicMean returns 0 for very small values (reciprocal overflow)","matchedProbes": "harmonicMean" },{"number":919,"title":"sampleSkewness/sampleKurtosis return NaN at large scale","matchedProbes": "sampleSkewness","sampleKurtosis" },{"number":918,"title":"normalDistribution cumulative returns exactly 0/1 in tails; pdf returns 0 for large sd","matchedProbes": "normalDistribution" },{"number":917,"title":"sampleCorrelation and linearRegression re
- plan: {"checks": "unit","differential" ,"testsPreserved":true,"targets":  ,"previous":{"id":"f71dc9c2-4c13-4006-8657-8ba99ccf30b1","errors":7},"choice":"candidate","qualityIssues":22}
- environment: {"image":"sha256:10434b512cda4bf15161beb3b89f4919d081187fcb23604dcdfe084ecdde90a1","stable":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b","candidate":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b"}
- candidate: {"tests":true,"findings":  ,"latencies":  }
- stable: {"tests":true,"findings":  ,"latencies":  }
- investigate: {"order": "candidate","stable" ,"parallel":1}
- differential: {"findings": {"source":"Differential","severity":"error","title":"standardDeviation differs on 146 inputs","evidence":"{ "file ": "src/nightguard statistics adapter.mjs ", "probe ": "standardDeviation ", "args ": 1854 , "expected ": "1.1750000000000001e+154 ", "actual ": "actual=Infinity; expected=1.1750000000000001e+154; symmetric scale=1.1750000000000001e+154 ", "repairFiles ":  "src/standard deviation.js " }"},{"source":"Differential","severity":"error","title":"sampleCorrelation differs on 1
- diagnosis: {"findings": {"source":"Differential","severity":"error","title":"standardDeviation differs on 146 inputs","evidence":"{ "file ": "src/nightguard statistics adapter.mjs ", "probe ": "standardDeviation ", "args ": 1854 , "expected ": "1.1750000000000001e+154 ", "actual ": "actual=Infinity; expected=1.1750000000000001e+154; symmetric scale=1.1750000000000001e+154 ", "repairFiles ":  "src/standard deviation.js " }"},{"source":"Differential","severity":"error","title":"sampleCorrelation differs on 1
- triage: {"choice":"engineering"}
- repair-1: {"status":"DEFERRED BUDGET"}
- decision: {"original":"HOLD","gate":"OK","proposed":"NOT EVALUATED","merged":"NOT EVALUATED","validBaseline":true,"humanReview":true}
Tirion operations completed: 1. Token cost not measured.
## Recovery and escalation
See summary.json for structured evidence, events.jsonl for the timeline. No changes merged.
