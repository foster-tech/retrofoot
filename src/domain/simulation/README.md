# Simulation domain

This directory contains the deterministic match engine and lineup selection.

Code here must remain pure TypeScript. It cannot import React, Next.js, UI modules, feature orchestration, persistence, network clients, environment variables or the system clock directly.

`selectLineup` selects available players by position and adapts instructions to
the opponent. `simulateMatch` takes two lineups, a seed and a substitution limit.
It returns a chronological timeline, match statistics and minutes played per
player. The career service persists the result once for both playback modes.
