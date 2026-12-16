'use strict';
const { HttpError, requiredSecret, verifySignature, validateEvent }=require('../shared/security');
const { createServer,start,read,send }=require('../shared/http');
const { database,transaction }=require('../shared/storage');
const { audit } = require('../shared/audit');
const secret=requiredSecret('SONGG_DELIVERY_SECRET');
const db=database('query');
db.exec('CREATE TABLE IF NOT EXISTS processed(id TEXT PRIMARY KEY,body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS schools(id TEXT PRIMARY KEY,razaosocial TEXT NOT NULL,endereco TEXT NOT NULL,cep TEXT NOT NULL)');
const server=createServer(async(req,res)=>{
  if(req.method==='GET'&&req.url==='/escola'){
    return send(res,200,db.prepare('SELECT id,razaosocial,endereco,cep FROM schools ORDER BY razaosocial,id LIMIT 200').all());
  }
  if(req.method==='POST'&&req.url==='/eventos'){
    if(req.headers.origin) throw new HttpError(403,'Origem não autorizada.');
    const {raw,body}=await read(req);verifySignature(secret,raw,req.headers);
    const e=validateEvent(body);
    if(e.source!=='escola'||e.type!=='EscolaCriada') throw new HttpError(400,'Evento não destinado à consulta.');
    const inserted=transaction(db,()=>{
      const seen=db.prepare('SELECT body FROM processed WHERE id=?').get(e.id);
      if(seen){
        if(seen.body!==JSON.stringify(e)) throw new HttpError(409,'Identificador conflitante.');
        return false;
      }
      db.prepare('INSERT INTO schools VALUES (?,?,?,?) ON CONFLICT(id) DO NOTHING').run(e.data.id,e.data.razaosocial,e.data.endereco,e.data.cep);
      db.prepare('INSERT INTO processed VALUES (?,?)').run(e.id,JSON.stringify(e));
      return true;
    });
    audit('query',inserted?'projection_updated':'event_duplicate','success',{eventId:e.id,requestId:req.auditId});
    return send(res,200,{id:e.id,status:inserted?'processed':'duplicate'});
  }
  throw new HttpError(404,'Rota não encontrada.');
},{browser:true,service:'query'});
start(server,Number(process.env.SONGG_QUERY_PORT||4000));
