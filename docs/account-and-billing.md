# Conta, carreiras e cobrança

## Autenticação

O RetroFoot usa Better Auth com e-mail e senha (mínimo de 10 caracteres),
sessões de 30 dias em cookie `httpOnly` e cache de cookie criptografado. O reset
expira em uma hora, é de uso único e revoga sessões anteriores. E-mails são
enviados pela API da Resend; chaves e URLs são configuradas somente por ambiente.

## Carreiras

- Free: o servidor sorteia uniformemente um clube do catálogo fictício da Série D;
- Premium: o servidor exige entitlement ativo e aceita qualquer clube A–D;
- a chave de criação torna retries idempotentes e o limite padrão é de 3 carreiras ativas por conta;
- a interface mostra o uso desse limite e permite excluir definitivamente uma carreira após confirmação explícita;
- cada avanço usa uma chave idempotente, incrementa a rodada e salva a versão;
- clube, temporada e rodada são listados sempre com filtro pelo usuário da sessão.

## Cobrança

O modelo é uma assinatura mensal Premium via Stripe Checkout. O valor é mantido
no Price imutável apontado por `STRIPE_PREMIUM_PRICE_ID`, evitando preço
hardcoded. O webhook é verificado com `STRIPE_WEBHOOK_SECRET` e cada evento é
processado uma vez. Somente pagamento confirmado ou assinatura ativa habilita o
Premium; falha, atraso ou cancelamento volta o entitlement para Free.

Alterar entitlement não modifica carreiras existentes: apenas novas carreiras
Premium dependem do estado atual. Nenhuma operação financeira ou configuração de
produção é executada pelos scripts do repositório.

Durante testes controlados, `PREMIUM_TEST_MODE=true` libera o mesmo seletor de
clubes A–D para qualquer usuário sem alterar seu entitlement. Nesse modo, a rota
de checkout fica bloqueada para evitar cobrança acidental. O valor padrão é
`false`; remover ou desativar o flag restaura integralmente a exigência de
assinatura.

## Configuração

Copie `.env.example`, gere `BETTER_AUTH_SECRET` com `openssl rand -base64 32` e
configure banco, URL pública, remetente, Resend e Stripe fora do versionamento.
Cadastre no Stripe o webhook `POST /api/billing/webhook` e os eventos
`checkout.session.completed`, `customer.subscription.updated` e
`customer.subscription.deleted`.
