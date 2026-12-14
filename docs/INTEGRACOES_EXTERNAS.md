# Integrações e configuração externa

| Integração | Estado | Configuração necessária |
|---|---|---|
| Email transacional / recuperação de palavra-passe | Não implementada | Escolher fornecedor SMTP/API, configurar credenciais e fluxos de recuperação |
| Stripe | Não implementada | Criar conta, definir planos/preços, chaves secretas, endpoint de webhook e validar assinaturas; pagamentos não são simulados |
| Armazenamento de ficheiros | Não implementado | Escolher storage privado com controlo de acesso, retenção e backups para fotografias/documentos |
| Base de dados gerida | SQLite local | Para multi-instância, migrar para PostgreSQL e serviço de sessões partilhado |
| Fabricantes / catálogo | Não integrado | Importar apenas ficheiros e referências autorizados e verificados pela empresa |
| Faturação certificada | Não integrada | Integrar software certificado adequado em Portugal; não emitir faturas fiscais nesta aplicação |

As credenciais devem ser geridas por secrets do alojamento e nunca versionadas no repositório.
