# Design

## Context

Rooms live only in the server's memory. Render Free restarts at any time and has no persistent disk, the project must cost nothing, and `ws` is the only runtime dependency. Room codes can be reused: joining a code whose room is gone opens it again.

## Goals / Non-Goals

**Goals:**
- A returning group sees its names and stats without signing up.
- The game never waits for the database, and never fails because of it.

**Non-Goals:**
- Proof of identity. Anyone who knows the code can see the group's names and pick one, as nicknames already work.

## Decisions

### D1. The room keeps a log of closed questions
`closeQuestion` adds the answers, times and standings to `room.log`. Everything else is worked out from it by pure functions in `server/stats.ts`.

### D2. Round facts are part of the reveal
`reveal.round` has the fastest correct player, streaks and moves. Moves compare only players present both times, so a late joiner moves nobody.

### D3. The server decides awards, the page words them
- `state.awards` carries a kind, player ids and a value. The page holds the titles and wording, and skips kinds it doesn't know.
- Ties share an award. Some awards need a minimum, such as three in a row, so that they mean something.
- Everyone who took part gets at least one: `goodSport` goes to whoever has no other.

### D4. Only results are stored, stats are computed
- One row per player per game. A new stat needs no migration if the row already holds its data.
- "Best game" is points per question, because games have different lengths.
- The latest 5,000 results of a group count, about 1,000 games of five players.
- Games with fewer than two participants aren't stored.

### D5. The room code is the group
- It needs no new concept, and links already carry it. `lookup` works before joining.
- A connection may cause at most 30 reads, so a page can't be used to try many codes cheaply.
- *Alternative: accounts.* Out of proportion for a game among friends.

### D6. Turso over HTTPS, behind a small interface
- `StatsStore` has `load` and `save`, with three versions: Turso, a JSON file for local play, and memory.
- Turso's HTTP API needs only `fetch`. Its free plan needs no card (checked 2026-12-23).
- A game is saved with one `INSERT OR IGNORE`, so it is stored completely or not at all, and a retry adds nothing twice.
- *Alternative: Render's disk.* Not available on the free plan.

### D7. Database problems never stop a game
- Saving is tried three times, then again with the room's next game. Requests stop after 5 seconds.
- While results aren't safe, `stats.saved` is false and the page says the stats may be lost.

## Risks / Trade-offs

- **[Guessing codes shows nicknames]** → Only nicknames and game counts are shown before joining, and reads are limited per connection. A group that minds can use nicknames that don't identify anyone.
- **[A random code starts a new group]** → The form says to use the same code every time, and offers the last room.
- **[Two people with the same nickname]** → Their stats are added together, as the group sees one name.
