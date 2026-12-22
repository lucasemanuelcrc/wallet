# Wallet: plano do back-end

Situação: **banco e regras implementados** (etapas 1 e 2 da seção 13), testados em um Postgres embutido (PGlite). Aplicado no projeto Supabase `wallet` (ponbzcfkbzulrzstpgbv, São Paulo). Login e telas ligadas; falta validar com um usuário real.

## 1. Arquitetura

- **Supabase** (PostgreSQL, autenticação e Row Level Security).
- As regras financeiras ficam **no banco**, em funções SQL chamadas pelo app. É o único lugar que grava: o app não insere nem altera lançamentos direto nas tabelas.
- Cada operação composta (compra parcelada, pagamento, transferência) é uma transação só: grava tudo ou nada.
- Cada gravação leva um identificador gerado no app, para que repetir o envio não duplique.
- RLS em todas as tabelas: cada usuário só vê e altera o que é seu.
- A chave de serviço do Supabase nunca vai para o app nem para o Git.

## 2. Princípios

- Dinheiro em centavos inteiros (`bigint`).
- Saldo, limite usado, total e estado de fatura são calculados, nunca digitados.
- Datas de compra são datas de calendário. "Hoje" é o de `America/Sao_Paulo`.
- Editar e excluir guardam a versão anterior (quem, quando, valor antigo).
- Registros com histórico são arquivados ou cancelados, não apagados.
- Nunca pedir nem guardar número, validade ou CVV de cartão.

## 3. Contas e cartões

- Todo cartão pertence a uma conta (obrigatório no banco).
- Sem conta, "Adicionar cartão" fica bloqueado, com a explicação.
- Depois da primeira conta, o Wallet oferece cadastrar um cartão. Pode ser feito depois.
- Cada cartão tem seu fechamento, vencimento e limite.
- Compra no débito é uma saída da conta; não há cadastro de cartão de débito.

## 4. Ciclo da fatura

- Compra antes da data de fechamento: fatura daquele ciclo. **No dia do fechamento ou depois: próxima.**
- Dia inexistente no mês vira o último dia do mês.
- Vencimento no mesmo mês se o dia for maior que o do fechamento; senão, no mês seguinte. Dias iguais não são aceitos.
- Cada fatura grava fechamento, vencimento original e **vencimento efetivo** (próximo dia útil, se cair em fim de semana ou feriado nacional).
- Mudar as datas do cartão vale só para faturas futuras.

Exemplo (fecha 15, vence 22): compra em 14/12 entra na fatura de dezembro; em 15/12, na de janeiro.

## 5. Compra registrada depois do fechamento

| Situação da fatura daquela data | O que acontece |
|---|---|
| Fechada, sem pagamento total | Entra nela, com aviso e confirmação, e fica marcada como correção |
| Paga | Entra na próxima, marcada como ajuste, com a data original |

Nenhuma fatura fechada muda sem aviso e registro no histórico.

## 6. Parcelas

- Uma compra, várias parcelas ligadas a ela, uma por fatura.
- A sobra de centavos vai na primeira: R$ 100,00 em 3x = 33,34 + 33,33 + 33,33.
- Cada parcela aparece como paga ou pendente, conforme a fatura dela. Enquanto a fatura está paga só em parte, as parcelas seguem pendentes.
- Cartão já em uso: informar valor em aberto e parcelas em andamento.

## 7. Estados da fatura

| Estado | Quando |
|---|---|
| Futura | Ciclo ainda não começou |
| Aberta | Recebendo compras |
| Fechada | Ciclo encerrado, nada pago, dentro do prazo |
| Paga parcialmente | Algum pagamento, resta saldo, dentro do prazo |
| Paga | Saldo zero ou a favor |
| Atrasada | Passou o vencimento efetivo e resta saldo |

## 8. Pagamentos

- Gera saída na conta escolhida pelo usuário. **Não é despesa**: a despesa é a compra.
- Pagamento parcial reduz o restante e fica no histórico.
- O restante continua como compromisso daquela fatura. Ele **só passa para outro ciclo quando o usuário registra** o que o banco cobrou (saldo levado ou parcelamento), sem contar de novo como despesa.
- Juros e encargos são lançados pelo usuário e contam como despesa. O Wallet não calcula.
- Pagamento a mais vira crédito na próxima fatura.

## 9. Estornos e cancelamentos

- O crédito fica ligado à compra original e entra na fatura aberta na data em que o estorno foi processado.
- A soma dos estornos não pode passar do valor da compra.
- Cancelar compra parcelada: remove as parcelas futuras e credita o que já foi faturado.

## 10. Limite

- Usado = tudo do cartão ainda não pago, incluindo parcelas futuras.
- Estourar o limite **não bloqueia**: registra, atualiza os valores e mostra um alerta.

## 11. Saldo e transferências

- Saldo da conta = saldo inicial + lançamentos até hoje. Lançamento futuro aparece como previsto.
- Faturas em aberto aparecem como compromissos, separadas do saldo.
- Transferência grava saída e entrada juntas e não é receita nem despesa.

## 12. Dados

`accounts`, `cards`, `invoices` (única por cartão e mês), `purchases`, `entries`, `payments`, `transfers`, `goals`, `category_limits`, `holidays`, `audit_log`. Usuários são os do Supabase Auth.

## 13. Ordem de implementação

1. Esquema, restrições e RLS.
2. Funções de ciclo, compra, parcelas, pagamento e estorno, **com testes** (dia do fechamento, virada de ano, fevereiro, ano bissexto, dia 31, feriados, centavos, pagamento parcial, isolamento entre usuários).
3. Login.
4. Ligar as telas: formulário de lançamento, tela de fatura, vínculo cartão-conta.
5. Revisão de segurança.
