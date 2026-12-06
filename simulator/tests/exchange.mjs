import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const address = process.argv[2] ?? 'ws://127.0.0.1:8765/';
const recipe = {
  id: 'v60-test',
  coffeeGrams: 15,
  waterGrams: 250,
  pours: [
    { targetGrams: 40, pauseSec: 3 },
    { targetGrams: 150, pauseSec: 1 },
    { targetGrams: 250, pauseSec: 0 },
  ],
};

function connect() {
  const socket = new WebSocket(address);
  const messages = [];
  let failed = false;
  socket.addEventListener('message', ({ data }) => messages.push(JSON.parse(data)));
  socket.addEventListener('error', () => { failed = true; });

  async function waitFor(predicate, timeoutMs = 8000) {
    const until = performance.now() + timeoutMs;
    for (;;) {
      assert(!failed && socket.readyState < WebSocket.CLOSING, 'WebSocket disconnected');
      const index = messages.findIndex(predicate);
      if (index !== -1) return messages.splice(0, index + 1).at(-1);
      assert(performance.now() < until, 'Timed out waiting for a matching message');
      await sleep(20);
    }
  }

  return { socket, waitFor };
}

let requestCounter = 0;
async function command(client, type, fields = {}) {
  const requestId = String(++requestCounter);
  client.socket.send(JSON.stringify({ version: 1, type, requestId, ...fields }));
  return client.waitFor((message) => message.type === 'ack' && message.requestId === requestId);
}

const stateIs = (phase) => (message) => message.type === 'state' && message.phase === phase;
let client = connect();

try {
  assert.equal((await client.waitFor((msg) => msg.type === 'state')).version, 1);

  const invalid = await command(client, 'loadRecipe', {
    recipe: { ...recipe, waterGrams: 251 },
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'invalid_recipe');
  assert.match(invalid.error.message, /Final pour target/);
  assert.equal((await command(client, 'start')).ok, false);

  assert.equal((await command(client, 'loadRecipe', { recipe })).ok, true);
  const ready = await client.waitFor(stateIs('ready'));
  assert.equal(ready.recipeId, recipe.id);
  assert.equal(ready.targetG, 40);
  assert.equal((await command(client, 'tare')).ok, true);
  assert.equal((await command(client, 'start')).ok, true);
  const pause = await client.waitFor(stateIs('pause'));
  assert.equal(pause.weightG, 40);
  assert.equal(pause.stepIndex, 0);
  assert(pause.elapsedMs > 0 && pause.remainingMs > 0);

  client.socket.close();
  await sleep(650);
  client = connect();
  const recovered = await client.waitFor(stateIs('pause'));
  assert.equal(recovered.sessionId, ready.sessionId);
  assert(recovered.seq > pause.seq);
  assert(recovered.elapsedMs > pause.elapsedMs);
  assert(recovered.remainingMs < pause.remainingMs);

  const second = await client.waitFor((msg) => stateIs('pause')(msg) && msg.stepIndex === 1);
  assert.equal(second.weightG, 150);
  const drain = await client.waitFor(stateIs('drain'));
  assert.equal(drain.weightG, 250);
  assert.equal(drain.stepIndex, 2);
  assert.equal((await command(client, 'finish')).ok, true);
  const done = await client.waitFor(stateIs('done'));
  const finalSample = await client.waitFor(stateIs('done'));
  assert.equal(finalSample.elapsedMs, done.elapsedMs);

  assert.equal((await command(client, 'loadRecipe', { recipe })).ok, true);
  const repeated = await client.waitFor(stateIs('ready'));
  assert.notEqual(repeated.sessionId, done.sessionId);
  assert.equal(repeated.weightG, 0);
  assert.equal(repeated.elapsedMs, 0);
  console.log('V60 exchange passed: invalid recipe, start, 40/150/250 g, reconnect, finish and reload');
} finally {
  client.socket.close();
}
