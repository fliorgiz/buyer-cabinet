/**
 * Деньги приходят из учётной системы целым числом копеек: так в расчётах нет дробей и ошибок округления.
 * В рубли они превращаются только здесь, в момент показа.
 */

const KOPECKS_IN_RUBLE = 100;

export type FractionDigits = 0 | 2;

/** Копейки показываем во всей таблице сразу, если они есть хотя бы в одной сумме: иначе столбец «пляшет». */
export function fractionDigitsFor(amounts: readonly number[]): FractionDigits {
  return amounts.some((kopecks) => kopecks % KOPECKS_IN_RUBLE !== 0) ? 2 : 0;
}

/**
 * 13178600 → «131 786 ₽». Разделитель тысяч: обычный пробел, поэтому сумму можно найти на странице поиском
 * и скопировать как есть. От переноса строки её защищает вёрстка (класс .money, см. splitMoney ниже).
 */
export function formatRub(kopecks: number, fractionDigits: FractionDigits = 0): string {
  if (!Number.isInteger(kopecks)) {
    throw new TypeError(`Сумма должна быть целым числом копеек, получено: ${kopecks}`);
  }
  const sign = kopecks < 0 ? '−' : '';
  const abs = Math.abs(kopecks);
  const rubles = String(Math.trunc(abs / KOPECKS_IN_RUBLE)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const rest = abs % KOPECKS_IN_RUBLE;
  // Ненулевые копейки показываем всегда, даже если вызывающий код о них не просил: сумму нельзя молча округлить.
  const fraction = fractionDigits === 2 || rest !== 0 ? `,${String(rest).padStart(2, '0')}` : '';
  return `${sign}${rubles}${fraction} ₽`;
}

/** Машиночитаемое значение для атрибута <data value>: «131786.00». */
export function toRubValue(kopecks: number): string {
  return (kopecks / KOPECKS_IN_RUBLE).toFixed(2);
}

export interface TextPart {
  text: string;
  isMoney: boolean;
}

/** Сумма в том виде, в каком её пишет formatRub. */
const MONEY_IN_TEXT = /(−?\d{1,3}(?: \d{3})*(?:,\d{2})? ₽)/;

/**
 * Делит фразу на обычный текст и суммы: «Счёт на 131 786 ₽ ждёт оплаты» → «Счёт на », «131 786 ₽», « ждёт оплаты».
 * Вёрстка оборачивает суммы в неразрывный блок, и «131 786 ₽» не рвётся переносом строки посреди числа.
 */
export function splitMoney(text: string): TextPart[] {
  return text
    .split(MONEY_IN_TEXT)
    .map((part, index) => ({ text: part, isMoney: index % 2 === 1 }))
    .filter((part) => part.text !== '');
}
