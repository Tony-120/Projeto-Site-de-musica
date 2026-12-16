# SONGG | Escolas de Música — Security Hardening Lab

Projeto React e Node.js orientado a eventos, originalmente desenvolvido como trabalho acadêmico. Esta revisão mantém o cadastro de alunos, o envio e publicação de escolas, a consulta e os marcadores do mapa. O barramento HTTP original evolui para uma integração autenticada e persistente, útil como estudo para SOC/SIEM e ITSM.

> **Laboratório, não ambiente corporativo homologado.** Não use os segredos antigos, não reutilize dados reais e não publique diretamente na internet.

## Arquitetura

```mermaid
flowchart LR
  UI[React] -->|POST aluno / login| AL[Aluno :5000]
  UI -->|POST escola| ES[Escola :8000]
  AD[Operador autorizado] -->|aprovação local| ES
  AL -->|Outbox SQLite + HMAC| BUS[Barramento :10000]
  ES -->|Outbox SQLite + HMAC| BUS
  BUS -->|Somente escola aprovada / HMAC| Q[Consulta :4000]
  UI -->|GET escola / atualização automática| Q
  BUS -->|JSON Lines / métricas de falha| SOC[Coletor SIEM conceitual]
  UI -->|SDK / geocodificação| MAP[Google Maps]
```

Cada serviço possui banco SQLite próprio. O cadastro e a mensagem de outbox são gravados juntos em uma transação; escolas aguardam revisão antes da publicação. O barramento confirma a aceitação somente após persistir o evento, tenta novamente se o consumidor não responder e o consumidor deduplica pelo ID. Eventos com falha permanente ou oito tentativas frustradas são isolados para revisão local. Eventos de alunos são aceitos pelo barramento, mas não chegam ao serviço de consulta de escolas. Não transmite credenciais, CPF, e-mail ou nome de aluno no evento.

## Como executar (Linux/WSL, Node.js 24+)

