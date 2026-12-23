# Escola de Música — SONGG

Plataforma acadêmica para aproximar alunos e escolas de música, com cadastro e busca de escolas.

## Serviços
- `Cadastro_Aluno`: cadastro e autenticação de alunos (porta 5000).
- `Cadastro_Escola`: cadastro e autenticação de escolas (porta 8000).
- `Barramento_Eventos`: recebe eventos assinados e os encaminha (porta 10000).
- `Exibir_Escolas`: projeção pública das escolas cadastradas (porta 4000).
- `projeto_front`: frontend React (porta 3000).

## Configuração local
1. Copie `.env.example` para o ambiente de cada serviço (não faça commit dos valores reais).
2. Gere três segredos diferentes para AUTH_SECRET, EVENT_SECRET e INTERNAL_TOKEN, cada um com pelo menos 32 bytes aleatórios.
3. Configure FRONTEND_ORIGIN=http://localhost:3000 e as URLs internas indicadas no arquivo de exemplo.
4. Copie `projeto_front/.env.example` para `projeto_front/.env` e configure a chave do Google Maps, restrita por domínio e APIs no Google Cloud.
5. Instale as dependências com `npm ci` dentro de cada pasta de serviço e do frontend.
6. Inicie os serviços e o frontend em terminais separados.

## Segurança
Consulte [SECURITY.md](SECURITY.md) para controles implementados, ações operacionais obrigatórias e limitações conhecidas.

**Atenção:** os dados de alunos, escolas e eventos permanecem em memória nesta versão, portanto são perdidos ao reiniciar os processos. Esta implementação é uma etapa de hardening do protótipo, não uma aprovação para produção.
