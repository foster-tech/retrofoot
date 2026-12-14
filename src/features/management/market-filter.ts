type PositionedPlayer = { position: string };

export function filterMarketPlayers<Player extends PositionedPlayer>(players: Player[], position: string) {
  return position ? players.filter((player) => player.position === position) : players;
}

export function marketPositionOptions(players: PositionedPlayer[]) {
  return [...new Set(players.map((player) => player.position))].sort((left, right) =>
    left.localeCompare(right, "pt-BR"),
  );
}
