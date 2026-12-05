import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { openDatabase } from './database.mjs';
import { createApiServer } from './server.mjs';

test('accounts, recipe ownership and personal favorites survive a server restart', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'precision-brewer-test-'));
  const database = join(directory, 'brewer.sqlite');
  let server;
  let db;
  let base;
  const start = async () => {
    db = openDatabase(database);
    server = createApiServer(db);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
  };
  const stop = async () => {
    if (server?.listening) {
      const closed = once(server, 'close');
      server.close();
      await closed;
    }
    db?.close();
    db = undefined;
  };
  t.after(async () => {
    await stop();
    await rm(directory, { recursive: true, force: true });
  });
  await start();

  const request = async (path, status, { method = 'GET', body, ...headers } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = response.status === 204 ? undefined : await response.json();
    assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(data)}`);
    return { data, headers: response.headers };
  };

  const demo = '/recipes/demo-v60';
  const recipe = {
    title: 'V60 для проверки',
    methodId: 'm-v60',
    coffeeGrams: 15,
    waterGrams: 250,
    pours: [
      { targetGrams: 40, pauseSec: 45 },
      { targetGrams: 150, pauseSec: 30 },
      { targetGrams: 250, pauseSec: 0 },
    ],
  };
  const alice = { name: 'Алиса', email: 'alice@example.test', password: 'a-test-password' };
  const bob = { name: 'Борис', email: 'bob@example.test', password: 'another-test-password', sessionMode: 'token' };

  await request('/recipes', 401);
  const registration = await request('/auth/register', 201, { method: 'POST', body: alice });
  const cookie = registration.headers.get('set-cookie').split(';')[0];
  assert.match(registration.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.equal(registration.data.accessToken, undefined);
  await request('/auth/register', 409, { method: 'POST', body: { ...alice, email: 'ALICE@example.test' } });

  const second = await request('/auth/register', 201, { method: 'POST', body: bob });
  const authorization = `Bearer ${second.data.accessToken}`;
  assert.equal(second.headers.get('set-cookie'), null);
  assert.notEqual(registration.data.user.id, second.data.user.id);
  await request('/auth/login', 401, { method: 'POST', body: { ...alice, password: 'wrong-password' } });

  const duplicateTarget = [recipe.pours[0], recipe.pours[0], recipe.pours[2]];
  await request('/recipes', 400, { method: 'POST', body: { ...recipe, pours: duplicateTarget }, cookie });
  const saved = await request('/recipes', 201, { method: 'POST', body: recipe, cookie });
  const path = `/recipes/${saved.data.id}`;
  assert.deepEqual(saved.data.pours.map((pour) => pour.waterGrams), [40, 110, 100]);
  assert.equal(saved.data.canEdit, true);
  await request(path, 404, { authorization });
  await request(path, 404, { method: 'PATCH', body: { title: 'Чужое имя' }, authorization });
  await request(demo, 403, { method: 'PATCH', body: { title: 'Чужое имя' }, cookie });
  await request(path, 200, { method: 'PATCH', body: { title: 'Новый рецепт V60' }, cookie });
  const filtered = await request('/recipes?methodId=m-v60&q=новый', 200, { cookie });
  assert.deepEqual(filtered.data.items.map((item) => item.id), [saved.data.id]);

  const favorite = { method: 'PUT', body: { isFavorite: true }, cookie };
  await request(`${demo}/favorite`, 200, favorite);
  await request(`${demo}/favorite`, 200, favorite);
  const ownFavorites = await request('/recipes?favorite=true', 200, { cookie });
  assert.deepEqual(ownFavorites.data.items.map((item) => item.id), ['demo-v60']);
  const otherFavorites = await request('/recipes?favorite=true', 200, { authorization });
  assert.deepEqual(otherFavorites.data.items, []);

  await stop();
  await start();
  const mobile = await request('/auth/login', 200, { method: 'POST', body: { ...alice, sessionMode: 'token' } });
  assert.equal(mobile.data.user.id, registration.data.user.id);
  const mobileHeader = { authorization: `Bearer ${mobile.data.accessToken}` };
  const persisted = await request(path, 200, mobileHeader);
  assert.equal(persisted.data.title, 'Новый рецепт V60');
  assert.equal((await request(demo, 200, mobileHeader)).data.isFavorite, true);
  assert.equal((await request(demo, 200, { authorization })).data.isFavorite, false);

  await request(`${demo}/favorite`, 200, { method: 'PUT', body: { isFavorite: false }, ...mobileHeader });
  assert.deepEqual((await request('/recipes?favorite=true', 200, { cookie })).data.items, []);
  await request(path, 204, { method: 'DELETE', ...mobileHeader });
  await request(path, 404, { cookie });
  await request('/auth/logout', 204, { method: 'POST', ...mobileHeader });
  await request('/me', 401, mobileHeader);
  assert.equal((await request('/me', 200, { cookie })).data.user.id, registration.data.user.id);
});