1. **Revogue os segredos antigos primeiro.** Consulte [remediação de credenciais](SECURITY.md). Inicie com dados exclusivamente sintéticos. Não importamos registros antigos nem acessamos o MongoDB antigo.
2. Na raiz, crie seu arquivo local:

   ```sh
   cp .env.example .env
   chmod 600 .env
   node -e "for (let i=0;i<3;i++) console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Preencha as três variáveis SECRET com valores **distintos** gerados no terminal. Não coloque o arquivo ou as chaves em commits. O modo HTTP/cookie não seguro é permitido apenas para desenvolvimento em loopback via `SONGG_INSECURE_LOCAL=1`.

3. Abra quatro terminais na raiz (não é necessário instalar dependências do backend):

   ```sh
   npm run start:bus
   npm run start:student
   npm run start:school
   npm run start:query
   ```

4. Em outro terminal, instale as dependências do frontend conforme o lockfile existente:

   ```sh
   cd projeto_front
   npm ci
   cp .env.example .env.local
   npm start
   ```

   A lista funciona sem mapa. Para habilitá-lo, preencha `REACT_APP_GOOGLE_MAPS_KEY` com uma chave **nova destinada ao navegador**, com restrições de site/origem e APIs compatíveis no Google Cloud. Habilite Maps JavaScript API e Geocoding API quando necessário. A chave de browser é visível no bundle; variável de ambiente não torna essa chave secreta. Não use nela uma chave privada de serviço.

5. Acesse localhost:3000. Cadastre um aluno e faça login. Cadastre uma escola com informações comerciais fictícias. Para publicar após revisar endereço e conteúdo, o operador usa na raiz:

   ```sh
   node --env-file=.env Cadastro_Escola/index.js list-pending
   node --env-file=.env Cadastro_Escola/index.js approve UUID_DO_PROTOCOLO
   ```

   Essa ação exige acesso local autorizado à pasta de dados; não há rota HTTP pública de aprovação. A consulta usa o serviço de leitura que recebe os eventos do barramento. Após a entrega da mensagem, a lista atualiza automaticamente a cada 30 segundos com a página visível; também há um botão de atualização. Respostas idênticas não disparam uma nova geocodificação.

## Segurança implementada

| Antes | Revisão |
|---|---|
| Chaves e URI de banco no código | Remoção da versão revisada, configuração externa e plano de revogação |
| Login por download de todos os usuários | Login no servidor, scrypt com salt aleatório, respostas limitadas |
| Senhas e dados pessoais em barramento | Eventos com allowlist de campos; nenhum dado de autenticação no evento |
| Sem autenticação entre serviços | HMAC-SHA256 sobre método, rota, timestamp e bytes do corpo; segredos independentes por origem e entrega |
| Eventos em memória e erros ignorados | Outboxes e caixa de entrada persistentes, retries limitados com backoff e jitter, fila de falhas definitivas, reprocessamento local e deduplicação por ID |
| CORS aberto e rotas de listagem de alunos | Origem configurável, remoção de rotas de listagem e sessão HttpOnly, SameSite e Secure por padrão |
| Consultas duplicadas no mapa | Uma consulta de escolas à projeção; geocodificação via SDK após carregamento, atualização sem repetir geocodificação de lista idêntica, falhas isoladas, limite de 50 marcadores |
| Cadastro escola publicado sem validação | Validação de campos e revisão local antes de publicar |
| Dados excessivos nos cadastros | Coleta mínima: nome/e-mail/senha para aluno; nome/endereço comercial/CEP para escola |
| Dependências de servidor copiadas no Git | Serviços Node.js nativos, sem node_modules versionados |

O nome da escola e seu endereço comercial são intencionalmente públicos após revisão. A geolocalização do aluno é solicitada apenas por ação explícita; o site calcula distância aproximada em linha reta, sem enviar coordenadas ao backend. O Google Maps recebe os endereços comerciais para geocodificação e a posição usada para exibir o mapa, quando habilitado.

## Observabilidade e fila de falhas

Os serviços registram eventos em JSON Lines (`songg.audit.v1`) com metadados
limitados a contexto operacional, sem cabeçalhos, payloads, segredos ou dados
pessoais brutos. A fila preserva eventos após falhas definitivas. A inspeção e
o reprocessamento são exclusivamente locais, usando a pasta privada de dados.
Consulte o [guia Blue Team](docs/blue-team.md) para eventos, investigação,
reprocessamento e desenho de coleta SIEM.

## Testes

```sh
npm test
```

Testes requerem apenas Node 24; usam portas locais temporárias, bancos temporários e segredos gerados para o teste. Cobrem hash de senha e autenticação, privacidade, sessão e logout, validação de origem, HMAC ausente/adulterado/expirado, publisher incorreto, eventos conflitantes e repetidos, cadastro antes de o barramento estar disponível, persistência após reinício, falha e nova tentativa de entrega, aprovação de escola e projeção pública. Não enviam tráfego ao Maps nem ao Aranda.

Validação local anterior: 2 testes de backend (incluindo integração entre os quatro processos), 2 testes de frontend e build React aprovados após remover dependências Axios e MongoDB não utilizadas. O build ainda sinaliza avisos da pilha legada. O teste visual no navegador, a chamada real do Maps e a correção integral das dependências legadas ainda precisam ser realizados antes da produção. A auditoria npm de 15/12/2026 passou de 114 avisos (7 críticos, 35 altos) para 110 (6 críticos, 32 altos, 63 moderados, 9 baixos) após remover Axios e MongoDB. O pacote direto react-scripts continua sinalizado e a árvore legada exige migração/atualização e nova auditoria. Não use esta versão em produção antes disso.

Branch de evolução: testes de backend e frontend incluem migração da fila,
falhas transitórias/permanentes, recuperação local, isolamento de eventos de
alunos, redaction de auditoria e consulta com Maps simulado.
O workflow `SONGG | Security and integration CI` verifica testes e build, e
executa SCA como gate separado (falha em achados altos/críticos). Não faz
deploy nem usa chaves reais. Veja resultados de execução no GitHub Actions.

## Limitações e preparação para produção

- Serviços escutam somente em loopback. Para produção, use proxy TLS, configure origens HTTPS, não habilite modo local e não exponha `/eventos`, `/health` nem bancos. O frontend de produção usa caminhos relativos `/api/alunos`, `/api/escolas` e `/api/consulta` por padrão; o proxy autorizado deve retirar o prefixo.
- HMAC usa janela de 5 minutos e identificador persistente. O modelo é entrega pelo menos uma vez com consumidor idempotente, não exatamente uma vez. Um único worker por processo; não é uma fila distribuída.
- Escopo atual: criar eventos de aluno e escola; a consulta é uma projeção persistente de escolas aprovadas. A publicação exige revisão do operador porque o cadastro é público. A recuperação de senha não foi implementada: a tela antiga simulava a operação sem backend.
- Para implantação real: implementar verificação de e-mail, recuperação segura de senha, política de moderação, exclusão/retificação de dados, monitoramento, quotas duráveis e rate limit no proxy, limites/arquivamento de filas, reconciliação e operação supervisionada da fila de falhas; backups criptografados, separação dos segredos por serviço e revisão de permissões. Se o disco falhar ou ficar cheio, a entrega não pode ser garantida. Não há criptografia de banco em repouso implementada pela aplicação.
- A interface preserva o cadastro e consulta, mas elimina campos pessoais desnecessários e a senha não utilizada para escola. O fluxo de publicação agora é moderado; o login é de aluno, não um sistema de contas institucionais.
- Sem acesso ao ambiente real de Google, MongoDB, Aranda ou SIEM: apenas código e testes locais. O frontend React e suas dependências antigas ainda precisam de validação e atualização antes de produção.

## Referências e próximo projeto

- [Orientações de segurança do Google Maps Platform](https://developers.google.com/maps/api-security-best-practices?hl=pt-BR)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [Design de integração SIEM–Aranda (conceitual)](docs/siem-aranda.md)

Projeto original: [vídeo de apresentação](https://youtu.be/ek95QpJbJAU).
