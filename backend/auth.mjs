import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { inTransaction } from './database.mjs';
import { HttpError, invalidInput } from './http.mjs';

const deriveKey = promisify(scrypt);
const cookieName = 'brewer_session';
const sessionSeconds = 7 * 24 * 60 * 60;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const tokenHash = (token) => createHash('sha256').update(token).digest('hex');
const publicUser = ({ id, name, email }) => ({ id, name, email });

function requestToken(request) {
  const authorization = request.headers.authorization;
  if (authorization !== undefined) {
    return /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(authorization)?.[1];
  }
  const cookie = request.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`));
  const value = cookie?.slice(cookieName.length + 1);
  return value && tokenPattern.test(value) ? value : undefined;
}

function sessionCookie(token, maxAge, secure) {
  return `${cookieName}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function credentials(body) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw invalidInput('Введите действительный email');
  }
  if (typeof body.password !== 'string' || body.password.length < 10 || body.password.length > 128) {
    throw invalidInput('Пароль должен содержать от 10 до 128 символов');
  }
  const sessionMode = body.sessionMode ?? 'cookie';
  if (sessionMode !== 'cookie' && sessionMode !== 'token') {
    throw invalidInput('sessionMode должен быть cookie или token');
  }
  return { email, password: body.password, sessionMode };
}

function createSession(db, user, mode, secure) {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  const expiresAt = now + sessionSeconds * 1000;
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(tokenHash(token), user.id, expiresAt);
  const data = { user: publicUser(user), expiresAt: new Date(expiresAt).toISOString() };
  if (mode === 'token') return { data: { ...data, accessToken: token } };
  return { data, headers: { 'Set-Cookie': sessionCookie(token, sessionSeconds, secure) } };
}

export async function register(db, body, secure) {
  const { email, password, sessionMode } = credentials(body);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 2 || name.length > 80) throw invalidInput('Имя должно содержать от 2 до 80 символов');

  const user = { id: randomUUID(), name, email };
  const salt = randomBytes(16).toString('hex');
  const hash = (await deriveKey(password, salt, 64)).toString('hex');
  return inTransaction(db, () => {
    const created = db.prepare(`
      INSERT INTO users (id, name, email, password_salt, password_hash) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(email) DO NOTHING
    `).run(user.id, name, email, salt, hash);
    if (!created.changes) throw new HttpError(409, 'email_exists', 'Этот email уже зарегистрирован');
    return createSession(db, user, sessionMode, secure);
  });
}

export async function login(db, body, secure) {
  const { email, password, sessionMode } = credentials(body);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const expected = user ? Buffer.from(user.password_hash, 'hex') : Buffer.alloc(64);
  const actual = await deriveKey(password, user?.password_salt ?? '00000000000000000000000000000000', 64);
  if (!timingSafeEqual(expected, actual) || !user) {
    throw new HttpError(401, 'invalid_credentials', 'Неверный email или пароль');
  }
  return createSession(db, user, sessionMode, secure);
}

export function requireUser(db, request) {
  const token = requestToken(request);
  const user = token && db.prepare(`
    SELECT users.id, users.name, users.email
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(tokenHash(token), Date.now());
  if (!user) throw new HttpError(401, 'auth_required', 'Войдите в аккаунт');
  return user;
}

export function logout(db, request, secure) {
  const token = requestToken(request);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
  return { 'Set-Cookie': sessionCookie('', 0, secure) };
}
