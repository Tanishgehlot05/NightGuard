# NightGuard · HOLD

Run 2bc0257d-918e-4553-a3a8-91b2cd696313 · 2026-12-23T12:45:53.479Z → 2026-12-23T12:47:28.561Z
Exploration batch: 17 · compared 1600 fresh input cases
Stable: f8bd4a794e49e342ccb86df69a5cc99ddb46825b · Candidate: f8bd4a794e49e342ccb86df69a5cc99ddb46825b · 0 changed paths
SonarQube: OK · Proposed: NOT EVALUATED · Merged: NOT EVALUATED

## First decision
Review harmonicMean differs on 13 inputs before deploying.
## Findings
- error · Differential · harmonicMean differs on 13 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"harmonicMean","args": 3250 ,"expected":"1.325e-320","actual":"actual=0; expected=1.325e-320; equal inputs=1.325e-320, n=5","repairFiles": "src/harmonic mean.js" }
- error · Differential · standardDeviation differs on 96 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"standardDeviation","args": 3200 ,"expected":"1.2999999999999999e+250","actual":"actual=Infinity; expected=1.2999999999999999e+250; symmetric scale=1.2999999999999999e+250","repairFiles": "src/standard deviation.js" }
- error · Differential · sampleCorrelation differs on 96 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"sampleCorrelation","args": 3200 ,"expected":"1","actual":"actual=NaN; expected=1; identical vector scale=1.2999999999999999e+250","repairFiles": "src/sample correlation.js" }
- error · Differential · linearRegression differs on 96 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"linearRegression","args": 3200 ,"expected":"1","actual":"actual=NaN; expected=1; linear y=x scale=1.2999999999999999e+250","repairFiles": "src/linear regression.js" }
- error · Differential · sampleSkewness differs on 147 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"sampleSkewness","args": 3200 ,"expected":"0","actual":"actual=NaN; expected=0; symmetric scale=1.2999999999999999e+250","repairFiles": "src/sample skewness.js" }
- error · Differential · sampleKurtosis differs on 173 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"sampleKurtosis","args": 3200 ,"expected":"-6","actual":"actual=NaN; expected=-6; symmetric pairs scale=1.2999999999999999e+250","repairFiles": "src/sample kurtosis.js" }
- error · Differential · probit differs on 184 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"probit","args": 3200 ,"expected":"finite","actual":"actual=-Infinity; expected=finite; p=1.1e-201","repairFiles": "src/probit.js" }
- error · Differential · normalDistribution differs on 200 inputs — {"file":"src/nightguard statistics adapter.mjs","probe":"normalDistribution","args": 3200 ,"expected":"4.86514976099308e-309","actual":"actual=0; expected=4.86514976099308e-309; density at mean; sd=8.2e+307","repairFiles": "src/normal distribution.js" }
## Reproduction
Configure the two revisions above and run pnpm shift with unit, differential. Use the same operator policy and pinned tests.
## Evidence
- intelligence: {"stable":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b","candidate":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b","files":  ,"count":0,"quality":{"gate":"OK","analysis":"20a3e57b-672d-4052-9d11-cb37c57d407a","issues": {"rule":"javascript:S6534","severity":"MAJOR","line":3},{"rule":"javascript:S6534","severity":"MAJOR","line":3},{"rule":"javascript:S6534","severity":"MAJOR","line":3},{"rule":"javascript:S6534","severity":"MAJOR","line":4},{"rule":"javascript:S6534","severity":"MAJOR","line":4},{"rule":
- issue-backlog: {"status":"READ","issues": {"number":920,"title":"harmonicMean returns 0 for very small values (reciprocal overflow)","matchedProbes": "harmonicMean" },{"number":919,"title":"sampleSkewness/sampleKurtosis return NaN at large scale","matchedProbes": "sampleSkewness","sampleKurtosis" },{"number":918,"title":"normalDistribution cumulative returns exactly 0/1 in tails; pdf returns 0 for large sd","matchedProbes": "normalDistribution" },{"number":917,"title":"sampleCorrelation and linearRegression re
- plan: {"checks": "unit","differential" ,"testsPreserved":true,"targets":  ,"previous":{"id":"b5f512b7-6773-430f-ad23-2bf9ced78d76","errors":8},"choice":"candidate","qualityIssues":22}
- environment: {"image":"sha256:10434b512cda4bf15161beb3b89f4919d081187fcb23604dcdfe084ecdde90a1","stable":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b","candidate":"f8bd4a794e49e342ccb86df69a5cc99ddb46825b"}
- candidate: {"tests":true,"findings":  ,"latencies":  }
- stable: {"tests":true,"findings":  ,"latencies":  }
- investigate: {"order": "candidate","stable" ,"parallel":1}
- differential: {"findings": {"source":"Differential","severity":"error","title":"harmonicMean differs on 13 inputs","evidence":"{ "file ": "src/nightguard statistics adapter.mjs ", "probe ": "harmonicMean ", "args ": 3250 , "expected ": "1.325e-320 ", "actual ": "actual=0; expected=1.325e-320; equal inputs=1.325e-320, n=5 ", "repairFiles ":  "src/harmonic mean.js " }"},{"source":"Differential","severity":"error","title":"standardDeviation differs on 96 inputs","evidence":"{ "file ": "src/nightguard statistics 
- diagnosis: {"findings": {"source":"Differential","severity":"error","title":"harmonicMean differs on 13 inputs","evidence":"{ "file ": "src/nightguard statistics adapter.mjs ", "probe ": "harmonicMean ", "args ": 3250 , "expected ": "1.325e-320 ", "actual ": "actual=0; expected=1.325e-320; equal inputs=1.325e-320, n=5 ", "repairFiles ":  "src/harmonic mean.js " }"},{"source":"Differential","severity":"error","title":"standardDeviation differs on 96 inputs","evidence":"{ "file ": "src/nightguard statistics 
- triage: {"choice":"engineering"}
- repair-1: {"status":"DEFERRED BUDGET"}
- decision: {"original":"HOLD","gate":"OK","proposed":"NOT EVALUATED","merged":"NOT EVALUATED","validBaseline":true,"humanReview":true}
Tirion operations completed: 1. Token cost not measured.
## Recovery and escalation
- 2026-12-23T12:46:55.369Z · shift · RECOVERED
See summary.json for structured evidence, events.jsonl for the timeline. No changes merged.
