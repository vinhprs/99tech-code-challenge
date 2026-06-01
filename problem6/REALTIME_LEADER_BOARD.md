# Live Scoreboard

## Summary

API service for a top-10 user leaderboard with live updates. Users earn points from completing an action elsewhere on the site, and the board reflects ranking changes without a refresh. We support multiple boards: all-time and rolling windows for day, week, and month, each available globally and scoped to the user's region. The interesting part of the design is how we keep clients from forging their own scores. Everything else falls out of that decision.

## Context

The leaderboard is a top-10 view on the homepage. When a user finishes an action somewhere else in the product, the action service tells us they've earned credit and we update their score. The action itself, and what makes one valid, is not our concern here. We just need a score-write path and a way to push the new ranking to anyone watching.

Two things stop this from being a CRUD service. First, the score-write endpoint is exposed to the browser, so a hostile user can replay or forge requests. Second, "live updates" doesn't compose well with horizontal scaling if you don't plan for it.

## Goals

Authenticated users can perform an action and have their score increase. The top-10 endpoint stays fast even with millions of users. Connected clients see a ranking change within roughly a second of the score write. A malicious user cannot inflate their own score by tampering with API traffic. The system holds up at the 3M user scale we're projecting without a rewrite.

## Architecture

![Architecture](diagrams/architecture.png)

Stateless API nodes behind a load balancer. Postgres is the source of truth. Redis holds the leaderboard as a sorted set and acts as a Pub/Sub bus so a score update on one node can reach SSE clients connected to another.

Score writes are a single-row UPDATE plus one ZADD. Leaderboard reads never touch Postgres. The thing the API nodes share is the Redis Pub/Sub channel, which is what makes fan-out work without sticky sessions.

## Score integrity

This is the central decision. We use three layers, each closing a specific gap.

JWT covers authentication. The user ID is read from the verified token, never from the request body. By itself, this only stops impersonation. A logged-in user can still forge their own score.

So the client never sends a points value. When an action begins, the client calls `POST /actions/start`. The server records what that action is worth and returns a one-time `actionToken`. When the action finishes, the client calls `POST /score/complete` with that token, and the server applies the points it already decided on. Because the client doesn't choose the value, score forgery reduces to forging a random UUID, which is not a useful attack.

The third layer is concurrency. The obvious flow (read the token, check status, update to consumed, apply score) has a TOCTOU bug. Under load, two requests can both pass the status check before either has written, so the user gets paid twice for one action. We fold the check into the write:

```sql
BEGIN;
  UPDATE actions
     SET status = 'CONSUMED', consumed_at = now()
   WHERE id = $token
     AND user_id = $userId
     AND status = 'PENDING'
     AND expires_at > now();
  -- rowCount = 0 means token missing, already used, or expired. Return 409.

  UPDATE users
     SET score = score + $expected_points
   WHERE id = $userId
   RETURNING score;
COMMIT;
```

The WHERE clause is the lock. Concurrent consumers race on the UPDATE, exactly one wins, the rest affect zero rows and get a 409. The score increment happens in the database, not in app code, so two valid actions for the same user can't lose each other.

The `actions` table doubles as an audit log. Every score change has an origin we can point at when investigating suspected cheating. The anti-cheat team consumes this; we just produce it.

What this doesn't catch is a user automating the real action. They can still call our endpoints in a loop. The difference is that each call is logged with a token ID, rate-limited per user, and inspectable later. The detection logic isn't here.

## Leaderboard storage

Postgres can serve `ORDER BY score DESC LIMIT 10` and at small scale that's fine. We don't use it for two reasons. Every leaderboard read would hit the primary DB, which puts read contention on the same connections as score writes. And asking for an arbitrary user's rank is O(n) in user count, which is too slow at 3M users for the "your rank is #123,456" feature.

Redis sorted sets give all of this in log time. `ZADD` to update a score, `ZREVRANGE 0 9` for the top 10, `ZREVRANK` for any user's position. The cost of top-10 doesn't grow with user count.

