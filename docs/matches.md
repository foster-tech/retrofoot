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

Carreiras sem calendário recebem amistosos contra até três clubes da mesma
divisão, com mando alternado. Quando a temporada tem competições cadastradas, o
avanço usa as partidas agendadas na rodada.

O avanço grava partidas, condição dos atletas, suspensões e progresso em uma
transação por carreira. Repetir a chave de idempotência retorna os resultados da
mesma rodada. Uma aba desatualizada recebe a rodada já salva ao tentar avançar.
