'use strict';
const { randomUUID }=require('node:crypto');
const { HttpError, requiredSecret, shape, text, limiter, event }=require('../shared/security');
const { createServer,start,read,send,serverUrl }=require('../shared/http');
const { database,transaction,setupQueue,enqueue,startQueue }=require('../shared/storage');
const db=database('schools');
db.exec("CREATE TABLE IF NOT EXISTS schools(id TEXT PRIMARY KEY,razaosocial TEXT NOT NULL,endereco TEXT NOT NULL,cep TEXT NOT NULL,approved INTEGER NOT NULL DEFAULT 0)");
setupQueue(db);
if(process.argv[2]==='list-pending'){
  console.log(JSON.stringify(db.prepare('SELECT id,razaosocial,endereco,cep FROM schools WHERE approved=0 LIMIT 200').all(),null,2));db.close();
}else if(process.argv[2]==='approve'){
  const id=process.argv[3];
  const published=transaction(db,()=>{
    const school=db.prepare('SELECT id,razaosocial,endereco,cep FROM schools WHERE id=? AND approved=0').get(id||'');
    if(!school)return false;
    db.prepare('UPDATE schools SET approved=1 WHERE id=?').run(id);
    enqueue(db,event('escola','EscolaCriada',school));return true;
  });
  console.log(published?'school_approved':'not_found_or_already_approved');db.close();
  process.exitCode=published?0:1;
}else{
  const secret=requiredSecret('SONGG_SCHOOL_EVENT_SECRET'), limit=limiter(10,15*60*1000);
  const server=createServer(async(req,res)=>{
    if(req.method!=='POST'||req.url!=='/escola') throw new HttpError(404,'Rota não encontrada.');
    limit(req.socket.remoteAddress);
    const {body}=await read(req);shape(body,['razaosocial','endereco','cep']);
    const name=text(body.razaosocial,2,120), address=text(body.endereco,5,200);
    const cep=text(body.cep,8,9).replace('-','');
    if(!/^\d{8}$/.test(cep)) throw new HttpError(400,'CEP inválido.');
    const id=randomUUID();
    db.prepare('INSERT INTO schools(id,razaosocial,endereco,cep) VALUES (?,?,?,?)').run(id,name,address,cep);
    send(res,202,{id,status:'pending_review'});
  },{browser:true});
  startQueue(db,serverUrl('SONGG_BUS_URL','http://127.0.0.1:10000'),secret);
  start(server,Number(process.env.SONGG_SCHOOL_PORT||8000));
}
