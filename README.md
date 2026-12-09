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
npm run build
```

O atalho abaixo executa todas as verificações obrigatórias desta fundação:

```bash
npm run verify
```

## Arquitetura

O código de aplicação fica em `src`:

- `src/app`: rotas, layouts e composição da interface Next.js;
- `src/components`: componentes visuais compartilhados;
- `src/features`: casos de uso organizados por funcionalidade;
- `src/domain`: regras de negócio puras e independentes de framework;
- `src/infrastructure`: adaptadores de banco, APIs e serviços externos.

O futuro motor de partidas pertence a `src/domain/simulation`. Essa área não pode importar React, Next.js, componentes ou rotas. O ESLint protege essa fronteira automaticamente.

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
