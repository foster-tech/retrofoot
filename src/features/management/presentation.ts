const reais = new Intl.NumberFormat("pt-BR");

export const managementMessages: Record<string, string> = {
  saved: "Alteração salva.", declined: "Proposta recusada pelo clube ou pelo atleta.",
  unavailable: "Clube, atleta ou proposta indisponível.", window: "A janela de transferências está fechada.",
  budget: "Saldo insuficiente para a proposta e a folha da próxima rodada.",
  squad: "A negociação deixaria um elenco fora dos limites de inscrição.",
  invalid: "Confira valor, salário e prazo. Uma renovação deve estender o contrato.",
  stale: "A carreira avançou ou a proposta expirou. Confira a tela atualizada.",
  stadiumBudget: "Saldo insuficiente para realizar a ampliação do estádio.",
  stadiumLimit: "O estádio já atingiu a capacidade máxima disponível.",
  limit: "O limite de alterações por minuto foi atingido. Aguarde um minuto e tente novamente.",
};

export function formatGameMoney(cents: bigint) {
  const amount = cents < 0n ? -cents : cents;
  return `${cents < 0n ? "−" : ""}R$ ${reais.format(amount / 100n)},${String(amount % 100n).padStart(2, "0")}`;
}

export function moneyInputValue(cents: bigint) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}
