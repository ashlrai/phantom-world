# Public source notes

## Pinned baseline

[Phantom World c918389ecff4](https://github.com/ashlrai/phantom-world/tree/c918389ecff4a11c9bd98292612189c828ee88dc) was the package baseline. [The existing observer](https://github.com/ashlrai/phantom-world/blob/c918389ecff4a11c9bd98292612189c828ee88dc/docs/observer.md#L19-L35) scopes its own feed, revision and freshness. Its [failure and authority rules](https://github.com/ashlrai/phantom-world/blob/c918389ecff4a11c9bd98292612189c828ee88dc/docs/observer.md#L45-L51) keep the observation separate from game decisions. The observatory adds no path to that reader, rooms or the [root test registry](https://github.com/ashlrai/phantom-world/blob/c918389ecff4a11c9bd98292612189c828ee88dc/scripts/test-platform.js#L5-L12).

## What the public code establishes

The following type definitions and pure projections were inspected at [ashlrai/phantom 16acb794eb07a578df18a587a2c36978024bfd54](https://github.com/ashlrai/phantom/tree/16acb794eb07a578df18a587a2c36978024bfd54). These links describe field semantics only. No upstream code, real reports or fleet data are embedded here.

| Public reference | Meaning used in the display |
| --- | --- |
| [Node record · state.ts L21–36](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/drive/nodes/state.ts#L21-L36) | Heartbeat, advertised capabilities, reported usage and slot limits are distinct. |
| [Job requirements · queue-v1.ts L8–15](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/drive/nodes/queue-v1.ts#L8-L15) | A capability advertises potential suitability. Conditions on execution still apply. |
| [Reachability policy · node-reach-view.ts L1–21](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/fleet/node-reach-view.ts#L1-L21) | A heartbeat or lease supplies observation time. Missing timestamps are inconclusive. This upstream helper uses a 120-second window. |
| [Reach projection · node-reach-view.ts L58–65](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/fleet/node-reach-view.ts#L58-L65) | Future times are unknown. Old records are stale. |
| [Explicit reachability · nodes-pool.ts L24–35](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/fleet/nodes-pool.ts#L24-L35) | A separate node-pool view can carry explicit offline evidence. A missing heartbeat alone cannot establish disconnection. |
| [Node readiness and pool shape · node-readiness.ts L24–81](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/resources/node-readiness.ts#L24-L81) | Readiness, platform, lane counts, availability and lane triage have distinct meanings. |
| [Availability and blockers · node-readiness.ts L151–187](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/resources/node-readiness.ts#L151-L187) | Capacity excludes unavailable pools. Stalls are advisory signals and can coexist with an observed worker. |
| [Worker sessions · runs-sessions.ts L55–85](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/fleet/runs-sessions.ts#L55-L85) | The process-table signal can be yes, no or unknown. A running status can also be inferred from other activity. |
| [Worker reconciliation · session-reconciliation.ts L19–36](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/fleet/session-reconciliation.ts#L19-L36) | A missing process reading does not prove completion. A live process does not prove progress. |
| [Claim execution · claim-execution-evidence.ts L32–49](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/fleet/claim-execution-evidence.ts#L32-L49) | A qualified claim with a healthy check and no worker is different from unavailable worker evidence. |
| [Claim freshness and authority · claim-execution-evidence.ts L62–105](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/fleet/claim-execution-evidence.ts#L62-L105) | The process snapshot window is 60 seconds. The upstream report carries no authority. |
| [Lane evidence · fleet-triage.ts L79–90](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/decide/fleet-triage.ts#L79-L90) | Time since progress and the observation clock are different. The default quiet threshold is 15 minutes. |
| [Lane classification · fleet-triage.ts L108–117](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/decide/fleet-triage.ts#L108-L117) | Upstream triage distinguishes healthy, idle, stalled and guardrail holds. It can classify missing progress time on a busy lane as stalled. |
| [Provider scope · provider-aggregation-types.ts L23–53](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/resources/provider-aggregation-types.ts#L23-L53) | Grouping alone establishes no authority. Missing dimensions and links need explicit treatment. |
| [Shared pool verification · provider-aggregation.ts L129–143](https://github.com/ashlrai/phantom/blob/16acb794eb07a578df18a587a2c36978024bfd54/src/core/resources/provider-aggregation.ts#L129-L143) | A shared pool needs exact current scope, observed members and validated source proof. |

## Decisions specific to this package

- The [display schema](CONTRACT.md) uses integer aliases and small enums. The local terms build, test and review are examples of advertised capabilities. A node platform is metadata, never a test result for that platform.
- The display uses a single conservative 60-second horizon for every record and the whole snapshot. The caller must also honor shorter upstream validity windows. An upstream exporter should withhold or revoke evidence as soon as it ceases to qualify.
- `connected` on a pool describes an explicitly reported node-to-pool link in this exercise. It is a local field distinct from the availability flag. It makes no statement about a real provider session. Worker-to-pool links require explicit attribution for the same node. There is no provider, entitlement, currency or balance aggregation here.
- Work triage is an already classified lane reading with an exact local worker binding. The display requires fresh process evidence for active lane states. It never interprets a silent source as a stall or reads output to classify one. A guardrail hold is shown separately. Idle lanes need no active work row.
- The [exercise](exercise.js) uses a fixed UTC clock starting 2026-01-01 18:00:00. All node, worker, pool and work observations, relationships and times were authored for this demo. Neither the public repositories nor this test fixture establish that a fleet exists or that a process was observed in the real world.

The UI icons, skyline, exercise data and code were created for this package. They use system fonts and the repository's [MIT license](LICENSE). The browser makes no requests to the references above.
