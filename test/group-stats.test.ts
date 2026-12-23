// Stats over the network: name lookup, saving, and a store that fails (group-stats spec).
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore } from '../server/store.js';
import type { StatsStore } from '../server/store.js';
import { connect, enter, startServer } from './ws-client.js';
import type { TestServer } from './ws-client.js';

const FAST = { QUESTIONS_PER_GAME: 1, QUESTION_MS: 2000, REVEAL_MS: 50, SAVE_RETRY_MS: 10 };
const durable = (store: StatsStore): StatsStore => ({ ...store, durable: true });

async function start(t: TestContext, store?: StatsStore, overrides = {}): Promise<TestServer> {
  const server = await startServer({ ...FAST, ...overrides }, store);
  t.after(() => server.close());
  return server;
}

/** Ann and Bob play one game in room CORE; returns their clients on the final screen. */
async function play(url: string) {
  const ann = await enter(url, { type: 'join', code: 'CORE', nickname: 'Ann' });
  const bob = await enter(url, { type: 'join', code: 'CORE', nickname: 'Bob' });
  ann.client.send({ type: 'start' });
  await ann.client.nextState((s) => s.phase === 'question');
  await bob.client.nextState((s) => s.phase === 'question');
  ann.client.send({ type: 'answer', questionIndex: 0, option: 0 });
  bob.client.send({ type: 'answer', questionIndex: 0, option: 1 });
  const final = await ann.client.nextState((s) => s.phase === 'final');
  return { ann: ann.client, bob: bob.client, final };
}

async function lookup(url: string, code: string) {
  const client = connect(url);
  await client.opened;
  client.send({ type: 'lookup', code });
  const { players } = await client.next('group');
  client.close();
  return players;
}

test('names and stats survive a server restart', async (t) => {
  const store = durable(memoryStore());
  const first = await startServer(FAST, store);
  const { final } = await play(first.url);
  assert.equal(final.stats?.games, 1);
  assert.equal(final.stats?.saved, true);
  assert.deepEqual((await lookup(first.url, 'core')).map((p) => p.inRoom), [true, true], 'both are playing');
  await first.close(); // waits for the save

  const second = await start(t, store);
  assert.deepEqual((await lookup(second.url, 'CORE')).map((p) => [p.nickname, p.games, p.inRoom]),
    [['Ann', 1, false], ['Bob', 1, false]]);
  assert.deepEqual(await lookup(second.url, 'ABCD'), [], 'an unknown group');
  const { client } = await enter(second.url, { type: 'join', code: 'CORE', nickname: 'Ann' });
  client.send({ type: 'playAgain' }); // refused; any reply shows the server is alive
  await client.next('error');
  const again = await play2(second.url, client);
  assert.equal(again.stats?.games, 2, 'the new game is added to the old one');
});

async function play2(url: string, ann: Awaited<ReturnType<typeof enter>>['client']) {
  const bob = await enter(url, { type: 'join', code: 'CORE', nickname: 'bob' });
  assert.equal(bob.state.stats?.games, 1, 'the lobby shows earlier games');
  ann.send({ type: 'start' });
  await bob.client.nextState((s) => s.phase === 'question');
  await ann.nextState((s) => s.phase === 'question');
  ann.send({ type: 'answer', questionIndex: 0, option: 0 });
  bob.client.send({ type: 'answer', questionIndex: 0, option: 0 });
  return ann.nextState((s) => s.phase === 'final');
}

test('a lookup with an invalid code is refused, and lookups per connection are limited', async (t) => {
  let loads = 0;
  const memory = memoryStore();
  const { url } = await start(t, { ...memory, load: async (code) => (loads++, memory.load(code)) }, { MAX_LOOKUPS: 2 });
  const client = connect(url);
  await client.opened;
  client.send({ type: 'lookup', code: 'AB1D' });
  assert.equal((await client.next('error')).code, 'bad_message');
  for (let i = 0; i < 4; i++) {
    client.send({ type: 'lookup', code: 'CORE' });
    await client.next('group');
  }
  assert.equal(loads, 2);
});

test('a store that is down: the game works, and players are told the stats may be lost', async (t) => {
  let saves = 0;
  const down: StatsStore = {
    durable: true,
    load: () => Promise.reject(new Error('down')),
    save: () => (saves++, Promise.reject(new Error('down'))),
  };
  const { url } = await start(t, down);
  assert.deepEqual(await lookup(url, 'CORE'), []);
  const { final } = await play(url);
  assert.equal(final.stats?.games, 1);
  assert.equal(final.stats?.saved, false);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(saves, 3, 'tried three times, then stopped');
});

test('a save that fails once is tried again', async (t) => {
  const memory = memoryStore();
  let failures = 1;
  const flaky: StatsStore = {
    durable: true,
    load: memory.load,
    save: (code, results) => (failures-- > 0 ? Promise.reject(new Error('blip')) : memory.save(code, results)),
  };
  const { url } = await start(t, flaky);
  await play(url);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal((await memory.load('CORE')).length, 2);
});
