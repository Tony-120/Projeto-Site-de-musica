import React from 'react';

export default function EscolaList({escolas=[]}){
  return <section className="escolas-list">
    <h3>Lista de escolas</h3>
    {escolas.length===0?<p>Nenhuma escola publicada.</p>:
      <ul className="list-unstyled">{escolas.map(s=><li key={s.id} className="border-bottom py-3">
        <strong>{s.razaosocial}</strong>
        <div>{s.endereco}</div>
        <div>CEP: {s.cep}</div>
        {s.distance!==null&&s.distance!==undefined&&<div>{s.distance.toFixed(1)} km em linha reta (aproximado)</div>}
      </li>)}</ul>}
  </section>;
}
