# Integração contínua

O workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) roda em
todo pull request para `main` e em cada atualização de `main`. Execuções mais
antigas da mesma referência são canceladas para evitar consumo desnecessário.

## Checks obrigatórios

O workflow possui três jobs independentes:

- **Quality**: instala pelo lockfile e executa lint, typecheck, testes unitários
  e build com `npm run verify`;
- **Database**: sobe um PostgreSQL 17 descartável, aplica todas as migrations,
  executa o seed e a importação do catálogo e roda os testes de integração;
- **Dependency audit**: analisa apenas dependências de produção e falha em
  vulnerabilidades de severidade `critical`.

Nenhum comando usa `continue-on-error`. Um comando com código de saída diferente
de zero encerra o job e impede que o check seja aprovado.

## Execução local

Use a mesma versão principal do Node.js configurada no workflow (Node.js 24) e
instale as dependências de forma reproduzível:

```bash
npm ci
npm run verify
npm run audit:dependencies
```

Para reproduzir o job de banco, disponibilize um PostgreSQL 17 vazio e defina
`DATABASE_URL`. O banco deve ser descartável, pois o comando aplica migrations,
seed e o catálogo:

```bash
export DATABASE_URL='postgresql://retrofoot:retrofoot@localhost:5432/retrofoot_ci'
npm run ci:database
```

As credenciais acima são apenas um exemplo local para um banco descartável.
Credenciais reais não devem ser adicionadas ao repositório, ao workflow ou aos
logs. O CI usa somente credenciais efêmeras do service container e não requer
GitHub Actions secrets.

## Análise de dependências

O comando `npm run audit:dependencies` bloqueia vulnerabilidades `critical` e
ainda exibe vulnerabilidades de severidade menor para revisão. Em 10 de dezembro
de 2026, o lockfile contém o advisory `GHSA-7589-6fvf-x4pw`, de severidade
`high`, herdado por Prisma de `effect`, sem correção publicada. A equipe deve
revisar o relatório em cada PR e elevar o nível de bloqueio quando uma versão
corrigida estiver disponível.

## Proteção da branch `main`

Depois que o primeiro workflow terminar no GitHub, configure uma ruleset ou
branch protection para `main` com:

1. pull request obrigatório antes do merge;
2. pelo menos uma aprovação humana;
3. aprovação revogada quando novos commits forem enviados;
4. branch atualizada antes do merge;
5. checks obrigatórios `Quality`, `Database` e `Dependency audit`;
6. conversas do PR resolvidas;
7. force push e exclusão da branch desabilitados;
8. nenhuma permissão de bypass para contribuidores comuns.

A configuração da proteção é uma operação administrativa e não é realizada
automaticamente por este repositório. Nunca desabilite ou ignore checks para
concluir um merge.
