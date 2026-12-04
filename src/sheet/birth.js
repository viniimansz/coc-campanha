// Data de nascimento do investigador. Fica guardada na própria ficha (antecedentes.data_nascimento)
// no formato AAAA-MM-DD, o mesmo que o campo de data do navegador usa. Não precisa mexer no banco.

export const BIRTH_MIN_YEAR = 1000;
export const BIRTH_MAX_YEAR = 2200;

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function daysIn(year, month) {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

// Devolve 'AAAA-MM-DD' se for uma data que existe de verdade; senão, texto vazio.
export function normalizeBirthDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!m) return '';
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < BIRTH_MIN_YEAR || y > BIRTH_MAX_YEAR || mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) return '';
  return m[0];
}

// '1891-05-12' vira '12 de maio de 1891' (sem passar por Date, que erraria o dia por causa do fuso)
export function formatBirthDate(value) {
  const iso = normalizeBirthDate(value);
  if (!iso) return '';
  const [y, mo, d] = iso.split('-').map(Number);
  return `${d} de ${MONTHS[mo - 1]} de ${y}`;
}
