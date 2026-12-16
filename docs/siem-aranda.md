# Reutilização da arquitetura no SIEM / Aranda

Este documento é apenas um desenho técnico para discussão; não integra ou acessa sistemas da SONDA.

| SONGG | SIEM / ITSM |
|---|---|
| Evento EscolaCriada | IncidenteDetectado |
| Outbox e barramento | Gateway com fila persistente |
| HMAC e janela de tempo | Autenticação de webhook conforme suporte do SIEM |
| ID de evento e consumidor idempotente | Correlação entre alerta e chamado |
| Dead letter e reprocessamento por operador | Tratamento de falhas definitivas e recuperação controlada |
| Logs estruturados com ID opaco | Observabilidade da integração no SIEM |
| Projeção de escolas | Estado dos incidentes e referência ao Aranda |

1. Validar webhook e normalizar o alerta. Persistir ID, severidade e referência ao incidente, minimizando dados pessoais.
2. Aplicar política de triagem e deduplicação; abrir chamado via API REST apenas quando necessário.
3. Para ASMS v9, a documentação descreve POST /ASMSAPI/api/v9/item com token de integração. Os IDs de projeto, serviço, categoria, modelo e estado vêm do ambiente autorizado. Não assumir endpoint ou licença sem validar a versão.
4. Persistir relacionamento alerta/chamado. Sincronizar alterações por webhook do Aranda se disponível; evitar ciclos e eventos duplicados.
5. Tratar 429 e falhas transitórias com backoff, falhas permanentes em fila de revisão e auditoria. Em criação de chamado, testar falha ambígua (timeout após criação) e reconciliar pelo identificador externo antes de repetir para impedir duplicidade.

Referências: [criação de caso ASMS v9](https://docs.arandasoft.com/asms-api/pages/descripcion/creacion-caso.html), [regras e webhooks ASMS](https://docs.arandasoft.com/asms-admin/pt/pages/sd/Reglas.html).

A integração final depende de SIEM, versão ASMS, política e autorizações reais; não há tokens ou parâmetros internos neste repositório.

Veja a implementação de laboratório e hipóteses de detecção em [Blue Team](blue-team.md).
