import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { login, logout, register, requireUser } from './auth.mjs';
import { openDatabase } from './database.mjs';
import { HttpError, notFound, readJson, sendJson } from './http.mjs';

export function createApiServer(db, { secureCookies = false } = {}) {
  return createServer(async (request, response) => {
    try {
      const { method } = request;
      const { pathname, searchParams } = new URL(request.url, 'http://localhost');
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(response, 200, { status: 'ok' });
      }

      if (request.headers['sec-fetch-site'] === 'cross-site' && method !== 'GET' && method !== 'HEAD') {
        throw new HttpError(403, 'forbidden', 'Запрос с другого сайта недоступен');
      }
      if (method === 'POST' && pathname === '/api/auth/register') {
        const { data, headers } = await register(db, await readJson(request), secureCookies);
        return sendJson(response, 201, data, headers);
      }
      if (method === 'POST' && pathname === '/api/auth/login') {
        const { data, headers } = await login(db, await readJson(request), secureCookies);
        return sendJson(response, 200, data, headers);
      }
      if (method === 'POST' && pathname === '/api/auth/logout') {
        return sendJson(response, 204, undefined, logout(db, request, secureCookies));
      }

      if (pathname === '/api/me' && method === 'GET') {
        return sendJson(response, 200, { user: requireUser(db, request) });
      }
      throw notFound('Маршрут не найден');
    } catch (error) {
      if (response.destroyed) return;
      if (error instanceof HttpError) {
        return sendJson(response, error.status, { code: error.code, message: error.message });
      }
      console.error(error);
      return sendJson(response, 500, { code: 'internal_error', message: 'Внутренняя ошибка сервера' });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const database = process.env.BREWER_DB_PATH || fileURLToPath(new URL('./data/brewer.sqlite', import.meta.url));
  const host = process.env.BREWER_HOST || '127.0.0.1';
  const port = Number(process.env.BREWER_PORT || 8787);
  const db = openDatabase(database);
  const server = createApiServer(db, { secureCookies: process.env.BREWER_SECURE_COOKIE === '1' });
  server.once('close', () => db.close());
  server.listen(port, host, () => {
    console.log(`Precision Brewer API: http://${host}:${server.address().port}/api`);
  });
}
