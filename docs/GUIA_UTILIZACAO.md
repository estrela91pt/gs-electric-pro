# Guia de utilização — versão de desenvolvimento

## Criar o espaço da empresa

1. Abra a aplicação e escolha **Criar espaço**.
2. Introduza o nome da empresa, nome do utilizador, email e uma palavra-passe com pelo menos 12 caracteres.
3. O primeiro utilizador é criado como administrador inicial. A gestão de equipa e permissões ainda não está disponível.

## Clientes e obras

- Registe clientes com nome, NIF, email, telefone e morada.
- Crie obras e associe um cliente; altere o estado diretamente na tabela.
- Pesquise pelo campo no topo da página.
- Os dados são guardados no servidor e associados à empresa autenticada.

## Orçamentos

- Crie propostas com cliente opcional, uma linha de descrição, valor e taxa de IVA.
- Atualize o estado da proposta na tabela.
- Use **Imprimir** para imprimir a listagem atual pelo navegador; a aplicação não gera ainda um PDF comercial individual formatado.
- Confirme a taxa de IVA aplicável. O orçamento não é uma fatura fiscal e não tem certificação fiscal.

## Materiais

- Adicione materiais manualmente ou importe CSV UTF-8.
- A coluna `nome` é obrigatória. `categoria`, `marca`, `referencia`, `unidade` e `preco` são opcionais.
- Os preços são valores introduzidos pela empresa; o catálogo não consulta fabricantes.
- Exporte o catálogo atual para CSV.

## Calculadoras

Escolha a calculadora, introduza os valores e confirme unidades. A ferramenta não dimensiona cabos, proteções ou instalações segundo normas; valide qualquer resultado com profissional habilitado.

## Sessão e tema

O botão de perfil termina a sessão. O botão de tema alterna entre tema escuro e claro e guarda a preferência neste navegador.

## Limitações da versão

Não há recuperação de palavra-passe, gestão de equipa, histórico de alterações, editor de esquemas, gestão de fotografias, subscrições, pagamentos, integração fiscal ou eliminação/exportação RGPD automatizada. Consulte o README para o inventário de limites atualizado.
