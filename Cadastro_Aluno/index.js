'use strict';
const { randomBytes, randomUUID } = require('node:crypto');
const { HttpError, requiredSecret, shape, text, email, password, hashPassword, verifyPassword, tokenHash, event, limiter } = require('../shared/security');
const { createServer,start,read,send,serverUrl }=require('../shared/http');
const { database,transaction,setupQueue,enqueue,startQueue }=require('../shared/storage');
const { audit } = require('../shared/audit');
const secret=requiredSecret('SONGG_STUDENT_EVENT_SECRET');
const db=database('students');
db.exec('CREATE TABLE IF NOT EXISTS students(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,student_id TEXT NOT NULL,expires INTEGER NOT NULL)');
setupQueue(db);
const registerLimit=limiter(10,15*60*1000), loginLimit=limiter(15,15*60*1000);
const local=process.env.SONGG_INSECURE_LOCAL==='1';
const cookieName=local?'songg_session':'__Host-songg_session';
const ttl=8*60*60;
function cookie(token,maxAge){return cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(local?'':'; Secure');}
function sessionToken(req){
  const match=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='));
  const token=match?.slice(cookieName.length+1);
  return /^[0-9a-f]{64}$/.test(token||'')?token:null;
}
function session(req){
  const token=sessionToken(req);
  if(!token) return null;
  return db.prepare('SELECT s.id,s.name FROM sessions t JOIN students s ON s.id=t.student_id WHERE t.hash=? AND t.expires>?').get(tokenHash(token),Date.now());
}
const server=createServer(async(req,res)=>{
  const peer=req.socket.remoteAddress;
  if(req.method==='POST'&&req.url==='/aluno'){
    registerLimit(peer);
    const {body}=await read(req);shape(body,['nome','email','senha']);
    const name=text(body.nome,2,120), address=email(body.email), pass=password(body.senha);
    const hash=await hashPassword(pass), id=randomUUID();
    // Generic response avoids revealing whether an email is registered.
    transaction(db,()=>{
      const result=db.prepare('INSERT INTO students(id,name,email,password_hash) VALUES (?,?,?,?) ON CONFLICT(email) DO NOTHING').run(id,name,address,hash);
      if(result.changes) enqueue(db,event('aluno','AlunoCriado',{id}));
    });
    return send(res,202,{message:'Solicitação processada. Se a conta já existir, faça login.'});
  }
  if(req.method==='POST'&&req.url==='/login'){
    loginLimit(peer);
    const {body}=await read(req);shape(body,['email','senha']);
    const address=email(body.email), pass=password(body.senha,1);
    const user=db.prepare('SELECT id,name,password_hash FROM students WHERE email=?').get(address);
    const valid=await verifyPassword(pass,user?.password_hash);
    if(!user||!valid) throw new HttpError(401,'Credenciais inválidas.');
    const token=randomBytes(32).toString('hex');
    transaction(db,()=>{
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
      const old=sessionToken(req);if(old) db.prepare('DELETE FROM sessions WHERE hash=?').run(tokenHash(old));
      db.prepare('INSERT INTO sessions(hash,student_id,expires) VALUES (?,?,?)').run(tokenHash(token),user.id,Date.now()+ttl*1000);
    });
    audit('student','login','success',{requestId:req.auditId});
    return send(res,200,{id:user.id,nome:user.name},{'set-cookie':cookie(token,ttl)});
  }
  if(req.method==='GET'&&req.url==='/sessao'){
    const user=session(req);if(!user) throw new HttpError(401,'Sessão inválida.');
    return send(res,200,{id:user.id,nome:user.name});
  }
  if(req.method==='POST'&&req.url==='/logout'){
    const {body}=await read(req);shape(body,[]);
    const token=sessionToken(req);if(token) db.prepare('DELETE FROM sessions WHERE hash=?').run(tokenHash(token));
    audit('student','logout','success',{requestId:req.auditId});
    return send(res,200,{status:'ok'},{'set-cookie':cookie('',0)});
  }
  throw new HttpError(404,'Rota não encontrada.');
},{browser:true,service:'student'});
startQueue(db,serverUrl('SONGG_BUS_URL','http://127.0.0.1:10000'),secret,{service:'student'});
start(server,Number(process.env.SONGG_STUDENT_PORT||5000));
