// Sorteio dos dados do site (ficha, testes de perícia e rolador de dados).
//
// Usa o gerador criptográfico do navegador (crypto.getRandomValues) e descarta os valores que
// sobram da divisão (rejection sampling): assim todas as faces têm exatamente a mesma chance,
// sem o pequeno favorecimento dos números baixos que "valor % faces" causaria.
// Se o navegador não tiver crypto, cai para Math.random, que também é uniforme.

const TWO_32 = 0x100000000;
const buffer = new Uint32Array(1);

// Inteiro sorteado de 0 até n-1, todos com a mesma chance
export function randomBelow(n) {
  const limit = Math.floor(n);
  if (!(limit > 1)) return 0;
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function' && limit <= TWO_32) {
    const maxUnbiased = TWO_32 - (TWO_32 % limit); // maior múltiplo de n que cabe em 32 bits
    do { c.getRandomValues(buffer); } while (buffer[0] >= maxUnbiased);
    return buffer[0] % limit;
  }
  return Math.floor(Math.random() * limit);
}

// Inteiro de min até max, os dois incluídos
export const randomInt = (min, max) => min + randomBelow(max - min + 1);

// Um dado de N faces: de 1 até N
export const rollDie = (sides) => randomInt(1, sides);

// count dados de N faces mais um bônus (pode ser negativo)
export function rollDice(count, sides, bonus = 0) {
  const dice = Array.from({ length: count }, () => rollDie(sides));
  const subtotal = dice.reduce((a, b) => a + b, 0);
  return { count, sides, bonus, dice, subtotal, total: subtotal + bonus };
}

export const DICE_SIDES = [4, 6, 8, 10, 12, 20, 100];
