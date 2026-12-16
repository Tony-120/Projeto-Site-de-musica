'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const net = require('node:net');
const { DatabaseSync } = require('node:sqlite');
const { signedHeaders, event, hashPassword, verifyPassword } = require('../shared/security');
async function port(){
  const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));
  const n=s.address().port;await new Promise(r=>s.close(r));return n;
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(check,timeout=12000){
  const end=Date.now()+timeout;
  while(Date.now()<end){try{if(await check())return;}catch{}await pause(100);}
  throw Error('condition not reached');
}
async function call(base,path,body,opts={}){
  const {headers={},...rest}=opts;
  const res=await fetch(base+path,{...rest,headers:{...(body!==undefined?{'content-type':'application/json'}:{}),...headers},
    ...(body!==undefined?{method:'POST',body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000)});
  return {status:res.status,headers:res.headers,body:await res.json()};
}
test('scrypt salts and rejects invalid credentials',async()=>{
  const a=await hashPassword('A long test password');
  const b=await hashPassword('A long test password');
  assert.notEqual(a,b);assert.ok(await verifyPassword('A long test password',a));
  assert.equal(await verifyPassword('wrong',a),false);
});
test('four services: authentication, privacy, signed persistent delivery, retries and idempotency',async(t)=>{
  const dir=mkdtempSync(join(tmpdir(),'songg-test-'));
  const [studentPort,schoolPort,busPort,queryPort]=await Promise.all([port(),port(),port(),port()]);
  const url=n=>'http://127.0.0.1:'+n;
  const student=url(studentPort),school=url(schoolPort),bus=url(busPort),query=url(queryPort);
  const env={...process.env,SONGG_DATA_DIR:dir,SONGG_INSECURE_LOCAL:'1',SONGG_FRONT_ORIGIN:'http://localhost:3000',
    SONGG_STUDENT_PORT:String(studentPort),SONGG_SCHOOL_PORT:String(schoolPort),SONGG_BUS_PORT:String(busPort),SONGG_QUERY_PORT:String(queryPort),
    SONGG_BUS_URL:bus,SONGG_QUERY_URL:query,SONGG_STUDENT_EVENT_SECRET:randomBytes(32).toString('hex'),
    SONGG_SCHOOL_EVENT_SECRET:randomBytes(32).toString('hex'),SONGG_DELIVERY_SECRET:randomBytes(32).toString('hex')};
  const children=new Set();
  async function launch(file,base){
    const child=spawn(process.execPath,[file],{env,stdio:'ignore'});children.add(child);
    await until(async()=> (await fetch(base+'/health')).ok);return child;
  }
  async function stop(child){if(child.exitCode===null&&child.signalCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done;}}
  t.after(async()=>{for(const child of children)await stop(child);rmSync(dir,{recursive:true,force:true});});
  const studentChild=await launch('Cadastro_Aluno/index.js',student);
  await launch('Cadastro_Escola/index.js',school);
  // Start without bus or query to prove registrations do not depend on delivery.
  const creds={nome:'Aluno de teste',email:'lab@example.test',senha:'Example passphrase 123'};
  assert.equal((await call(student,'/aluno',creds)).status,202);
  assert.equal((await call(student,'/aluno',creds)).status,202);
  assert.equal((await call(student,'/aluno',undefined)).status,404);
  assert.equal((await call(student,'/aluno',{...creds,cpf:'00000000000'})).status,400);
  assert.equal((await call(student,'/login',{email:creds.email,senha:'wrong'})).status,401);
  assert.equal((await call(student,'/login',{email:'absent@example.test',senha:'wrong'})).status,401);
  assert.equal((await call(student,'/login',{email:creds.email,senha:creds.senha},{headers:{origin:'https://untrusted.example'}})).status,403);
  const login=await call(student,'/login',{email:creds.email,senha:creds.senha},{headers:{origin:'http://localhost:3000'}});
  assert.equal(login.status,200);
  assert.equal(login.headers.get('access-control-allow-origin'),'http://localhost:3000');
  const cookie=login.headers.get('set-cookie');
  assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);
  const header={cookie:cookie.split(';')[0]};
  assert.equal((await call(student,'/sessao',undefined,{headers:header})).body.nome,creds.nome);
  assert.equal((await call(student,'/sessao')).status,401);
  const students=new DatabaseSync(join(dir,'students.sqlite'),{readOnly:true});
  const stored=students.prepare('SELECT password_hash FROM students').all();
  assert.equal(stored.length,1);assert.match(stored[0].password_hash,/^scrypt-v1:/);
  assert.ok(!JSON.stringify(stored).includes(creds.senha));
  assert.equal(students.prepare('SELECT count(*) n FROM queue').get().n,1);
  const eventBody=students.prepare('SELECT body FROM queue').get().body;
  assert.ok(!eventBody.includes(creds.email)&&!eventBody.includes(creds.senha)&&!eventBody.includes(creds.nome));
  students.close();
  // Session and outbox survive a restart.
  await stop(studentChild);await launch('Cadastro_Aluno/index.js',student);
  assert.equal((await call(student,'/sessao',undefined,{headers:header})).status,200);
  assert.equal((await call(student,'/logout',{}, {headers:header})).status,200);
  assert.equal((await call(student,'/sessao',undefined,{headers:header})).status,401);
  const enrollment=await call(school,'/escola',{razaosocial:'Escola de teste',endereco:'Rua Sintética, 10, São Paulo, SP',cep:'01000000'});
  assert.equal(enrollment.status,202);assert.equal(enrollment.body.status,'pending_review');
  const busChild=await launch('Barramento_Eventos/index.js',bus);
  const e=event('escola','EscolaCriada',{id:randomUUID(),razaosocial:'Outra escola',endereco:'Rua de teste, São Paulo',cep:'01000000'});
  const raw=JSON.stringify(e);
  assert.equal((await call(bus,'/eventos',e)).status,401);
  assert.equal((await call(bus,'/eventos',e,{headers:signedHeaders(env.SONGG_SCHOOL_EVENT_SECRET,raw,String(Math.floor(Date.now()/1000)-400))})).status,401);
  assert.equal((await call(bus,'/eventos',{...e,data:{...e.data,razaosocial:'alterado'}},{headers:signedHeaders(env.SONGG_SCHOOL_EVENT_SECRET,raw)})).status,401);
  assert.equal((await call(bus,'/eventos',e,{headers:signedHeaders(env.SONGG_STUDENT_EVENT_SECRET,raw)})).status,401);
  assert.equal((await call(bus,'/eventos',e,{headers:signedHeaders(env.SONGG_SCHOOL_EVENT_SECRET,raw)})).status,202);
  assert.equal((await call(bus,'/eventos',e,{headers:signedHeaders(env.SONGG_SCHOOL_EVENT_SECRET,raw)})).status,200);
  const conflicting={...e,data:{...e.data,razaosocial:'Conflito'}};
  assert.equal((await call(bus,'/eventos',conflicting,{headers:signedHeaders(env.SONGG_SCHOOL_EVENT_SECRET,JSON.stringify(conflicting))})).status,409);
  const extra={...e,id:randomUUID(),data:{...e.data,email:'private@example.test'}};
  assert.equal((await call(bus,'/eventos',extra,{headers:signedHeaders(env.SONGG_SCHOOL_EVENT_SECRET,JSON.stringify(extra))})).status,400);
  assert.equal((await call(bus,'/eventos')).status,404);
  await until(()=>{
    const d=new DatabaseSync(join(dir,'bus.sqlite'),{readOnly:true});
    try{return d.prepare('SELECT attempts FROM queue WHERE id=?').get(e.id)?.attempts>0;}finally{d.close();}
  });
  // Bus restarts with queued events before the consumer exists.
  await stop(busChild);await launch('Barramento_Eventos/index.js',bus);
  const queryChild=await launch('Exibir_Escolas/index.js',query);
  await until(async()=> (await call(query,'/escola')).body.length===1);
  assert.equal((await call(query,'/aluno')).status,404);
  // Student event is acknowledged by bus but never enters the map projection.
  await until(()=>{
    const d=new DatabaseSync(join(dir,'bus.sqlite'),{readOnly:true});
    try{return d.prepare('SELECT delivered FROM queue WHERE body LIKE ?').get('%"AlunoCriado"%')?.delivered===1;}finally{d.close();}
  });
  const isolatedStudent=event('aluno','AlunoCriado',{id:randomUUID()});
  assert.equal((await call(query,'/eventos',isolatedStudent,{headers:signedHeaders(env.SONGG_DELIVERY_SECRET,JSON.stringify(isolatedStudent))})).status,400);
  const projection=new DatabaseSync(join(dir,'query.sqlite'),{readOnly:true});
  assert.equal(projection.prepare('SELECT count(*) n FROM processed WHERE body LIKE ?').get('%"AlunoCriado"%').n,0);
  projection.close();
  assert.equal((await call(query,'/eventos',e)).status,401);
  assert.equal((await call(query,'/eventos',e,{headers:signedHeaders(env.SONGG_DELIVERY_SECRET,raw)})).body.status,'duplicate');
  assert.equal((await call(query,'/escola')).body.length,1);
  execFileSync(process.execPath,['Cadastro_Escola/index.js','approve',enrollment.body.id],{env});
  await until(async()=> (await call(query,'/escola')).body.length===2);
  const result=await call(query,'/escola');
  assert.deepEqual(Object.keys(result.body[0]).sort(),['cep','endereco','id','razaosocial']);
  assert.equal(result.body.filter(s=>s.id===enrollment.body.id).length,1);
  await stop(queryChild);await launch('Exibir_Escolas/index.js',query);
  assert.equal((await call(query,'/escola')).body.length,2);
});
