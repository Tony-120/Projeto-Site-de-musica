'use strict';

// Fixed metadata only: never log request bodies, addresses, email, tokens,
// signatures, passwords, IPs or arbitrary error messages.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TAG = /^[a-z][a-z0-9_]{0,63}$/;
const ROUTES = new Set(['/aluno','/escola','/login','/logout','/sessao','/eventos','/health']);
function audit(service, action, outcome, fields = {}) {
  const record = { timestamp:new Date().toISOString(), schema:'songg.audit.v1', service, action, outcome };
  for (const key of ['eventId','requestId']) if (UUID.test(fields[key] || '')) record[key] = fields[key];
  for (const key of ['status','attempt']) if (Number.isSafeInteger(fields[key]) && fields[key] >= 0) record[key] = fields[key];
  if (TAG.test(fields.reason || '')) record.reason = fields.reason;
  if (ROUTES.has(fields.route)) record.route = fields.route;
  console.log(JSON.stringify(record));
}
module.exports = { audit };
