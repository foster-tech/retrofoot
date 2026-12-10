# Publicação e recuperação

A homologação temporária roda no job **Database**. O job inicia o pacote
standalone em loopback e testa a aplicação com Chromium e um PostgreSQL
descartável restaurado. As credenciais do banco, da autenticação e do webhook são
exclusivas da execução. O evento Stripe é assinado localmente com a chave de
teste do job.

## Pacote de publicação

Use Node.js 24 e instale as dependências pelo lockfile antes de gerar o pacote.
O resultado inclui o servidor, as dependências rastreadas pelo Next.js e os
arquivos estáticos.

```bash
npm ci
npm run build:release
```

Identifique o pacote em `.next/standalone` pelo SHA do commit. Em um ambiente
com banco próprio, injete `DATABASE_URL`, `BETTER_AUTH_SECRET`,
`BETTER_AUTH_URL` e `BETTER_AUTH_TRUSTED_ORIGINS` no servidor. Configure as
variáveis opcionais do Stripe e do Resend no gerenciador de segredos do ambiente.
O valor de `BETTER_AUTH_URL` deve corresponder à origem pública da aplicação.
Execute a migração versionada antes de iniciar o servidor.

```bash
npm run db:migrate:deploy
npm run db:import:catalog
node .next/standalone/server.js
```

## Verificação e logs

Verifique `/api/health/live` para confirmar que o servidor responde e
`/api/health/ready` para confirmar a conexão com o banco. A prontidão retorna
HTTP 503 quando o banco está indisponível. A CI também abre a tela de login,
carrega um arquivo estático e executa os fluxos Free e Premium contra o
servidor do pacote. A falha de qualquer etapa reprova o job **Database** no
GitHub Actions.

Nos erros de requisição, o log estruturado registra evento, método, rota e tipo
da rota. A falha de prontidão registra apenas o serviço indisponível. Use esses
eventos e o status dos checks para investigar indisponibilidade.

As operações de escrita da carreira e o checkout compartilham o limite de 60
tentativas por conta a cada 60 segundos. As rotas de jogo aceitam JSON de até
16 KiB. O servidor valida sessão, origem, propriedade da carreira e o plano
exigido pela operação.

## Backup e rollback

O ensaio da CI usa `pg_dump` em formato customizado e restaura em um banco
separado. Compara as contagens de migrations, clubes do catálogo, carreiras e
partidas na origem e na cópia. A aplicação de homologação usa a cópia.

Para repetir a recuperação, forneça as URLs de origem e destino por variáveis
de ambiente. Use um destino novo e permita acesso ao arquivo de backup somente
ao operador responsável.

```bash
pg_dump --dbname="$DATABASE_URL" --format=custom --no-owner --no-privileges --file=retrofoot.dump
pg_restore --dbname="$RESTORE_DATABASE_URL" --exit-on-error --single-transaction --no-owner --no-privileges retrofoot.dump
```

1. Revise o status da prontidão e as contagens de dados no banco restaurado.
2. Para reverter a aplicação após uma migração compatível, inicie o pacote do
   commit anterior com a configuração do ambiente e rode os smoke tests antes
   de redirecionar o tráfego.
3. Se o esquema impedir a reversão da aplicação, restaure a cópia anterior à
   publicação em um banco separado e valide o pacote anterior contra a cópia.
   Confirme o ponto de recuperação antes de redirecionar o tráfego.

## Benchmark de temporadas

Prepare um PostgreSQL descartável com as migrations aplicadas e o catálogo
importado. Defina `BENCHMARK_DATABASE_URL` com a URL desse banco e execute
`npm run benchmark:seasons`.

O ensaio simula duas temporadas com 124 clubes e 3.128 partidas. Mede a mediana,
o p95 e o máximo do avanço de rodada. A meta observada no runner é p95 de até
1.500 ms por rodada. Os limites de crescimento e os invariantes de domínio são
verificados em cada execução. O ensaio confere a distribuição dos clubes pelas
divisões, o tamanho dos elencos, a conciliação dos saldos em centavos, o total
de partidas disputadas e a quantidade de lançamentos.
