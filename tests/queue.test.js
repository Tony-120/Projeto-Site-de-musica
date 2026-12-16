'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('node:crypto');
const { setupQueue, enqueue, drainQueue, listDead, retryDead } = require('../shared/storage');
const { DeliveryError } = require('../shared/http');
const { audit } = require('../shared/audit');

function fixture(t) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  setupQueue(db);
  const event={id:randomUUID(),source:'escola',type:'EscolaCriada',data:{endereco:'address not for logs'}};
  enqueue(db,event);
  return {db,event};
}
test('queue migration preserves pending and delivered messages',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  db.exec('CREATE TABLE queue(id TEXT PRIMARY KEY,body TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL DEFAULT 0,delivered INTEGER NOT NULL DEFAULT 0)');
  db.prepare('INSERT INTO queue VALUES (?,?,?,?,?)').run('old','{}',3,1234,0);
  db.prepare('INSERT INTO queue VALUES (?,?,?,?,?)').run('delivered','{}',1,0,1);
  setupQueue(db);setupQueue(db);
  const old=db.prepare('SELECT * FROM queue WHERE id=?').get('old');
  assert.equal(old.attempts,3);assert.equal(old.next_at,1234);assert.equal(old.dead_at,null);
  assert.equal(db.prepare('SELECT delivered FROM queue WHERE id=?').get('delivered').delivered,1);
});
test('retryable failures reach dead letter after budget, then authorized replay is idempotent',async t=>{
  const {db,event}=fixture(t);let clock=1000000, calls=0;
  const send=async()=>{calls++;throw new DeliveryError(503);};
  const options={now:()=>clock,maxAttempts:2,send,service:'test'};
  await drainQueue(db,'unused','unused',options);
  assert.equal(listDead(db).length,0);
  await drainQueue(db,'unused','unused',options);assert.equal(calls,1);
  clock+=5000;await drainQueue(db,'unused','unused',options);
  assert.equal(listDead(db)[0].id,event.id);assert.equal(listDead(db)[0].attempts,2);
  clock+=5000;await drainQueue(db,'unused','unused',options);assert.equal(calls,2);
  assert.equal(retryDead(db,event.id),true);assert.equal(retryDead(db,event.id),false);
  await drainQueue(db,'unused','unused',{...options,send:async()=>{calls++;}});
  assert.equal(db.prepare('SELECT delivered FROM queue WHERE id=?').get(event.id).delivered,1);
  await drainQueue(db,'unused','unused',{...options,send:async()=>{calls++;}});
  assert.equal(calls,3);assert.equal(listDead(db).length,0);assert.equal(retryDead(db,event.id),false);
});
test('permanent webhook rejection goes directly to dead-letter without storing response contents',async t=>{
  const {db,event}=fixture(t);
  await drainQueue(db,'unused','unused',{service:'test',send:async()=>{throw new DeliveryError(401);}});
  const row=listDead(db)[0];assert.equal(row.id,event.id);assert.equal(row.attempts,1);assert.equal(row.last_error,'http_401');
  assert.ok(!Object.keys(row).includes('body'));
});
test('rate limit remains retryable',async t=>{
  const {db,event}=fixture(t);
  await drainQueue(db,'unused','unused',{service:'test',send:async()=>{throw new DeliveryError(429);}});
  assert.equal(listDead(db).length,0);
  assert.equal(db.prepare('SELECT attempts FROM queue WHERE id=?').get(event.id).attempts,1);
});
test('non-routed events are acknowledged without contacting consumer',async t=>{
  const {db,event}=fixture(t);let called=false;
  await drainQueue(db,'unused','unused',{service:'test',shouldDeliver:()=>false,send:async()=>{called=true;}});
  assert.equal(called,false);
  assert.equal(db.prepare('SELECT delivered FROM queue WHERE id=?').get(event.id).delivered,1);
});
test('structured audit only permits safe metadata, without raw content or credentials',()=>{
  const original=console.log;let raw;
  try {console.log=value=>{raw=value;};audit('bus','event_rejected','failure',{
    eventId:randomUUID(),attempt:2,status:401,reason:'http_401',route:'/eventos',
    password:'private-password', body:'private-body', email:'private@example.test',signature:'private-signature'
  });}finally{console.log=original;}
  const record=JSON.parse(raw);
  assert.equal(record.schema,'songg.audit.v1');assert.equal(record.status,401);
  assert.equal(record.attempt,2);assert.equal(record.route,'/eventos');
  assert.doesNotMatch(raw,/private/);assert.doesNotMatch(raw,/signature|password|email|body/);
});
