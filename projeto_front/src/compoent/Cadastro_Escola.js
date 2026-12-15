import React, { useState } from 'react';
import 'bootstrap/dist/css/bootstrap.min.css';
import Copyright from './Copyright';
import { SCHOOL_API, request } from '../config/api';

export default function CadastroEscola(){
  const [razaosocial,setName]=useState('');
  const [endereco,setAddress]=useState('');
  const [cep,setCep]=useState('');
  const [ticket,setTicket]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault();if(busy)return;
    setError('');setTicket('');setBusy(true);
    try {
      const result=await request(SCHOOL_API+'/escola',{body:{razaosocial,endereco,cep}});
      setTicket(result.id);setName('');setAddress('');setCep('');
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return (
    <><div className="container py-5">
      <div className="card mx-auto" style={{maxWidth:720}}>
        <div className="card-body p-4">
          <h2>Cadastro de escolas</h2>
          <p>Informe apenas o endereço comercial que poderá aparecer publicamente. O cadastro será revisado antes de aparecer no mapa.</p>
          <form onSubmit={submit}>
            <label htmlFor="razaosocial" className="form-label">Nome da escola</label>
            <input id="razaosocial" className="form-control mb-3" value={razaosocial} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={120}/>
            <label htmlFor="endereco" className="form-label">Endereço comercial completo (rua, número, cidade e estado)</label>
            <input id="endereco" className="form-control mb-3" value={endereco} onChange={e=>setAddress(e.target.value)} required minLength={5} maxLength={200}/>
            <label htmlFor="cep" className="form-label">CEP</label>
            <input id="cep" className="form-control mb-3" value={cep} onChange={e=>setCep(e.target.value)} required pattern="[0-9]{5}-?[0-9]{3}" autoComplete="postal-code"/>
            <button className="btn btn-dark w-100" disabled={busy} type="submit">{busy?'Enviando…':'Enviar para revisão'}</button>
            {error&&<p role="alert" className="alert alert-danger mt-3">{error}</p>}
            {ticket&&<p role="status" className="alert alert-success mt-3">Cadastro recebido, aguardando aprovação. Protocolo: {ticket}</p>}
          </form>
        </div>
      </div>
    </div><Copyright/></>
  );
}
