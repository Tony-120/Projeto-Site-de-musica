const express = require('express');
const cors = require('cors');
const axios = require('axios');
const crypto = require('crypto');
const security = require('../shared/security');

security.assertConfigured();
const app = express();
const escolas = new Map();
let nextId = 1;

app.use(security.securityHeaders);
app.use(cors(security.corsOptions()));
app.use(express.json({ limit: '10kb' }));

function publicSchool(escola) {
  return { id: escola.id, cnpj: escola.cnpj, razaosocial: escola.razaosocial,
    endereco: escola.endereco, cep: escola.cep, telefone: escola.telefone,
    email: escola.email, latitude: null, longitude: null };
}

app.post('/auth/login', security.requireOrigin, security.rateLimit({ limit: 10 }), async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = req.body.senha;
  const escola = escolas.get(email);
  if (!security.validEmail(email) || typeof senha !== 'string' || !escola
      || !(await security.verifyPassword(senha, escola.senhaHash))) {
    return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
  }
  security.setSessionCookie(res, { sub: String(escola.id), email, role: 'school' });
  return res.json({ id: escola.id, razaosocial: escola.razaosocial, email: escola.email });
});

app.post('/auth/logout', security.requireOrigin, (req, res) => {
  security.clearSessionCookie(res);
  return res.status(204).end();
});

app.get('/escola', (req, res) => res.json(Array.from(escolas.values()).map(publicSchool)));

app.post('/escola', security.requireOrigin, security.rateLimit({ limit: 5 }), async (req, res) => {
  const { cnpj, razaosocial, endereco, cep, telefone, email, senha } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!security.cleanString(cnpj, 18) || !security.cleanString(razaosocial, 160)
      || !security.cleanString(endereco, 180) || !security.cleanString(cep, 10)
      || !security.cleanString(telefone, 24) || !security.validEmail(normalizedEmail)
      || typeof senha !== 'string' || senha.length < 12 || senha.length > 128) {
    return res.status(400).json({ error: 'Dados de cadastro inválidos. A senha deve ter ao menos 12 caracteres.' });
  }
  if (escolas.has(normalizedEmail)) return res.status(409).json({ error: 'E-mail já cadastrado.' });
  try {
    const escola = { id: nextId++, cnpj: cnpj.trim(), razaosocial: razaosocial.trim(),
      endereco: endereco.trim(), cep: cep.trim(), telefone: telefone.trim(),
      email: normalizedEmail, senhaHash: await security.hashPassword(senha) };
    escolas.set(normalizedEmail, escola);
    const event = { id: crypto.randomUUID(), tipo: 'EscolaCriada', dados: publicSchool(escola) };
    const signed = security.signEvent(event);
    await axios.post(process.env.EVENT_BUS_URL || 'http://localhost:10000/eventos', event, {
      timeout: 5000,
      headers: { 'X-Event-Timestamp': signed.timestamp, 'X-Event-Signature': signed.signature }
    });
    return res.status(201).json(publicSchool(escola));
  } catch (_) {
    escolas.delete(normalizedEmail);
    return res.status(503).json({ error: 'Cadastro temporariamente indisponível. Tente novamente.' });
  }
});

app.get('/escola/me', security.authenticate, security.requireRole('school'), (req, res) => {
  const escola = escolas.get(req.user.email);
  if (!escola) return res.status(404).json({ error: 'Cadastro não encontrado.' });
  return res.json(publicSchool(escola));
});

app.listen(process.env.PORT || 8000, () => console.log('Cadastro de escolas iniciado.'));
