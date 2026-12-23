const express = require('express');
const cors = require('cors');
const axios = require('axios');
const crypto = require('crypto');
const security = require('../shared/security');

security.assertConfigured();
const app = express();
const eventos = [];
const allowedTypes = new Set(['EscolaCriada']);

app.use(security.securityHeaders);
app.use(cors(security.corsOptions()));
app.use(express.json({ limit: '10kb' }));

app.post('/eventos', security.rateLimit({ limit: 60, windowMs: 60 * 1000 }), security.verifyEvent, async (req, res) => {
  const evento = req.body || {};
  if (!evento.id || !allowedTypes.has(evento.tipo) || !evento.dados
      || !evento.dados.id || !evento.dados.razaosocial || !evento.dados.email) {
    return res.status(400).json({ error: 'Evento inválido ou não permitido.' });
  }
  if (eventos.some(item => item.id === evento.id)) return res.status(200).json({ status: 'duplicate' });

  const safeEvent = {
    id: String(evento.id),
    tipo: evento.tipo,
    dados: {
      id: evento.dados.id,
      cnpj: evento.dados.cnpj,
      razaosocial: evento.dados.razaosocial,
      endereco: evento.dados.endereco,
      cep: evento.dados.cep,
      telefone: evento.dados.telefone,
      email: evento.dados.email
    }
  };
  eventos.push(safeEvent);
  try {
    const signed = security.signEvent(safeEvent);
    await axios.post(process.env.QUERY_SERVICE_URL || 'http://localhost:4000/eventos', safeEvent, {
      timeout: 5000,
      headers: { 'X-Event-Timestamp': signed.timestamp, 'X-Event-Signature': signed.signature }
    });
  } catch (_) {
    // O evento permanece no buffer em memória; o serviço de consulta faz replay ao iniciar.
  }
  return res.status(202).json({ status: 'accepted', id: safeEvent.id });
});

app.get('/eventos', security.requireInternal, (req, res) => res.json(eventos));

app.listen(process.env.PORT || 10000, () => console.log('Barramento de eventos iniciado.'));
