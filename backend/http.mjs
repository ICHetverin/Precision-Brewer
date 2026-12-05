export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function invalidInput(message) {
  return new HttpError(400, 'invalid_input', message);
}

export function notFound(message) {
  return new HttpError(404, 'not_found', message);
}

export function sendJson(response, status, body, headers = {}) {
  response.writeHead(status, {
    ...(body === undefined ? {} : { 'Content-Type': 'application/json; charset=utf-8' }),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

export async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    request.resume();
    throw new HttpError(415, 'unsupported_media_type', 'Нужен Content-Type application/json');
  }

  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 64 * 1024) {
      request.resume();
      throw new HttpError(413, 'payload_too_large', 'Запрос слишком большой');
    }
    chunks.push(chunk);
  }

  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid_json', 'Некорректный JSON');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidInput('Тело запроса должно быть объектом');
  }
  return body;
}

export function paginate(items, query) {
  const readInteger = (key, fallback, max) => {
    const value = Number(query.get(key));
    if (!Number.isSafeInteger(value) || value < 1) return fallback;
    return Math.min(value, max);
  };
  const page = readInteger('page', 1, 1_000_000);
  const limit = readInteger('limit', 10, 100);
  return { items: items.slice((page - 1) * limit, page * limit), total: items.length, page, limit };
}