Postgres remains authoritative. Redis is a derived view that can be rebuilt at any time from `SELECT id, score FROM users`. The write order matters: we commit to Postgres first, then update Redis, then publish. If the Redis write fails, the score is still durable and a reconciliation job catches it. Redis lagging is fine; Redis being ahead of the database isn't, because that would mean we acknowledged a score that doesn't actually exist.

If exactly-once Redis updates become important later, the next step is an outbox pattern. We don't need it yet.

## Live updates

SSE, not WebSocket. The scoreboard is one-directional, and SSE handles reconnection natively through the `EventSource` API. Plain HTTP means no proxy gymnastics. If the product later needs bidirectional features like chat or presence, we revisit; for "broadcast the top-10 when it changes" SSE is enough.

Fan-out across API nodes goes through Redis Pub/Sub. After a score write, the node that handled it publishes the new top-10 on a channel. Every API node subscribes and forwards the message to its own SSE clients. Each published message carries the full state, so a dropped message is recovered on the next change. Pub/Sub being best-effort is acceptable here.

On connect we send the current snapshot right away, so the client never sees an empty board waiting for the first event.

## Time windows and regional boards

We maintain more than one leaderboard. All-time, rolling day, rolling week, rolling month, each available globally and scoped to the user's region. Implementation is one Redis sorted set per board.

Keys look like this:

```
leaderboard:global:alltime
leaderboard:global:today:2024-01-15
leaderboard:global:week:2024-W03
leaderboard:global:month:2024-01
leaderboard:vn:alltime
leaderboard:vn:today:2024-01-15
leaderboard:vn:week:2024-W03
leaderboard:vn:month:2024-01
```

When a score increases, the API issues a `ZINCRBY` against every board the user belongs to. For a user with a region set, that's eight writes per score event: four time windows globally and four for their region. Redis pipelines all of them in a single round trip so the added latency is negligible.

Dated keys carry a TTL set when first created. The day key sticks around for a couple of days past its date, week and month proportionally longer. All-time has no TTL. This buys us a yesterday's-winners view for short windows without paying for unbounded historical storage. There's no reset cron job. A new day just means writing to a new dated key and reading from it; the previous day's key keeps serving reads until it expires.

Timezone is UTC for everyone. "Today" means the UTC day. The alternative, per-user local day, means a different "today" board for each timezone, which is doable but multiplies the key count for limited product value. If a regional product team wants their own day boundary later, we can add a second set of keys aligned to that region's timezone without touching the global ones.

Regions come from the user record, set at signup based on IP or chosen explicitly. The choice of region taxonomy is a product decision. Code-wise we just need a stable string per user. ISO country codes work; so do app-defined regions like APAC or EMEA. If a user has no region we skip the regional writes for them and they appear on the global boards only.

Pub/Sub is per-board. Each ZSET has its own channel, so an SSE client looking at "this week in VN" subscribes to `leaderboard:vn:week:2024-W03:updates` and doesn't receive broadcasts for all-time or other regions. This keeps fan-out cost proportional to actual interest. Channels for dated keys are stable for the duration of that key; when a new week begins, clients reconnect to the new channel as part of their normal SSE flow.

## API

All endpoints take a JWT. The user ID comes from the token.

```
POST /v1/actions/start          → { actionToken, expiresIn }
POST /v1/score/complete         → { newScore, rank }     [body: actionToken]
GET  /v1/leaderboard            → { topTen, asOf }       [query: window, region]
GET  /v1/leaderboard/stream     → text/event-stream      [query: window, region]
```

`window` is one of `alltime` (default), `today`, `week`, `month`. `region` is a region code or omitted for the global board. So `GET /v1/leaderboard?window=week&region=vn` returns the top 10 for Vietnam this week, while `GET /v1/leaderboard` returns the global all-time board.

