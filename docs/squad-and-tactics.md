# Elenco e gestão tática

Cada carreira começa com 18 atletas fictícios persistidos no save. A tela de
elenco permite filtrar por posição, ordenar por nome ou força e consultar idade,
força, potencial, condição, moral e disponibilidade.

As formações suportadas são 4-4-2, 4-3-3, 4-2-3-1, 3-5-2, 3-4-3 e 5-3-2. O
servidor exige 11 titulares únicos, reservas sem duplicação, distribuição
posicional compatível e atletas disponíveis. Formação, estilo, pressing e tempo
ficam em `Tactic`; o motor transforma as instruções em modificadores de ataque,
defesa e fadiga. Durante a partida, o técnico pode alterar a formação no modal de
ajustes depois de organizar os jogadores necessários por meio das substituições.

O indicador **Fôlego** exibido durante uma partida representa a energia atual do
atleta naquele jogo. Ele começa na condição física registrada no elenco e diminui
com os minutos em campo; pressão e ritmo altos aceleram a queda. Reservas ainda
não utilizados mantêm como Fôlego a condição com que chegaram ao banco.

Treinos físicos, de moral ou balanceados limitam os atributos entre 0 e 100. Ao
avançar uma rodada, condição se recupera e contadores de lesão/suspensão caem;
quando chegam a zero o atleta volta a ficar disponível.
