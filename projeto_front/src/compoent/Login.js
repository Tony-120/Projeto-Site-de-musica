import React, { useState } from 'react';
import './Login.css';
import { STUDENT_API, request } from '../config/api';

export default function Login() {
  const [email,setEmail]=useState('');
  const [senha,setSenha]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault(); if(busy)return;
    setBusy(true);setError('');
    try {
      await request(STUDENT_API+'/login',{body:{email,senha},credentials:'include'});
      setSenha('');window.location.assign('/consulta');
    } catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return (
    <div className="container py-5">
      <div className="card rounded-3 mx-auto" style={{maxWidth:760}}>
        <div className="row g-0">
          <div className="col-md-7 card-body p-4">
            <h2>Entre com sua conta Aluno</h2>
            <form onSubmit={submit}>
              <label htmlFor="formemail" className="form-label">E-mail</label>
              <input id="formemail" type="email" required autoComplete="username" className="form-control mb-3" value={email} onChange={e=>setEmail(e.target.value)}/>
              <label htmlFor="formsenha" className="form-label">Senha</label>
              <input id="formsenha" type="password" required autoComplete="current-password" className="form-control mb-3" value={senha} onChange={e=>setSenha(e.target.value)}/>
              <button disabled={busy} className="btn btn-dark w-100" type="submit">{busy?'Entrando…':'Entrar'}</button>
              {error&&<p role="alert" className="alert alert-danger mt-3">{error}</p>}
            </form>
            <p className="mt-3"><a href="/cadastro">Criar nova conta</a></p>
          </div>
          <div className="col-md-5 d-flex align-items-center" id="img">
            <div className="text-white px-4 py-4" id="image-login"><h4>Bem-vindo à SONGG</h4><p>Encontre escolas de música na sua região.</p></div>
          </div>
        </div>
      </div>
    </div>
  );
}
