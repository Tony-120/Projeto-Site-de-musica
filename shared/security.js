const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

function requiredEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim()) throw new Error('Missing required environment variable: ' + name);
  return value.trim();
}
function assertConfigured() {
  requiredEnv('AUTH_SECRET');
  requiredEnv('EVENT_SECRET');
  requiredEnv('INTERNAL_TOKEN');
}
function base64url(value) {
  return Buffer.from(value).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function fromBase64url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized + '='.repeat((4 - normalized.length % 4) % 4), 'base64');
}
function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new Error('A senha deve conter entre 12 e 128 caracteres.');
  }
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return 'scrypt$16384$' + salt.toString('hex') + '$' + derived.toString('hex');
}
async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || password.length > 128 || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'scrypt' || parts[1] !== '16384') return false;
  try {
    const salt = Buffer.from(parts[2], 'hex');
    const expected = Buffer.from(parts[3], 'hex');
    if (salt.length !== 16 || expected.length !== 64) return false;
    const actual = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    return crypto.timingSafeEqual(actual, expected);
  } catch (_) { return false; }
}
function signToken(payload) {
  const now = Math.floor(Date.now() / 1000);
  const body = base64url(JSON.stringify(Object.assign({}, payload, { iss: 'songg', iat: now, exp: now + 8 * 60 * 60 })));
  const signature = base64url(crypto.createHmac('sha256', requiredEnv('AUTH_SECRET')).update(body).digest());
  return body + '.' + signature;
}
function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const expected = base64url(crypto.createHmac('sha256', requiredEnv('AUTH_SECRET')).update(parts[0]).digest());
  if (!safeEqual(parts[1], expected)) return null;
  try {
    const payload = JSON.parse(fromBase64url(parts[0]).toString('utf8'));
    if (payload.iss !== 'songg' || !Number.isInteger(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (_) { return null; }
}
function readCookie(req, name) {
  const cookieHeader = req.headers.cookie || '';
  const item = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith(name + '='));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}
function setSessionCookie(res, claims) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', 'songg_session=' + encodeURIComponent(signToken(claims))
    + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=28800' + secure);
}
function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', 'songg_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' + secure);
}
function authenticate(req, res, next) {
  const claims = verifyToken(readCookie(req, 'songg_session'));
  if (!claims) return res.status(401).json({ error: 'Autenticação necessária.' });
  req.user = claims;
  return next();
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: 'Acesso não autorizado.' });
    return next();
  };
}
function requireOrigin(req, res, next) {
  const expected = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';
  if (req.get('Origin') !== expected) return res.status(403).json({ error: 'Origem não autorizada.' });
  return next();
}
function rateLimit(options) {
  const limit = options && options.limit || 20;
  const windowMs = options && options.windowMs || 15 * 60 * 1000;
  const buckets = new Map();
  return (req, res, next) => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || now - bucket.start > windowMs) bucket = { start: now, count: 0 };
    bucket.count += 1;
    buckets.set(key, bucket);
    if (buckets.size > 10000) {
      for (const [ip, item] of buckets) if (now - item.start > windowMs) buckets.delete(ip);
    }
    if (bucket.count > limit) return res.status(429).json({ error: 'Muitas tentativas. Aguarde e tente novamente.' });
    return next();
  };
}
function securityHeaders(req, res, next) {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  return next();
}
function corsOptions() {
  const origin = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';
  return { origin, credentials: true, methods: ['GET', 'POST', 'OPTIONS'], allowedHeaders: ['Content-Type', 'X-Event-Timestamp', 'X-Event-Signature', 'X-Internal-Token'] };
}
function signEvent(event) {
  const timestamp = String(Date.now());
  const signature = crypto.createHmac('sha256', requiredEnv('EVENT_SECRET'))
    .update(timestamp + '.' + JSON.stringify(event)).digest('hex');
  return { timestamp, signature };
}
function verifyEvent(req, res, next) {
  const timestamp = req.get('X-Event-Timestamp');
  const signature = req.get('X-Event-Signature');
  const numericTimestamp = Number(timestamp);
  if (!timestamp || !signature || !Number.isFinite(numericTimestamp) || Math.abs(Date.now() - numericTimestamp) > 5 * 60 * 1000) {
    return res.status(401).json({ error: 'Evento não autenticado.' });
  }
  const expected = crypto.createHmac('sha256', requiredEnv('EVENT_SECRET'))
    .update(timestamp + '.' + JSON.stringify(req.body)).digest('hex');
  if (!safeEqual(signature, expected)) return res.status(401).json({ error: 'Assinatura de evento inválida.' });
  return next();
}
function requireInternal(req, res, next) {
  if (!safeEqual(req.get('X-Internal-Token'), requiredEnv('INTERNAL_TOKEN'))) {
    return res.status(403).json({ error: 'Acesso interno restrito.' });
  }
  return next();
}
function validEmail(email) {
  return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
function cleanString(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength;
}
module.exports = {
  assertConfigured, hashPassword, verifyPassword, setSessionCookie, clearSessionCookie,
  authenticate, requireRole, requireOrigin, rateLimit, securityHeaders, corsOptions,
  signEvent, verifyEvent, requireInternal, validEmail, cleanString
};
