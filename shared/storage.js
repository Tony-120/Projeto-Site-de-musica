'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { deliver, DeliveryError } = require('./http');
const { audit } = require('./audit');
function database(name) {
  process.umask(0o077);
  const dir = path.resolve(process.env.SONGG_DATA_DIR || path.join(__dirname,'../.data'));
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const info = fs.lstatSync(dir);
  if (!info.isDirectory() || info.isSymbolicLink() || (info.mode & 0o077)) throw new Error('Data directory must be private (0700)');
  const file = path.join(dir,name+'.sqlite');
  try {
    const existing=fs.lstatSync(file);
    if(!existing.isFile() || existing.isSymbolicLink() || (existing.mode&0o077)) throw new Error('Database must be a private regular file');
  } catch(err) { if(err.code!=='ENOENT') throw err; }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');
  return db;
}
function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (err) { db.exec('ROLLBACK'); throw err; }
}
// Additive migration preserves the existing outbox and all delivery receipts.
function setupQueue(db) {
  transaction(db,()=>{
    db.exec('CREATE TABLE IF NOT EXISTS queue (id TEXT PRIMARY KEY, body TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0, delivered INTEGER NOT NULL DEFAULT 0, dead_at INTEGER, last_error TEXT)');
    const columns = new Set(db.prepare('PRAGMA table_info(queue)').all().map(c=>c.name));
    if (!columns.has('dead_at')) db.exec('ALTER TABLE queue ADD COLUMN dead_at INTEGER');
    if (!columns.has('last_error')) db.exec('ALTER TABLE queue ADD COLUMN last_error TEXT');
    db.exec('CREATE INDEX IF NOT EXISTS queue_pending ON queue(delivered,dead_at,next_at)');
  });
}
function enqueue(db, e) { db.prepare('INSERT INTO queue (id,body) VALUES (?,?)').run(e.id,JSON.stringify(e)); }

function failureInfo(err) {
  const status = err instanceof DeliveryError ? err.status : null;
  // Permanent rejection requires inspection; 408/425/429 are retryable.
  const permanent = status >= 400 && status < 500 && ![408,425,429].includes(status);
  return { reason:status === null ? 'transport_error' : 'http_'+status, status, permanent };
}
async function drainQueue(db, url, secret, {service='queue', maxAttempts=8,
  send=deliver, now=Date.now, shouldDeliver=()=>true} = {}) {
  const rows = db.prepare('SELECT id,body,attempts FROM queue WHERE delivered=0 AND dead_at IS NULL AND next_at<=? ORDER BY rowid LIMIT 20').all(now());
  for (const row of rows) {
    try {
      if (shouldDeliver(JSON.parse(row.body))) {
        await send(url,row.body,secret);
        db.prepare('UPDATE queue SET delivered=1,last_error=NULL WHERE id=?').run(row.id);
        audit(service,'event_delivered','success',{eventId:row.id});
      } else {
        // e.g. registration acknowledged by bus, no reason to forward to maps.
        db.prepare('UPDATE queue SET delivered=1,last_error=NULL WHERE id=?').run(row.id);
        audit(service,'event_not_routed','success',{eventId:row.id});
      }
    } catch (err) {
      const {reason,status,permanent} = failureInfo(err), attempt = row.attempts+1;
      if (permanent || attempt >= maxAttempts) {
        db.prepare('UPDATE queue SET attempts=?,dead_at=?,last_error=? WHERE id=?').run(attempt,now(),reason,row.id);
        audit(service,'event_dead_letter','failure',{eventId:row.id,attempt,status,reason});
      } else {
        const jitter = Math.floor(Math.random()*250);
        const delay = Math.min(300000,1000 * 2 ** Math.min(row.attempts,8))+jitter;
        db.prepare('UPDATE queue SET attempts=?,next_at=?,last_error=? WHERE id=?').run(attempt,now()+delay,reason,row.id);
        audit(service,'event_retry','failure',{eventId:row.id,attempt,status,reason});
      }
    }
  }
}
function listDead(db) {
  return db.prepare('SELECT id,attempts,dead_at,last_error FROM queue WHERE delivered=0 AND dead_at IS NOT NULL ORDER BY dead_at LIMIT 200').all();
}
function retryDead(db,id) {
  return db.prepare('UPDATE queue SET attempts=0,next_at=0,dead_at=NULL,last_error=NULL WHERE id=? AND delivered=0 AND dead_at IS NOT NULL').run(id).changes===1;
}
function startQueue(db, url, secret, options = {}) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await drainQueue(db,url,secret,options); }
    catch { audit(options.service || 'queue','queue_failed','failure'); }
    finally { running = false; }
  };
  const timer = setInterval(tick,options.interval || 500); timer.unref();
  return () => clearInterval(timer);
}
module.exports = { database, transaction, setupQueue, enqueue, startQueue, drainQueue, listDead, retryDead };
