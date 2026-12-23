const express = require('express');
const cors = require('cors');
const axios = require('axios');
const security = require('../shared/security');

security.assertConfigured();
const app = express();
const escolas = new Map();

app.use(security.securityHeaders);
app.use(cors(security.corsOptions()));
app.use(express.json({ limit: '10kb' }));

function acceptSchoolEvent(evento) {
  if (!evento || evento.tipo !== 'EscolaCriada' || !evento.dados || !evento.dados.id) return;
  const escola = evento.dados;
  escolas.set(String(escola.id), {
    id: escola.id, cnpj: escola.cnpj, razaosocial: escola.razaosocial,
    endereco: escola.endereco, cep: escola.cep, telefone: escola.telefone,
    email: escola.email, latitude: null, longitude: null
  });
}

app.get('/escola', (req, res) => res.json(Array.from(escolas.values())));

app.post('/eventos', security.verifyEvent, (req, res) => {
  acceptSchoolEvent(req.body);
  return res.status(202).json({ status: 'accepted' });
});

async function loadEvents() {
  try {
    const response = await axios.get(process.env.EVENT_BUS_URL || 'http://localhost:10000/eventos', {
      timeout: 5000,
      headers: { 'X-Internal-Token': securityToken() }
    });
    response.data.forEach(acceptSchoolEvent);
  } catch (_) {
    // A API continua disponível; o estado será atualizado quando novos eventos chegarem.
  }
}

function securityToken() {
  return process.env.INTERNAL_TOKEN;
}

app.listen(process.env.PORT || 4000, async () => {
  console.log('Consulta de escolas iniciada.');
  await loadEvents();
});
