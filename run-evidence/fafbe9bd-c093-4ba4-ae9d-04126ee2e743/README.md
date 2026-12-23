# NightGuard — six-hour run evidence

**Final chain:** `fafbe9bd-c093-4ba4-ae9d-04126ee2e743`  
**December 23, 2026:** 13:49:05–19:49:05 IST (08:19:05–14:19:05 UTC).  
**Target:** Simple Statistics, upstream revision `bfd6fa3680b27dd83c0a1beb4fc17aa1298f421f`; approved local test projection `f8bd4a794e49e342ccb86df69a5cc99ddb46825b`.  
**NightGuard implementation:** [`2dd7567`](https://github.com/Tanishgehlot05/NightGuard/commit/2dd756725360602d50b42f1e65806571cceb8c66).

- [Cumulative morning report](night-report.md) — report generated at the fixed six-hour deadline.
- [Batch timeline](batch-timeline.csv) — 22 completed batches, 1 deadline marker, 35,200 numerical comparisons.
- [Batch logs](Batches/) — individual event, checkpoint, recovery, model usage and result records, including the final deadline marker.
- [Model routing log](model-routing.jsonl) — actual GPT and Gemini selection and fallback.
- [Run configuration reference](run-config-reference.json) — approved test configuration; local paths removed.
- [Target provenance](Target_Reference/UPSTREAM.json) — pinned repository/reference information.

The original report and records are exported from the actual completed run. This public copy excludes credentials, private paths, tool transcripts and unrelated local artifacts. No timestamps, counts or outcomes were fabricated. The final batch marker is not an extra completed batch. One of seven repair proposals passed scoped verification and was held for human review; the other six were rejected. No proposals were merged. The recorded baseline gate does not imply every proposed patch passed.

The six-hour window included periodic work and network pauses; it did not represent six hours of uninterrupted computation. Main implementation CI and SonarQube analysis are separate from target repair verification.

[Main source repository](https://github.com/Tanishgehlot05/NightGuard/tree/main) · [Main SonarQube dashboard](https://sonarcloud.io/summary/overall?id=Tanishgehlot05_NightGuard&branch=main)
