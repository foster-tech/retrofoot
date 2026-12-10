# Partidas e rodadas

**Carreiras → Jogar rodada** abre a última rodada salva. O modo narrado exibe os
eventos conforme o relógio avança, com pausa e velocidade ajustável. O modo rápido
mostra imediatamente o mesmo resultado. É possível rever a narração depois de
recarregar a página.

O motor simula 90 minutos. Atributos, condição física, moral, tática, mando de
campo e seed governam as oportunidades e os gols. A sequência registra cartões,
lesões e substituições. A competição pode informar `maxSubstitutions` nas regras,
com cinco substituições por time como padrão. Uma expulsão suspende o atleta por
uma rodada. Lesões duram uma ou duas rodadas.

A IA escolhe entre as formações suportadas de acordo com o elenco disponível e
a força do adversário. Na equipe do treinador, atletas disponíveis da escalação
salva têm prioridade e as vagas são preenchidas por posição. Uma equipe com
poucos atletas disponíveis pode começar com vagas em campo.

Ao iniciar uma carreira com o catálogo completo, o jogo gera o calendário das
Séries A–D e da Copa. Nas carreiras que já tinham amistosos, o calendário começa
na rodada seguinte e preserva os resultados anteriores. O modo de amistosos
continua disponível quando a temporada tem um catálogo incompleto.

Em dias sem partida para um clube, seus atletas recuperam condição física e o
contador de lesão diminui. Uma suspensão é cumprida na próxima partida do clube.

O avanço grava partidas, condição dos atletas, suspensões e progresso em uma
transação por carreira. Repetir a chave de idempotência retorna os resultados da
mesma rodada. Uma aba desatualizada recebe a rodada já salva ao tentar avançar.
