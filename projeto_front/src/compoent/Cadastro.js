import React, { useState } from 'react';
import 'bootstrap/dist/css/bootstrap.min.css';
import './Cadastro.css';
import { STUDENT_API, request } from '../config/api';

export default function Cadastro() {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await request(STUDENT_API + '/aluno', { body: { nome, email, senha } });
      setMessage(result.message); setSenha('');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return (
    <div className="container py-5">
      <div className="card mx-auto" style={{maxWidth:620}}>
        <div className="card-body p-4">
          <h2 className="text-center">Crie sua conta</h2>
          <form onSubmit={submit}>
            <label className="form-label" htmlFor="nome">Nome</label>
            <input id="nome" className="form-control mb-3" required minLength={2} maxLength={120} value={nome} onChange={e=>setNome(e.target.value)} autoComplete="name"/>
            <label className="form-label" htmlFor="email">E-mail</label>
            <input id="email" className="form-control mb-3" type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/>
            <label className="form-label" htmlFor="senha">Senha (mínimo de 12 caracteres)</label>
            <input id="senha" className="form-control mb-3" type="password" required minLength={12} maxLength={128} value={senha} onChange={e=>setSenha(e.target.value)} autoComplete="new-password"/>
            <button disabled={busy} type="submit" className="btn btn-dark w-100">{busy?'Enviando…':'Cadastrar'}</button>
            {error && <p role="alert" className="alert alert-danger mt-3">{error}</p>}
            {message && <p role="status" className="alert alert-success mt-3">{message} <a href="/login">Ir para login</a></p>}
          </form>
          <p className="text-center mt-3">Já possui conta? <a href="/login">Login</a></p>
        </div>
      </div>
    </div>
  );
}
