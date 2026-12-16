# Segurança e remediação de credenciais

O repositório público continha uma chave de Google Maps e strings de conexão com credenciais de MongoDB. Esta revisão retira os valores dos arquivos ativos e desativa a conexão direta ao banco a partir do frontend.

**A remoção em um novo commit não revoga credenciais nem as apaga da história do Git. A branch main original e o histórico anterior podem continuar expondo os valores. Considere as credenciais comprometidas até confirmar sua revogação.**

Ações para o proprietário (não realizadas por esta revisão):

1. No projeto Google Cloud, identificar as credenciais antigas, verificar uso/cobranças, desabilitar ou rotacionar as chaves expostas e configurar restrições de origem e API nas substitutas. Não colocar chave privada de serviço no navegador.
2. No provedor MongoDB, revogar/rotacionar o usuário e a senha antigos, revisar permissões e acesso de rede e consultar logs de acesso. Não tentar conectar com a URI antiga em nenhum teste.
3. Revisar outras credenciais, forks, caches, releases e histórico. Se necessário, planejar a remoção do histórico Git com todos os colaboradores somente após revogação e backup, evitando sobrescrever trabalho. A história não foi reescrita.
4. Ativar monitoramento e secret scanning/push protection, se disponíveis; nunca subir `.env`, banco, logs ou dados reais.
5. Se houver suspeita de dados pessoais expostos, alertar a equipe de segurança e avaliar o impacto com os responsáveis. Não copiar os registros para um repositório de teste.

## Modelo de ameaças do laboratório

- Login compara o hash apenas no servidor. Hash scrypt com salt aleatório, sessão opaca (token aleatório armazenado como hash), cookie HttpOnly, SameSite=Strict e Secure por padrão.
- Eventos aceitos somente após validar assinatura e timestamp, formato e campos por origem. Rotas internas não são publicadas pelo proxy; HMAC não criptografa o payload, que trafega em loopback no laboratório.
- Dados e filas persistem em diretório privado; não há dados reais no conjunto de testes. Logs de erro e auditoria usam campos permitidos e não incluem segredos, conteúdo bruto ou dados pessoais de alunos. A fila de falhas definitivas mantém mensagens no banco privado e só permite reprocessamento por operador local autorizado. A projeção não recebe eventos de alunos.
- Limitação de requisições é local ao processo, não proteção distribuída contra abuso. A revisão não é uma auditoria de segurança independente, não garante ausência de vulnerabilidades e não substitui hardening, SAST/SCA, teste de intrusão autorizado ou homologação.

O workflow CI executa testes/build e uma auditoria de dependências com falha em achados altos/críticos. Não há deploy, nem validação de produção. Consulte [o guia do laboratório Blue Team](docs/blue-team.md).
