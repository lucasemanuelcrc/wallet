# Wallet

Organização financeira pessoal: contas, cartões, faturas e planejamento em um só lugar.

**[Abrir o Wallet](https://wallet-phi-ivory.vercel.app)**

O Wallet é um produto Prumo, um ecossistema para o dia a dia. A mesma conta vale no [Stash](https://github.com/lucasemanuelcrc/stash).

## O que faz

- **Início:** saldo geral, últimos lançamentos, gastos por categoria, metas e cobranças chegando.
- **Extrato:** receitas e despesas, com edição e histórico das alterações.
- **Contas e cartões:** saldos, faturas e compras parceladas.
- **Planejamento:** orçamento do mês, limites por categoria, metas, custos fixos e assinaturas mensais ou anuais.
- **Conta:** categorias próprias, foto de perfil, troca e recuperação de senha.
- Pode ser instalado no celular como aplicativo.

## Tecnologias

React 19, TypeScript, Vite e [Supabase](https://supabase.com) (autenticação, Postgres e armazenamento), publicado na Vercel.

## Segurança

- Cada pessoa só acessa os próprios dados, com Row Level Security no banco.
- Limite de registros por usuário, aplicado no banco.
- Cabeçalhos de segurança, incluindo Content Security Policy.
- Captcha opcional (Cloudflare Turnstile) nas telas de acesso.

Valores em dinheiro são guardados em centavos inteiros, e o dia segue o fuso de São Paulo.

## Como rodar

É preciso ter o Node.js 22.18 ou mais novo e um projeto no Supabase.

1. Instale as dependências:

   ```bash
   git clone https://github.com/lucasemanuelcrc/wallet.git
   cd wallet
   npm install
   ```

2. No editor SQL do Supabase, execute os arquivos de [`supabase/migrations`](supabase/migrations) na ordem dos nomes.

3. Copie `.env.example` para `.env.local` e preencha:

   | Variável | Valor |
   |---|---|
   | `VITE_SUPABASE_URL` | URL do projeto |
   | `VITE_SUPABASE_KEY` | chave *publishable* (nunca a secreta) |
   | `VITE_TURNSTILE_SITE_KEY` | opcional, chave pública do Turnstile |

4. Inicie:

   ```bash
   npm run dev
   ```

O modelo do e-mail de recuperação de senha está em [`supabase/templates`](supabase/templates).

## Comandos

| Comando | Para quê |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm test` | testes, incluindo os do banco |
| `npm run lint` | análise do código |
| `npm run build` | checagem de tipos e versão de produção |
| `npm run preview` | testa a versão de produção com os cabeçalhos da Vercel |

## Créditos

Ícones [Solar](https://www.figma.com/community/file/1166831539721848736), de 480 Design, sob a licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
