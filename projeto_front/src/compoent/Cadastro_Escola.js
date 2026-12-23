import React, { useState } from "react";
import axios from "axios";
import "bootstrap/dist/css/bootstrap.min.css";
import Copyright from "./Copyright";

const API_URL = process.env.REACT_APP_SCHOOL_API_URL || "http://localhost:8000";

const Cadastro_Escola = () => {
  const [form, setForm] = useState({ razaosocial: "", cnpj: "", endereco: "", cep: "", telefone: "", email: "", senha: "" });
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const update = field => event => setForm(current => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async event => {
    event.preventDefault();
    setCarregando(true);
    setMensagem("");
    setErro(false);
    try {
      await axios.post(`${API_URL}/escola`, form, { withCredentials: true, timeout: 10000 });
      setMensagem("Escola cadastrada com sucesso.");
      setForm({ razaosocial: "", cnpj: "", endereco: "", cep: "", telefone: "", email: "", senha: "" });
    } catch (error) {
      setErro(true);
      setMensagem(error.response?.data?.error || "Não foi possível concluir o cadastro.");
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center"><div className="col-xl-10">
        <div className="card rounded-3 text-black"><div className="card-body p-md-5">
          <div className="text-center"><h2 className="mt-1 mb-5 pb-1">Cadastro de Escolas</h2><hr /></div>
          <form onSubmit={handleSubmit}>
            <div className="row">
              <div className="form-group col-md-6 pb-3"><label>Razão Social</label><input className="form-control" value={form.razaosocial} onChange={update("razaosocial")} required maxLength="160" /></div>
              <div className="form-group col-md-6 pb-3"><label>CNPJ</label><input className="form-control" value={form.cnpj} onChange={update("cnpj")} required maxLength="18" /></div>
              <div className="form-group col-md-6 pb-3"><label>E-mail</label><input type="email" autoComplete="email" className="form-control" value={form.email} onChange={update("email")} required maxLength="254" /></div>
              <div className="form-group col-md-6 pb-3"><label>Senha (mínimo 12 caracteres)</label><input type="password" autoComplete="new-password" className="form-control" value={form.senha} onChange={update("senha")} required minLength="12" maxLength="128" /></div>
              <div className="form-group col-md-6 pb-3"><label>Telefone</label><input className="form-control" value={form.telefone} onChange={update("telefone")} required maxLength="24" /></div>
              <div className="form-group col-md-6 pb-3"><label>Endereço</label><input className="form-control" value={form.endereco} onChange={update("endereco")} required maxLength="180" /></div>
              <div className="form-group col-md-4 pb-3"><label>CEP</label><input className="form-control" value={form.cep} onChange={update("cep")} required maxLength="10" /></div>
            </div>
            <div className="text-center">
              <button type="submit" disabled={carregando} className="btn btn-dark col-md-6">{carregando ? "Cadastrando..." : "Cadastrar"}</button>
              {mensagem && <div className={erro ? "alert alert-danger mt-4" : "alert alert-success mt-4"} role="alert">{mensagem}</div>}
            </div>
          </form>
        </div></div>
      </div></div>
      <Copyright />
    </div>
  );
};

export default Cadastro_Escola;