Status codes are conventional. 400 for validation, 401 for bad JWT, 403 for a token belonging to someone else, 404 for an unknown token. A consumed or expired token gets 409, which is deliberate: a client that retries after a timeout will resubmit the same token and a 409 unambiguously tells it the work was already done. 5xx is reserved for actual server failure where the client should retry unchanged.

## Data model

```sql
users (
  id          UUID PRIMARY KEY,
  username    TEXT NOT NULL,
  score       BIGINT NOT NULL DEFAULT 0,
  region      TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

actions (
  id               UUID PRIMARY KEY,
  user_id          UUID NOT NULL REFERENCES users(id),
  expected_points  INT  NOT NULL,
  status           TEXT NOT NULL,
  expires_at       TIMESTAMPTZ NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  consumed_at      TIMESTAMPTZ
);
CREATE INDEX ON actions (user_id, status);
CREATE INDEX ON actions (expires_at) WHERE status = 'PENDING';
```

The second index supports a periodic sweep that marks expired pending tokens. Keeps the main index small and gives the anti-cheat layer a signal when someone generates a lot of tokens that never get consumed.

Redis holds one sorted set per board, dated for time windows. Channels for Pub/Sub follow the same naming. Per-user rate-limit keys with TTL round it out.

## Failure modes

If Postgres is unreachable, score writes return 5xx. Leaderboard reads keep working from Redis. Clients retry.

If Redis is unreachable, score writes succeed because Postgres is authoritative. Leaderboard reads degrade to a slower Postgres query. Not a great experience but correct.

If a Pub/Sub message is lost, one SSE update is missed. The next change carries the full state so clients self-correct. We don't try to make Pub/Sub reliable.

If an API node crashes mid-transaction, the Postgres transaction rolls back. The token stays pending until expiry. The user can retry.

If the ZSET drifts out of sync with the database, the reconciliation job catches it. This is also the recovery path for Redis restarts.

SSE connections at scale are the most likely failure: file descriptors and socket buffers run out per process. We cap connections per node and scale horizontally. If the SSE load profile diverges from the API load profile we'd consider a separate tier.

## Alternatives considered

**Proof-of-work for security.** An earlier draft had the client solve a hashcash challenge before submitting a score. Rejected for two reasons. First, the request body still contained a points value, so the PoW only proved the client did some work, not that the work corresponded to a real action. A bot can solve a PoW and still send any score it wants. Second, it makes every legitimate user wait a few seconds per action. Bad product tradeoff for a problem it doesn't solve.

**WebSocket instead of SSE.** Bidirectional, but we don't need that. SSE has automatic reconnection and runs over plain HTTP. We'd revisit only if the product picked up bidirectional features.

**Write-behind cache.** Faster on the hot path because the user doesn't wait for Postgres. Loses durability: a Redis crash before flush drops every score earned in the interval. For score data, which is what the user cares about, write-through wins by default. At projected load the Postgres write is not the bottleneck anyway.

**Time-windowed boards via Postgres columns.** An earlier sketch put `score_today`, `score_week`, `score_month` columns on the users table and a cron job to reset them at boundaries. Rejected because the reset is error-prone, timezones make "midnight" ambiguous, and the schema would have to grow every time the product wants a new window. The Redis-key-per-window approach has none of these problems.

**One ZSET with composite member IDs.** Like `{userId}:vn:today` as the member name in a single big sorted set. Saves on key count but breaks ZREVRANGE for any one board because you'd be scanning across boards. Not workable in practice.

## Capacity and scaling

Numbers first, then where each component breaks and what we do about it.

The expensive path is `POST /score/complete`. One Postgres transaction with two UPDATEs, then a Redis pipeline of eight ZINCRBYs, one per board the user belongs to, plus the matching PUBLISH calls. At the 3M user target, if 1% are active on a given day and a heavy user fires 10 scoreable actions, that works out to around 3 to 4 score events per second on average, which translates to roughly 30 ZINCRBYs per second on Redis. Peak traffic might push that an order of magnitude higher. A single Postgres primary on modest hardware handles a few hundred single-row UPDATEs per second comfortably, and Redis does tens of thousands of ops per second on the same hardware. Neither is anywhere near saturated.

