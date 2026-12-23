import React from "react";
import "bootstrap/dist/css/bootstrap.min.css";

const EscolaList = ({ escolas = [] }) => (
  <div className="container">
    <div className="row"><div className="text-justify">
      <div className="escolas-list">
        <h2>Lista de Escolas</h2>
        <ul className="text-left">
          {escolas.map(escola => (
            <li key={escola.id || escola.email}>
              <h6>Nome:</h6> {escola.razaosocial}<br />
              <h6>Endereço:</h6> {escola.endereco}<br />
              <h6>CEP:</h6> {escola.cep}<br /><hr />
            </li>
          ))}
        </ul>
      </div>
    </div></div>
  </div>
);

export default EscolaList;
