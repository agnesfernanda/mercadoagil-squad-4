const formatadorReais = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function fracaoDecimal(valor) {
  const [mantissa, expoente = '0'] = String(valor).split('e');
  const [parteInteira, parteDecimal = ''] = mantissa.split('.');
  const escala = parteDecimal.length - Number(expoente);
  const inteiro = BigInt(parteInteira + parteDecimal);
  return escala < 0
    ? { numerador: inteiro * 10n ** BigInt(-escala), divisor: 1n }
    : { numerador: inteiro, divisor: 10n ** BigInt(escala) };
}

// Conserva a regra de Math.round nos empates, inclusive para valores negativos.
export function arredondarFracao(numerador, divisor) {
  const quociente = numerador / divisor;
  const dobroDoResto = (numerador % divisor) * 2n;
  if (dobroDoResto >= divisor) return quociente + 1n;
  if (dobroDoResto < -divisor) return quociente - 1n;
  return quociente;
}

export function paraCentavos(valor) {
  const decimal = typeof valor === 'string' && /^-?\d+(?:\.\d+)?$/.test(valor);
  if (!decimal && !Number.isFinite(valor)) {
    return typeof valor === 'number' ? valor : NaN;
  }
  const { numerador, divisor } = fracaoDecimal(valor);
  return Number(arredondarFracao(numerador * 100n, divisor));
}

export const arredondarDinheiro = (valor) => paraCentavos(valor) / 100;

export const formatarReais = (valor) =>
  formatadorReais.format(arredondarDinheiro(valor)).replace(/\u00a0/g, ' ');
