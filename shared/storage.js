'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { deliver } = require('./http');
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
function setupQueue(db) {
  db.exec('CREATE TABLE IF NOT EXISTS queue (id TEXT PRIMARY KEY, body TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0, delivered INTEGER NOT NULL DEFAULT 0)');
}
function enqueue(db, e) { db.prepare('INSERT INTO queue (id,body) VALUES (?,?)').run(e.id,JSON.stringify(e)); }
function startQueue(db, url, secret, interval = 500) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const rows = db.prepare('SELECT id,body,attempts FROM queue WHERE delivered=0 AND next_at<=? ORDER BY rowid LIMIT 20').all(Date.now());
      for (const row of rows) {
        try {
          await deliver(url,row.body,secret);
          db.prepare('UPDATE queue SET delivered=1 WHERE id=?').run(row.id);
        } catch (err) {
          const delay = Math.min(300000,1000 * 2 ** Math.min(row.attempts,8));
          db.prepare('UPDATE queue SET attempts=attempts+1,next_at=? WHERE id=?').run(Date.now()+delay,row.id);
          console.warn('delivery_retry',{ eventId:row.id, attempt:row.attempts+1 });
        }
      }
    } catch(err) { console.error('queue_failed',{ kind:err.name }); }
    finally { running = false; }
  };
  const timer = setInterval(tick,interval); timer.unref();
  return () => clearInterval(timer);
}
module.exports = { database, transaction, setupQueue, enqueue, startQueue };