Leaderboard reads only hit Redis. ZREVRANGE on a 3M-member sorted set is sub-millisecond. The number of boards we serve doesn't change per-read cost because each read targets one specific ZSET. We don't stress this path.

Memory grows with the number of boards. The global all-time ZSET sits around 150MB at 3M members. The regional and dated variants are sparser because each holds only active users from that region or that day, so the total memory across all boards comes out to maybe 4-6x the single-board number depending on how active the user base is across regions. Still comfortable for a single Redis instance well past 10M users.

The real bottleneck is concurrent SSE connections. Every viewer holds a long-lived HTTP connection that costs a file descriptor and some socket buffer memory. On a typical Node.js process with default OS limits, around 50K concurrent connections is comfortable. Past that we hit FD caps. If 10% of our 3M users are watching the board at peak, that's 300K connections, more than one node can hold. The fix is horizontal: more API nodes behind the load balancer, each handling its share. Adding nodes doesn't increase the broadcast cost on existing ones, because Pub/Sub does one publish per score change, not one per subscriber. Six to ten API nodes handles 300K with reasonable per-node tuning.

What scales horizontally without rework: API nodes, SSE viewers spread across them, Redis read load. What scales vertically until we redesign: the single Postgres primary, and the single Redis instance.

Growth scenarios:

If we grow 10x and writes start to matter, the order of moves is PgBouncer for connection pooling, then read replicas for any read paths we add later, then partition `users` and `actions` by user_id hash, then shard. Each step buys roughly an order of magnitude. We don't need any of this at v1.

If concurrent SSE connections climb past what the API tier handles cleanly, we either keep adding API nodes or split SSE into a dedicated deployment so the autoscaler can size the two differently. The SSE tier has very different load characteristics from the score-write tier, and at high enough scale separating them simplifies operations. Not worth doing pre-emptively.

If we ever need millions of concurrent subscribers or cross-region delivery, Redis Pub/Sub stops being the right tool and we look at Kafka or NATS. Out of scope, but worth flagging because it's a redesign rather than a scale-out.

Redis memory was discussed above. The point at which we'd start thinking about Redis Cluster moves down a bit because we hold more boards now, but it's still well past 10M users on a single instance. Replication for HA is a v1.5 concern.

One scaling failure that isn't in the §11 list: deploy storms. A rolling restart can cause hundreds of thousands of SSE clients to reconnect within a few seconds. The mitigations are client-side jitter on reconnect and a connection rate cap at the LB. Worth tuning before launch.

## Observability

Counters for actions started, consumed, and rejected. A spike in rejections often precedes an attempt to abuse the system. p95 on `/score/complete`. Pub/Sub message rate compared against SSE delivery rate, so a fan-out problem is visible before users notice. Active SSE connections per node. Postgres pool saturation. Structured logs keyed by action ID and user ID feed into the audit work.

## Open questions

Outbox pattern for Redis sync: not needed yet, will be if reconciliation lag shows up in user reports.

How the anti-cheat layer consumes the actions ledger (CDC stream, scheduled scan, both) is not settled. Out of scope for this doc.

Region taxonomy. We accept any string for `users.region`, but the product team hasn't decided whether to use ISO country codes, broader buckets like APAC/EMEA, or something else. The system doesn't care, but reporting and UX do.

Per-region day boundary. UTC is fine for v1. If a regional product team later wants their day to align with local midnight, we add a parallel set of dated keys rather than reshape the existing ones.

Serverless variant: SSE doesn't fit Lambda's request-bounded model. If we ever need serverless, the live tier moves to API Gateway WebSocket and writes can stay on Lambda. Worth flagging but not a current concern.

## Appendix: score completion flow

![Sequence](diagrams/score-flow.png)

Diagram sources are in `diagrams/`. The mermaid files can be imported into excalidraw.com via the Mermaid-to-Excalidraw feature if anyone wants to redraw them for the team review.
