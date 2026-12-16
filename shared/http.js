'use strict';
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { audit } = require('./audit');
const { HttpError, signedHeaders } = require('./security');
const MAX_BODY = 16 * 1024;
function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...headers });
  res.end(body === null ? undefined : JSON.stringify(body));
}
async function read(req) {
  if (!(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) throw new HttpError(415,'Use application/json.');
  if (Number(req.headers['content-length']) > MAX_BODY) throw new HttpError(413,'Corpo muito grande.');
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413,'Corpo muito grande.');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks);
  let body;
  try { body = JSON.parse(raw.toString('utf8')); } catch { throw new HttpError(400,'JSON inválido.'); }
  return { raw, body };
}
function createServer(handler, { browser = false, service = 'unknown' } = {}) {
  const origin = process.env.SONGG_FRONT_ORIGIN || 'http://localhost:3000';
  const server = http.createServer(async (req, res) => {
    req.auditId = randomUUID();
    try {
      const supplied = req.headers.origin;
      if (supplied && (!browser || supplied !== origin)) throw new HttpError(403,'Origem não autorizada.');
      if (browser && supplied === origin) {
        res.setHeader('access-control-allow-origin', origin);
        res.setHeader('access-control-allow-credentials','true');
        res.setHeader('vary','Origin');
      }
      if (req.method === 'OPTIONS' && browser && supplied === origin) {
        res.writeHead(204,{'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'Content-Type'});
        res.end(); return;
      }
      if (req.method === 'GET' && req.url === '/health') return send(res,200,{status:'ok'});
      await handler(req,res);
    } catch (err) {
      if (!res.headersSent && !res.destroyed) {
        const status = err instanceof HttpError ? err.status : 500;
        if (status >= 500 || [401,403,409,429].includes(status) || req.url === '/eventos') {
          audit(service,req.url === '/eventos'?'webhook_rejected':'request_rejected','failure',
            {requestId:req.auditId,route:req.url,status});
        }
        send(res,status,{error:err instanceof HttpError ? err.message : 'Erro interno.'});
      }
    }
  });
  server.headersTimeout = 10000; server.requestTimeout = 15000; server.keepAliveTimeout = 5000;
  return server;
}
function start(server, port) {
  server.listen(port,'127.0.0.1',()=>console.log('service_listening',port));
  return server;
}
function serverUrl(name, fallback) {
  const url = new URL(process.env[name] || fallback);
  if (url.hostname !== '127.0.0.1' || url.protocol !== 'http:' || url.pathname !== '/' ||
      url.username || url.password || url.search || url.hash) throw new Error(name + ' must be an HTTP loopback origin for this lab');
  return url.origin;
}
class DeliveryError extends Error {
  constructor(status) { super('delivery_http_error'); this.status = status; }
}
async function deliver(url, raw, secret) {
  const response = await fetch(url + '/eventos', {
    method:'POST', headers:signedHeaders(secret,raw), body:raw,
    signal:AbortSignal.timeout(5000), redirect:'error'
  });
  await response.body?.cancel();
  if (!response.ok) throw new DeliveryError(response.status);
}
module.exports = { send, read, createServer, start, serverUrl, deliver, DeliveryError };
