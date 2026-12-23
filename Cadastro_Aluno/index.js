const express = require('express');
const cors = require('cors');
const security = require('../shared/security');

security.assertConfigured();
const app = express();
const alunos = new Map();
let nextId = 1;

app.use(security.securityHeaders);
app.use(cors(security.corsOptions()));
app.use(express.json({ limit: '10kb' }));

app.post('/auth/login', security.requireOrigin, security.rateLimit({ limit: 10 }), async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = req.body.senha;
  if (!security.validEmail(email) || typeof senha !== 'string' || senha.length > 128) {
    return res.status(400).json({ error: 'Credenciais inválidas.' });
  }
  const aluno = alunos.get(email);
  if (!aluno || !(await security.verifyPassword(senha, aluno.senhaHash))) {
    return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
  }
  security.setSessionCookie(res, { sub: String(aluno.id), email, role: 'student' });
  return res.status(200).json({ id: aluno.id, nome: aluno.nome, email: aluno.email });
});

app.post('/auth/logout', security.requireOrigin, (req, res) => {
  security.clearSessionCookie(res);
  return res.status(204).end();
});

app.post('/aluno', security.requireOrigin, security.rateLimit({ limit: 5 }), async (req, res) => {
  const { nome, cpf, endereco, cep, telefone, email, senha, data } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!security.cleanString(nome, 120) || !security.cleanString(cpf, 14)
      || !security.cleanString(endereco, 180) || !security.cleanString(cep, 10)
      || !security.cleanString(telefone, 24) || !security.validEmail(normalizedEmail)
      || !security.cleanString(data, 10) || typeof senha !== 'string'
      || senha.length < 12 || senha.length > 128) {
    return res.status(400).json({ error: 'Dados de cadastro inválidos. Verifique os campos e use senha com ao menos 12 caracteres.' });
  }
  if (alunos.has(normalizedEmail)) return res.status(409).json({ error: 'E-mail já cadastrado.' });
  try {
    const senhaHash = await security.hashPassword(senha);
    const aluno = { id: nextId++, nome: nome.trim(), cpf: cpf.trim(), endereco: endereco.trim(),
      cep: cep.trim(), telefone: telefone.trim(), email: normalizedEmail, data, senhaHash };
    alunos.set(normalizedEmail, aluno);
    return res.status(201).json({ id: aluno.id, nome: aluno.nome, email: aluno.email });
  } catch (_) {
    return res.status(400).json({ error: 'Não foi possível validar o cadastro.' });
  }
});

app.get('/aluno/me', security.authenticate, security.requireRole('student'), (req, res) => {
  const aluno = alunos.get(req.user.email);
  if (!aluno) return res.status(404).json({ error: 'Cadastro não encontrado.' });
  const { senhaHash, ...safeAluno } = aluno;
  return res.json(safeAluno);
});

app.get('/aluno', security.authenticate, security.requireRole('admin'), (req, res) => {
  const safe = Array.from(alunos.values()).map(({ senhaHash, ...aluno }) => aluno);
  return res.json(safe);
});

app.listen(process.env.PORT || 5000, () => console.log('Cadastro de alunos iniciado.'));
