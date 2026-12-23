# Tasks

## 1. Server

- [x] 1.1 Record closed questions, and compute round facts, awards, results and all-time stats in `server/stats.ts` (D1–D4).
- [x] 1.2 Add the memory, file and Turso stores in `server/store.ts`, chosen by the environment (D6).
- [x] 1.3 Add `lookup`, and load and save results in `server/net.ts` (D5, D7).
- [x] 1.4 Tests: `test/stats.test.ts`, `test/store.test.ts` (also run against a real libSQL server in Docker) and `test/group-stats.test.ts`.

## 2. Client and docs

- [x] 2.1 Name picker, last room, round facts, awards and stats.
- [x] 2.2 Avatars, podium, time bar and result colours.
- [x] 2.3 Browser test: awards and stats after a game, and picking a name on a new device after a server restart.
- [x] 2.4 README.

## 3. Ship

- [ ] 3.1 The owner agrees to storing stats, creates the Turso database and sets both variables in Render.
- [ ] 3.2 Merge when nobody is playing. Then play a game on the live page, restart the server, and check that names and stats are still there.
