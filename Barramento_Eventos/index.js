'use strict';
const { HttpError, requiredSecret, verifySignature, validateEvent } = require('../shared/security');
const { createServer, start, read, send, serverUrl } = require('../shared/http');
const { database, setupQueue, enqueue, startQueue, transaction } = require('../shared/storage');
const secrets = { aluno:requiredSecret('SONGG_STUDENT_EVENT_SECRET'), escola:requiredSecret('SONGG_SCHOOL_EVENT_SECRET') };
const delivery = requiredSecret('SONGG_DELIVERY_SECRET');
if(new Set([secrets.aluno,secrets.escola,delivery]).size!==3) throw new Error('Use distinct event and delivery secrets');
const db = database('bus'); setupQueue(db);
const server = createServer(async(req,res)=>{
  if(req.method!=='POST'||req.url!=='/eventos') throw new HttpError(404,'Rota não encontrada.');
  const {raw,body}=await read(req);
  const source=body?.source;
  if(source!=='aluno'&&source!=='escola') throw new HttpError(401,'Evento não autenticado.');
  verifySignature(secrets[source],raw,req.headers);
  const e=validateEvent(body);
  const inserted=transaction(db,()=>{
    const existing=db.prepare('SELECT body FROM queue WHERE id=?').get(e.id);
    if(existing){
      if(existing.body!==JSON.stringify(e)) throw new HttpError(409,'Identificador conflitante.');
      return false;
    }
    enqueue(db,e); return true;
  });
  send(res,inserted?202:200,{id:e.id,status:inserted?'accepted':'duplicate'});
});
startQueue(db,serverUrl('SONGG_QUERY_URL','http://127.0.0.1:4000'),delivery);
start(server,Number(process.env.SONGG_BUS_PORT||10000));
