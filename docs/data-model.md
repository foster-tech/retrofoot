# Modelo de dados

## Escopo

O catálogo global contém apenas identidades reutilizáveis de clubes. Ao criar uma carreira, `GameClub` registra o estado daquele clube no save. Jogadores, temporadas, competições e partidas usam `gameId` em suas chaves relacionais para impedir associações entre carreiras.

O seed contém somente nomes e dados fictícios para desenvolvimento e testes; não representa clubes ou atletas oficiais.

## Agregados principais

- `User`: proprietário das carreiras e estado de entitlement;
- `Session`, `Account` e `Verification`: autenticação, sessão e recuperação;
- `Game`: save, clube administrado, versão, raiz de isolamento do usuário e estado temporário `liveRound` de uma partida narrada;
- `GameCommand`: chave de idempotência, rodada resultante e IDs das partidas simuladas;
- `BillingEvent`: idempotência dos webhooks de cobrança;
- `Club`: identidade do catálogo importado;
- `ClubSeason`: divisão, ranking e versão do catálogo por ano-base;
- `GameClub`: estado mutável do clube dentro de uma carreira, incluindo saldo e capacidade do estádio;
- `Player`: atleta pertencente a um único clube e carreira;
- `Season`: temporada numerada e única por carreira;
- `Competition`: competição versionada com divisão e desfecho registrados na temporada;
- `CompetitionClub`: participantes de uma competição;
- `Fixture`: partida com fase, grupo ou chave, placar, seed, versão do motor, eventos, estatísticas (incluindo o goleiro titular), público, receita de bilheteria e desempate;
- `Tactic`: formação, titulares, reservas e instruções persistidas por carreira.

## Integridade

Chaves estrangeiras compostas com `gameId` garantem que atleta, participante e partida não apontem para registros de outro save. A migration adiciona checks para atributos, valores financeiros, placares e clubes distintos em uma partida.

Excluir um usuário remove suas carreiras e dados dependentes. Excluir um clube do catálogo é bloqueado enquanto houver uma carreira que o referencie.
Excluir uma carreira exige correspondência entre o save e o usuário autenticado e remove seus dados dependentes por cascata.

Jogadores mantêm status, rodadas de lesão/suspensão, condição e moral dentro da
própria carreira. Checks no banco impedem valores fora das faixas válidas.

## Valores monetários

Orçamento e salário são armazenados como inteiros em centavos (`BIGINT`). A aplicação nunca deve usar ponto flutuante para valores financeiros.

## Evolução

Mudanças de schema entram somente por migrations versionadas. Migrations destrutivas, resets e operações em produção exigem aprovação humana, plano de backup e rollback.
