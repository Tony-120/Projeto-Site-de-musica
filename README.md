# Escola de Música — SONGG

Plataforma para conectar alunos e escolas de música, com cadastro e busca de escolas.

## Serviços
- `Cadastro_Aluno`: cadastro e autenticação de alunos (porta 5000).
- `Cadastro_Escola`: cadastro e autenticação de escolas (porta 8000).
- `Barramento_Eventos`: recebe eventos assinados e os encaminha (porta 10000).
- `Exibir_Escolas`: projeção pública das escolas cadastradas (porta 4000).
- `projeto_front`: frontend React + Vite (porta 3000).

## Configuração local
1. Configure as variáveis de ambiente de cada serviço usando `.env.example` como referência. Não faça commit de valores reais.
2. Gere três segredos independentes para AUTH_SECRET, EVENT_SECRET e INTERNAL_TOKEN, cada um com pelo menos 32 bytes aleatórios.
3. Configure FRONTEND_ORIGIN=http://localhost:3000 e as URLs internas indicadas no arquivo de exemplo.
4. Em `projeto_front`, copie `.env.example` para `.env`, configure a chave do Google Maps e restrinja-a por domínio e APIs no Google Cloud.
5. Execute `npm ci` em cada pasta de serviço e em `projeto_front`.
6. Inicie cada backend com `npm start`; inicie o frontend com `npm run dev`.

## Segurança
Consulte [SECURITY.md](SECURITY.md) para controles implementados, ações operacionais obrigatórias e limitações conhecidas.

**Atenção:** os dados de alunos, escolas e eventos ainda permanecem em memória nesta versão. Eles são perdidos ao reiniciar os processos. Esta implementação é uma etapa de hardening do protótipo, não uma aprovação para produção.
