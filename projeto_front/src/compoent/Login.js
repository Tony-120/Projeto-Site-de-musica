import React, { useState } from "react";
import axios from "axios";
import "./Login.css";

const API_URL = process.env.REACT_APP_STUDENT_API_URL || "http://localhost:5000";

const Login = () => {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loginValido, setLoginValido] = useState(true);
  const [carregando, setCarregando] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setCarregando(true);
    setLoginValido(true);
    try {
      await axios.post(`${API_URL}/auth/login`, { email, senha }, { withCredentials: true, timeout: 10000 });
      window.location.assign("/Consulta");
    } catch (_) {
      setLoginValido(false);
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div className="container py-5 h-100 pt">
      <div className="row d-flex justify-content-center align-items-center h-100">
        <div className="col-xl-10">
          <div className="card rounded-3 text-black">
            <div className="row g-0">
              <div className="col-lg-6">
                <div className="card-body p-md-5 mx-md-4">
                  <div className="text-center">
                    <h4 className="mt-1 mb-5 pb-1">Entre com sua conta Aluno</h4><hr />
                  </div>
                  <form onSubmit={handleSubmit}>
                    <div className="form-outline mb-4">
                      <label className="form-label" htmlFor="formemail">E-mail</label>
                      <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                        id="formemail" className="form-control" autoComplete="username" required maxLength="254" />
                    </div>
                    <div className="form-outline mb-4">
                      <label className="form-label" htmlFor="formsenha">Senha</label>
                      <input type="password" value={senha} onChange={e => setSenha(e.target.value)}
                        id="formsenha" className="form-control" autoComplete="current-password" required maxLength="128" />
                    </div>
                    <div className="text-center pt-1 mb-5 pb-1">
                      <button type="submit" disabled={carregando} className="btn btn-dark btn-block fa-lg mb-4">
                        {carregando ? "Entrando..." : "Entrar"}
                      </button>
                      {!loginValido && <div className="alert alert-danger" role="alert">Credenciais inválidas. Acesso negado!</div>}
                      <br />
                      <a className="text-muted" href="/RecuperarSenha">Esqueceu a senha?</a>
                    </div>
                  </form>
                  <div className="d-flex align-items-center justify-content-center pb-4">
                    <p className="mb-0 me-2">Ainda não tem uma conta?</p>
                    <a href="/Cadastro" className="btn btn-outline-dark">Criar nova</a>
                  </div>
                </div>
              </div>
              <div className="col-lg-6 d-flex align-items-center" id="img">
                <div className="text-white px-3 py-4 p-md-5 mx-md-4" id="image-login">
                  <h4 className="mb-4">Bem-vindo a SONGG</h4>
                  <p className="small mb-0">O SONGG conecta alunos e escolas de música, permitindo encontrar opções de ensino próximas.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
