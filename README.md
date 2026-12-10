# RetroFoot

Simulador web single-player de gestão de futebol, inspirado no ritmo dos clássicos dos anos 1990 e construído com identidade própria.

## Stack inicial

- Next.js 16 com App Router
- React 19
- TypeScript em modo estrito
- ESLint com as regras recomendadas pelo Next.js
- npm e lockfile versionado

## Requisitos

- Node.js 20.9 ou superior
- npm 11 ou superior

## Execução local

```bash
npm ci
npm run dev
```

A aplicação fica disponível em `http://localhost:3000`.

## Validação

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

O atalho abaixo executa lint, typecheck, testes unitários e build:

```bash
npm run verify
```

A integração contínua também valida as migrations e os testes de banco em um
PostgreSQL descartável, além de analisar vulnerabilidades das dependências. Os
jobs, comandos locais equivalentes e a proteção recomendada para `main` estão
documentados em [docs/ci.md](docs/ci.md).

## Arquitetura

O código de aplicação fica em `src`:

- `src/app`: rotas, layouts e composição da interface Next.js;
- `src/components`: componentes visuais compartilhados;
- `src/features`: casos de uso organizados por funcionalidade;
- `src/domain`: regras de negócio puras e independentes de framework;
- `src/infrastructure`: adaptadores de banco, APIs e serviços externos.

O motor de partidas fica em `src/domain/simulation`. O ESLint impede que essa área importe React, Next.js, componentes ou rotas.

Detalhes e regras de dependência estão em [docs/architecture.md](docs/architecture.md).

## Fluxo de contribuição

Cada mudança deve corresponder a uma issue aprovada no Linear.

1. Atualize a issue para `In Progress`.
2. Crie uma branch usando o nome sugerido pelo Linear.
3. Implemente somente o escopo e os critérios de aceitação da issue.
4. Execute `npm run verify` e os testes relevantes.
5. Use Conventional Commits com o identificador da issue, por exemplo: `feat(FOS-13): initialize application foundation`.
6. Faça push da branch e abra um pull request para `main`.
7. Vincule o PR à issue e mova-a para `In Review`.

Nunca faça push direto em `main`, force push, bypass de CI ou commit de segredos.

## Variáveis de ambiente

Arquivos `.env*` são ignorados pelo Git. Quando uma variável for introduzida, documente-a em `.env.example` sem valores secretos.

Copie o exemplo para desenvolvimento local e substitua os valores conforme o seu ambiente:

```bash
cp .env.example .env
```

## Banco de dados

O projeto usa PostgreSQL e Prisma. O modelo mantém o catálogo de clubes separado dos dados de cada carreira; jogadores, clubes da carreira, temporadas, competições e partidas são sempre vinculados ao mesmo save por chaves compostas.

```bash
npm run db:generate
npm run db:migrate:dev -- --name nome_da_migration
npm run db:seed
npm run db:import:catalog
```

Em ambientes publicados, aplique somente migrations versionadas:

```bash
npm run db:migrate:deploy
```

Os testes de integração exigem um PostgreSQL descartável configurado por `DATABASE_URL`:

```bash
npm run test:db
```

Nunca execute reset, rollback manual ou migration destrutiva sem aprovação humana e backup adequado.

## Dataset do jogo

O ano-base inicial é 2027. O catálogo contém 124 clubes fictícios e regras próprias, explicitamente não oficiais, para as quatro divisões e a copa. Origem, licença e limites de uso estão documentados em [docs/dataset.md](docs/dataset.md).

## Conta, carreiras e Premium

Cadastro, sessão, recuperação de senha, criação de carreiras Free/Premium,
autosave por rodada e cobrança estão descritos em
[docs/account-and-billing.md](docs/account-and-billing.md).

## Elenco e tática

Elenco, escalação, formações, instruções, condição, moral e treino estão
documentados em [docs/squad-and-tactics.md](docs/squad-and-tactics.md).

## Partidas

Em **Carreiras → Jogar rodada**, escolha narração ou simulação rápida. O placar e
os eventos são salvos e podem ser vistos ao reabrir a tela. Confira as regras em
[docs/matches.md](docs/matches.md).

## Competições

Em **Carreiras → Competições**, consulte o calendário, a classificação das Séries
A–D, as chaves da Copa e o histórico por temporada. Veja os formatos e critérios
de acesso e rebaixamento em [docs/competitions.md](docs/competitions.md).

## Gestão do clube

Em **Carreiras → Gestão do clube**, acompanhe o extrato, negocie jogadores,
renove contratos e consulte propostas ao treinador. Confira as janelas e os
critérios em [docs/club-management.md](docs/club-management.md).

## Painel do treinador

Em **Carreiras → Abrir carreira**, veja o próximo jogo, a classificação, o saldo
e as notícias da própria carreira. A navegação dá acesso às partidas, ao elenco,
às competições e à gestão do clube. Veja as referências da interface em
[docs/interface.md](docs/interface.md).
