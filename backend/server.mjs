import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './database.mjs';
import { sendJson } from './http.mjs';

export function createApiServer() {
  return createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (request.method === 'GET' && pathname === '/api/health') {
      return sendJson(response, 200, { status: 'ok' });
    }
    return sendJson(response, 404, { code: 'not_found', message: 'Маршрут не найден' });
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const database = process.env.BREWER_DB_PATH || fileURLToPath(new URL('./data/brewer.sqlite', import.meta.url));
  const host = process.env.BREWER_HOST || '127.0.0.1';
  const port = Number(process.env.BREWER_PORT || 8787);
  const db = openDatabase(database);
  const server = createApiServer();
  server.once('close', () => db.close());
  server.listen(port, host, () => {
    console.log(`Precision Brewer API: http://${host}:${server.address().port}/api`);
  });
}
