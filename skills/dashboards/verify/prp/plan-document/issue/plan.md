# Issue 7 — Gauge reset: implementation plan

## 1. Summary

The gauge keeps its last reading after a reset, so a reader sees a stale value.

## 2. Design

**Reset clears the reading.** `Gauge.reset()` sets the reading to **zero** and drops the cached sample; see [the research](research/README.md#reset).

**The sample cache goes.** Nothing reads it after the reset, so it is removed.

The reading is held in one field; the reset writes it once.

### 2.1 Order of the reset

1. Stop the sampler.
2. Clear the reading to `0`.
3. Start the sampler again.

| Step | What it touches |
|------|-----------------|
| A-1 | `Gauge.kt` |
| A-2 | `GaugeTest.kt` |

## 3. Steps

```kotlin
fun reset() {
    reading = 0
}
```

The first step replaces the reset.

The second step adds its test.

Each step builds on its own.

No step changes the public surface.

## 4. Tests

- deterministic — `GaugeTest`: a reset reads zero
- gating — `GaugeGatingTest`: the sampler restarts

The work stays inside this repository; acme/VaultKeeper is not touched, and neither is VaultKeeper#4.
