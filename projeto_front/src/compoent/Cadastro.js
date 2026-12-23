import React, { useState } from "react";
import axios from "axios";
import "bootstrap/dist/css/bootstrap.min.css";
import "./Cadastro.css";

const API_URL = process.env.REACT_APP_STUDENT_API_URL || "http://localhost:5000";

const Cadastro = () => {
  const [form, setForm] = useState({ nome: "", cpf: "", endereco: "", cep: "", telefone: "", email: "", senha: "", data: "" });
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(false);

  const update = (field) => (event) => setForm(current => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMensagem("");
    setErro(false);
    setCarregando(true);
    try {
      await axios.post(`${API_URL}/aluno`, form, { withCredentials: true, timeout: 10000 });
      setMensagem("Cadastro realizado. Faça login para continuar.");
      setForm({ nome: "", cpf: "", endereco: "", cep: "", telefone: "", email: "", senha: "", data: "" });
    } catch (error) {
      setErro(true);
      setMensagem(error.response?.data?.error || "Não foi possível concluir o cadastro.");
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-xl-10">
          <div className="card rounded-3 text-black">
            <div className="card-body p-md-5">
              <div className="text-center">
                <h2 className="mt-1 mb-4">Crie sua conta</h2><hr />
                <h5 className="label-subtitulo">Já possui cadastro?</h5>
                <a href="/login" className="link-login">Login</a>
              </div>
              <form onSubmit={handleSubmit}>
                <div className="row">
                  <div className="form-group col-md-6 pb-3"><label>Nome</label><input className="form-control" value={form.nome} onChange={update("nome")} required maxLength="120" /></div>
                  <div className="form-group col-md-3 pb-3"><label>CPF</label><input className="form-control" value={form.cpf} onChange={update("cpf")} required maxLength="14" /></div>
                  <div className="form-group col-md-3 pb-3"><label>Data de nascimento</label><input className="form-control" type="date" value={form.data} onChange={update("data")} required /></div>
                  <div className="form-group col-md-6 pb-3"><label>E-mail</label><input className="form-control" type="email" autoComplete="email" value={form.email} onChange={update("email")} required maxLength="254" /></div>
                  <div className="form-group col-md-6 pb-3"><label>Senha (mínimo 12 caracteres)</label><input className="form-control" type="password" autoComplete="new-password" value={form.senha} onChange={update("senha")} required minLength="12" maxLength="128" /></div>
                  <div className="form-group col-md-6 pb-3"><label>Telefone</label><input className="form-control" type="tel" value={form.telefone} onChange={update("telefone")} required maxLength="24" /></div>
                  <div className="form-group col-md-6 pb-3"><label>Endereço</label><input className="form-control" value={form.endereco} onChange={update("endereco")} required maxLength="180" /></div>
                  <div className="form-group col-md-4 pb-3"><label>CEP</label><input className="form-control" value={form.cep} onChange={update("cep")} required maxLength="10" /></div>
                </div>
                <div className="text-center">
                  <button type="submit" disabled={carregando} className="btn btn-dark col-md-6">{carregando ? "Cadastrando..." : "Cadastrar"}</button>
                  {mensagem && <div className={erro ? "alert alert-danger mt-4" : "alert alert-success mt-4"} role="alert">{mensagem}</div>}
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Cadastro;
