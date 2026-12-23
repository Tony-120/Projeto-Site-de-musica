process.env.AUTH_SECRET = 'test-auth-secret-'.repeat(4);
process.env.EVENT_SECRET = 'test-event-secret-'.repeat(4);
process.env.INTERNAL_TOKEN = 'test-internal-token-'.repeat(4);

const test = require('node:test');
const assert = require('node:assert/strict');
const security = require('./security');

test('passwords are salted and verified without storing the original value', async () => {
  const password = 'Correct-Horse-Battery-42';
  const hash = await security.hashPassword(password);
  assert.notEqual(hash, password);
  assert.match(hash, /^scrypt\$16384\$/);
  assert.equal(await security.verifyPassword(password, hash), true);
  assert.equal(await security.verifyPassword('incorrect-password', hash), false);
});

test('password policy rejects short passwords', async () => {
  await assert.rejects(() => security.hashPassword('short'));
});

test('event signatures bind the payload and timestamp', () => {
  const event = { id: 'evt-1', tipo: 'EscolaCriada', dados: { id: 1 } };
  const signed = security.signEvent(event);
  const req = {
    body: event,
    get: name => name === 'X-Event-Timestamp' ? signed.timestamp : signed.signature
  };
  let called = false;
  const res = { status: () => ({ json: () => {} }) };
  security.verifyEvent(req, res, () => { called = true; });
  assert.equal(called, true);
});
