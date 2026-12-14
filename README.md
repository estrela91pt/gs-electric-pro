# GS ELECTRIC PRO

Plataforma em desenvolvimento para gestão de empresas de instalações elétricas em Portugal. A aplicação atual fornece autenticação por empresa, gestão de clientes/obras/orçamentos/materiais e calculadoras gerais. **Não é ainda uma versão comercial completa nem substitui validação por técnico habilitado.**

## Requisitos

- Node.js 22 ou superior
- npm 10 ou superior

## Instalação e execução

```sh
npm install
cp .env.example .env
# Defina SESSION_SECRET com pelo menos 32 caracteres aleatórios
npm run dev
```

Abra <http://localhost:5173>. Os dados ficam numa base de dados SQLite local; o ficheiro predefinido é `data/gs-electric-pro.sqlite`. O primeiro registo cria a empresa e o utilizador administrador inicial dessa empresa.

## Comandos

```sh
npm run typecheck
npm test
npm run build
npm start
```

`npm start` serve a API e a versão estática compilada na porta `PORT` (predefinição 3001).

## Estado e limites conhecidos

- Implementados: registo e sessão autenticada, isolamento das entidades por empresa na API, dashboard, clientes, obras, orçamentos simples com IVA, materiais com importação/exportação CSV, calculadoras elétricas gerais, tema claro/escuro e impressão das tabelas através do navegador.
- Ainda não implementados: recuperação de palavra-passe e convite/gestão de equipa, RBAC, MFA, Stripe/subscrições, área administrativa global, editor de esquemas, documentos PDF estruturados, relatórios completos, sincronização/backups geridos, eliminação/exportação RGPD automatizada, testes E2E e auditoria de segurança independente.
- Os cálculos são auxiliares e não incluem tabelas regulamentares de capacidade de condução, correção, seleção de proteções ou regras de dimensionamento. Não use resultados como projeto certificado. Verifique normas e requisitos aplicáveis com profissional habilitado.
- Não estão incluídos dados, referências, preços ou fichas técnicas de fabricantes. O catálogo começa vazio e os registos são fornecidos pelo utilizador.
- Não existe faturação fiscal certificada. Orçamentos são documentos comerciais não fiscais.

## Configuração e segurança

Consulte `.env.example`. Em produção, use HTTPS, um `SESSION_SECRET` forte e único, armazenamento persistente protegido para a base de dados, backups cifrados e uma política de retenção documentada. A configuração atual usa SQLite e sessões locais; para escalar para várias instâncias será necessário migrar a base de dados e o armazenamento de sessões para serviços geridos.

Antes de disponibilizar comercialmente: rever os termos e política de privacidade com aconselhamento jurídico em Portugal, avaliar RGPD e contratos de subcontratação, validar requisitos regulamentares elétricos com fontes oficiais atuais, e executar testes de segurança e recuperação de backups. A integração de pagamentos requer conta Stripe, chaves e configuração/verificação de webhooks; não é ativada nem simula pagamentos.

## Arquitetura

- `src/`: interface React + TypeScript.
- `server/`: API Express, autenticação por cookie e persistência SQLite.
- `server/migrations/`: migrations SQL versionadas e transacionais.
- A API deriva sempre o `companyId` da sessão; clientes não podem escolher o tenant no pedido.

## Deploy

Compilar com `npm run build`, definir as variáveis de ambiente em `.env`/no ambiente do alojamento e executar `npm start`. O processo precisa de escrita no diretório da base de dados. Não use o servidor SQLite local em ambientes efémeros ou réplicas concorrentes. Configure proxy HTTPS, backups e monitorização antes de produção.
