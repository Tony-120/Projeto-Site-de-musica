import React from "react"
import Navbar from "./compoent/Navbar"
import Home from "./compoent/Home"
import Sobre from "./compoent/Sobre"
import CadastroEscola from "./compoent/Cadastro_Escola"
import Login from "./compoent/Login"
import Cadastro from "./compoent/Cadastro"
import Consulta from "./compoent/Consulta"
import RecuperarSenha from "./compoent/RecuperarSenha"
import { BrowserRouter as Router, Switch, Route } from "react-router-dom"

function App() {
  return (
    <>
      <Router>
        <Navbar />

        <Switch>
          {/* Route é a Rota para que o Site vai quando Clicar */}
          <Route path='/' exact>
            <Home />
          </Route>
          <Route path='/Sobre' exact>
            <Sobre />
          </Route>
          <Route path='/CadastroEscola' exact>
            <CadastroEscola />
          </Route>
          <Route path='/login' exact>
            <Login />
          </Route>
          <Route path='/cadastro' exact>
            <Cadastro />
          </Route>
          <Route path='/consulta' exact>
            <Consulta />
          </Route>
          <Route path='/recuperarsenha' exact>
            <RecuperarSenha />
          </Route>
        </Switch>
      </Router>
    </>
  )
}

export default App
