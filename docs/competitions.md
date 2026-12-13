# Competições e temporadas

O calendário usa o [regulamento fictício do RetroFoot](dataset.md) na versão
`retrofoot-2027.1`. As ligas jogam nas mesmas rodadas e a Copa tem datas próprias,
totalizando 48 rodadas. Uma carreira que já disputou amistosos inicia o calendário
na rodada seguinte. A tela **Competições** permite consultar cada divisão, fase,
rodada e temporada.

| Competição | Formato e vagas |
| --- | --- |
| Série A | 20 clubes em turno e returno. Os quatro últimos caem. |
| Série B | 20 clubes em turno e returno. Os quatro primeiros sobem e os quatro últimos caem. |
| Série C | 20 clubes em turno único. Os oito primeiros disputam dois grupos de acesso em turno e returno. Os dois melhores de cada grupo sobem e os líderes disputam a final em ida e volta. Os quatro últimos da primeira fase caem. |
| Série D | 64 clubes distribuídos em oito grupos pela posição de entrada. Os quatro melhores de cada grupo avançam ao mata-mata em ida e volta. Os quatro semifinalistas sobem. Os quatro piores últimos colocados saem da divisão. |

As tabelas usam pontos, vitórias, saldo, gols marcados, pontos nos confrontos
entre os empatados, disciplina e sorteio por seed, nessa ordem. Um amarelo vale
uma penalidade de disciplina e uma expulsão vale três. Para comparar últimos
colocados de grupos distintos, o confronto direto é neutro. Os grupos recebem
clubes em serpentina e o primeiro mata-mata da Série D cruza grupos diferentes.

A Copa recebe 20 clubes da Série A, 20 da B, 16 da C e oito da D. As oito vagas
da D representam classificações externas e são preenchidas pelo ranking de
entrada da própria divisão. O sorteio usa dois potes e uma seed por temporada.
As duas primeiras fases são de jogo único. As quatro seguintes têm ida e volta,
placar agregado e, em caso de empate, prorrogação e pênaltis se necessário. As
fases iniciais da Copa e os mata-matas das ligas vão direto aos pênaltis em caso
de empate. O placar da prorrogação e os pênaltis aparecem junto ao resultado.

No fim das competições, os títulos e as movimentações ficam no histórico e o
próximo calendário é gerado. A Série D recebe primeiro clubes que ficaram fora
do calendário anterior; as vagas restantes são preenchidas por clubes fictícios
regionais. Um clube que sai da Série D espera pelo menos uma temporada para
retornar. Se o clube do treinador sair da divisão, ele assume o primeiro clube
que ingressar na Série D. Elencos e resultados das temporadas anteriores continuam
vinculados ao save.

## Premiações individuais

A aba **Premiações** mostra a artilharia e os goleiros menos vazados da
competição e temporada selecionadas. Gols são contados pelos eventos salvos das
partidas. Para os goleiros, a classificação usa a menor média de gols sofridos
e exige ao menos metade do maior número de jogos disputados por um clube naquela
competição. Partidas antigas sem o goleiro titular nas estatísticas usam o
goleiro de maior força do clube como fallback.

O artilheiro e o goleiro menos vazado rendem R$ 500.000 ao clube representado
quando a competição termina. Em empates, gols ou média vêm primeiro; depois são
usados nome e identificador do atleta para um resultado determinístico. Cada
prêmio possui uma chave contábil única e não pode ser pago duas vezes.
