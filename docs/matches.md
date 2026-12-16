# Partidas e rodadas

**Carreiras → Jogar rodada** abre a última rodada salva. No modo narrado, a
partida do treinador é calculada progressivamente no servidor: o relógio, os
eventos e as decisões são persistidos a cada avanço. Recarregar a página recupera
o minuto corrente em pausa, sem concluir a partida. As velocidades vão de 0,25×
a 4× e a execução começa em 0,5×. Em todas elas, o relógio é animado minuto a
minuto; velocidades maiores reduzem o intervalo entre os minutos sem saltar a
numeração. Os avanços continuam agrupados no servidor para respeitar o limite de
gravações, sem colocar os controles visuais em estado de carregamento. O modo
rápido continua calculando e mostrando o resultado completo imediatamente; uma
partida encerrada pode ser revista.

Durante a narração, a tela acompanha simultaneamente os jogos da competição do
clube comandado. O jogo do treinador fica destacado e qualquer placar abre os
detalhes da partida. Os eventos aparecem do mais recente para o mais antigo, com
identificação visual para gols, cartões e lesões. Os detalhes da partida
selecionada ficam antes da lista; cada linha da rodada mantém à direita o último
lance ocorrido naquele jogo. O relógio da rodada fica centralizado e destacado.
Os detalhes também informam os ingressos vendidos e a receita de bilheteria
registrada para o clube mandante. Com o som ligado, gols e pênaltis convertidos
do clube treinado recebem um tom curto, enquanto uma expulsão do próprio time
recebe dois apitos. Os efeitos são sintetizados localmente pelo navegador,
tocam apenas uma vez por evento e podem ser desligados nos controles da partida.
O áudio é liberado pela interação que inicia ou retoma a partida, inclusive em
navegadores móveis. Se o navegador bloquear essa ativação, o controle muda para
**Som: reativar** e o evento só é marcado como ouvido depois que o efeito for
realmente agendado.
As estatísticas mostram finalizações, chutes no alvo e uma barra bicolor de
posse de bola com o percentual de cada clube. Durante a narração, esses números
começam em 50%–50% e acompanham minuto a minuto o período já exibido, sem
antecipar o lote calculado pelo servidor. Jogos antigos, simulados antes do
registro de posse, continuam disponíveis com uma indicação de que esse dado não
foi registrado.

O nome de qualquer clube adversário nos detalhes da partida abre uma consulta
somente leitura com divisão, estádio, reputação e elenco completo. A lista usa
os mesmos atributos exibidos no elenco do treinador — posição, idade, força,
potencial, condição, moral e disponibilidade — sem oferecer escalação, treino ou
outra ação de alteração.

A simulação pausa antes do segundo tempo, da cobrança de um pênalti do time do
treinador e após expulsões ou lesões relevantes. O resultado do pênalti só é
calculado depois da escolha de um atleta em campo. Também é possível pausar em
qualquer minuto. No intervalo, ajustes são opcionais: **Continuar partida**
retoma diretamente o segundo tempo. A interface só reinicia o relógio depois de
a retomada ser confirmada e a requisição anterior ser liberada, evitando que o
primeiro avanço do segundo tempo seja descartado por uma atualização concorrente.
A pausa salva no servidor é a referência
para os controles da tela, inclusive quando outra atualização alterou o minuto.
Expulsões e lesões ocorridas aos 90 minutos são registradas, mas não criam uma
pausa depois do apito final. Um pênalti aos 90 minutos ainda aguarda a escolha
do cobrador e encerra a rodada imediatamente após a cobrança. Partidas antigas
salvas com uma pausa terminal de expulsão ou lesão são finalizadas ao reabrir a
tela, com uma ação manual de encerramento disponível como alternativa.
Substituições e instruções táticas são aplicadas à partida em
curso por um modal na própria tela. A substituição mostra listas separadas de
jogadores em campo e reservas, com posição, força e **Fôlego**, e exige a seleção
visual de quem sai e quem entra; em uma lesão, o jogador que sai já vem
identificado. O Fôlego parte da condição física do atleta e cai conforme os
minutos disputados e a intensidade das instruções. O treinador também pode
trocar a formação durante a pausa, desde que a distribuição dos atletas em campo
seja compatível; após expulsões, a validação aceita a equipe reduzida. Uma lesão
exige reposição quando ainda há reserva e substituição disponível. O botão de
iniciar a rodada seguinte fica oculto enquanto houver uma partida em andamento,
e **Continuar partida** é a ação principal nas pausas.

O motor simula 90 minutos. Atributos, condição física, moral, tática, mando de
campo e seed governam as oportunidades e os gols. A posse é calculada a cada
minuto a partir da força por setor, quantidade de jogadores em campo, pressão,
ritmo e desgaste. Ela modifica a chance de criar uma finalização, mas não a
precisão nem a conversão do chute. O contra-ataque compensa parte da menor posse
com maior capacidade de criar em transições. A sequência registra cartões,
lesões, pênaltis e substituições. A competição pode informar
`maxSubstitutions` nas regras, com cinco substituições por time como padrão. Uma
expulsão suspende o atleta por uma rodada. Lesões duram uma ou duas rodadas.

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

O estado narrado fica em `Game.liveRound` até o apito final. Somente então o
avanço grava partidas, finanças, condição dos atletas, suspensões e progresso em
uma transação por carreira e limpa o estado temporário. Repetir a chave de
idempotência retorna a mesma rodada. Uma aba desatualizada recupera a partida
ativa ou a rodada já salva ao tentar avançar.
