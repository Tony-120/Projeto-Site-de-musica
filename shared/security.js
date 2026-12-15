'use strict';
const { createHmac, timingSafeEqual, randomBytes, scrypt, createHash, randomUUID } = require('node:crypto');
const { promisify } = require('node:util');
const derive = promisify(scrypt);
const SCRYPT = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function requiredSecret(name) {
  const value = process.env[name];
  if (!value || Buffer.byteLength(value) < 32) throw new Error(name + ' must contain at least 32 random bytes');
  return value;
}
function text(value, min, max) {
  if (typeof value !== 'string' || value.length > max || value.trim().length < min ||
      /[\u0000-\u001f\u007f]/u.test(value)) throw new HttpError(400, 'Dados inválidos.');
  return value.trim();
}
function shape(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).sort().join(',') !== [...keys].sort().join(',')) {
    throw new HttpError(400, 'Campos inválidos.');
  }
}
function email(value) {
  value = text(value, 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value)) throw new HttpError(400, 'E-mail inválido.');
  return value;
}
function password(value, min = 12) {
  if (typeof value !== 'string' || [...value].length < min || Buffer.byteLength(value) > 256) {
    throw new HttpError(400, 'Senha inválida (mínimo de 12 caracteres no cadastro).');
  }
  return value;
}
let active = 0;
async function key(value, salt) {
  if (active >= 3) throw new HttpError(503, 'Tente novamente.');
  active++;
  try { return await derive(value, salt, 64, SCRYPT); }
  finally { active--; }
}
async function hashPassword(value) {
  const salt = randomBytes(16);
  return 'scrypt-v1:' + salt.toString('hex') + ':' + (await key(value, salt)).toString('hex');
}
const DUMMY = 'scrypt-v1:' + '0'.repeat(32) + ':' + '0'.repeat(128);
async function verifyPassword(value, stored = DUMMY) {
  const [version, salt, digest] = stored.split(':');
  if (version !== 'scrypt-v1' || !/^[0-9a-f]{32}$/.test(salt) || !/^[0-9a-f]{128}$/.test(digest)) return false;
  return timingSafeEqual(await key(value, Buffer.from(salt, 'hex')), Buffer.from(digest, 'hex'));
}
function tokenHash(token) { return createHash('sha256').update(token).digest('hex'); }
function signedHeaders(secret, raw, timestamp = String(Math.floor(Date.now() / 1000))) {
  return {
    'content-type': 'application/json',
    'x-songg-timestamp': timestamp,
    'x-songg-signature': createHmac('sha256', secret).update('POST\n/eventos\n' + timestamp + '\n').update(raw).digest('hex')
  };
}
function verifySignature(secret, raw, headers) {
  const timestamp = headers['x-songg-timestamp'];
  const signature = headers['x-songg-signature'];
  if (typeof timestamp !== 'string' || !/^\d{10}$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
      typeof signature !== 'string' || !/^[0-9a-f]{64}$/.test(signature)) throw new HttpError(401, 'Evento não autenticado.');
  const expected = signedHeaders(secret, raw, timestamp)['x-songg-signature'];
  if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) throw new HttpError(401, 'Evento não autenticado.');
}
function event(source, type, data) {
  return { id: randomUUID(), source, type, occurredAt: new Date().toISOString(), data };
}
function validateEvent(e) {
  shape(e, ['id','source','type','occurredAt','data']);
  if (typeof e.id !== 'string' || !UUID.test(e.id) || typeof e.occurredAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(e.occurredAt) || !Number.isFinite(Date.parse(e.occurredAt))) throw new HttpError(400, 'Evento inválido.');
  if (e.source === 'aluno' && e.type === 'AlunoCriado') {
    shape(e.data, ['id']);
    if (typeof e.data.id !== 'string' || !UUID.test(e.data.id)) throw new HttpError(400, 'Evento inválido.');
  } else if (e.source === 'escola' && e.type === 'EscolaCriada') {
    shape(e.data, ['id','razaosocial','endereco','cep']);
    if (typeof e.data.id !== 'string' || !UUID.test(e.data.id)) throw new HttpError(400, 'Evento inválido.');
    text(e.data.razaosocial, 2, 120); text(e.data.endereco, 5, 200);
    if (typeof e.data.cep !== 'string' || !/^\d{8}$/.test(e.data.cep)) throw new HttpError(400, 'CEP inválido.');
  } else throw new HttpError(400, 'Tipo de evento inválido.');
  return e;
}
function limiter(limit, duration) {
  const seen = new Map();
  return (id) => {
    const now = Date.now();
    if (seen.size >= 10000) {
      for (const [k,v] of seen) if (v.until <= now) seen.delete(k);
      if (seen.size >= 10000 && !seen.has(id)) throw new HttpError(429, 'Tente novamente mais tarde.');
    }
    let state = seen.get(id);
    if (!state || state.until <= now) { state = { count: 0, until: now + duration }; seen.set(id,state); }
    if (++state.count > limit) throw new HttpError(429, 'Tente novamente mais tarde.');
  };
}
module.exports = { HttpError, requiredSecret, shape, text, email, password, hashPassword, verifyPassword, tokenHash,
  signedHeaders, verifySignature, event, validateEvent, limiter, UUID };
