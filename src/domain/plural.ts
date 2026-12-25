/**
 * Склонение слов рядом с числами. Все счётчики на странице приходят из данных,
 * поэтому «9 позиций», «1 позиция» и «по 2 позициям» нельзя зашивать в текст.
 */

export interface PluralForms {
  /** 1, 21, 31… */
  one: string;
  /** 2–4, 22–24… */
  few: string;
  /** 0, 5–20, 25–30… */
  many: string;
}

const rules = new Intl.PluralRules('ru');

export function plural(count: number, forms: PluralForms): string {
  const rule = rules.select(count);
  if (rule === 'one') return forms.one;
  if (rule === 'few') return forms.few;
  return forms.many;
}

/** «Позиция» в падежах, которые нужны интерфейсу. */
export const POSITION = {
  /** 1 позиция, 2 позиции, 5 позиций */
  nominative: { one: 'позиция', few: 'позиции', many: 'позиций' },
  /** из 1 позиции, из 2 позиций, из 5 позиций */
  genitive: { one: 'позиции', few: 'позиций', many: 'позиций' },
  /** на 1 позицию, на 2 позиции, на 5 позиций */
  accusative: { one: 'позицию', few: 'позиции', many: 'позиций' },
  /** по 1 подобранной позиции, по 2 подобранным позициям */
  dativeMatched: { one: 'подобранной позиции', few: 'подобранным позициям', many: 'подобранным позициям' },
  /** на 1 подобранную позицию, на 2 подобранные позиции, на 5 подобранных позиций */
  accusativeMatched: { one: 'подобранную позицию', few: 'подобранные позиции', many: 'подобранных позиций' },
  /** собираем 1 оплаченную позицию, 2 оплаченные позиции, 5 оплаченных позиций */
  accusativePaid: { one: 'оплаченную позицию', few: 'оплаченные позиции', many: 'оплаченных позиций' },
} as const satisfies Record<string, PluralForms>;

/** «9 позиций», «1 позиция» */
export function countPositions(count: number): string {
  return `${count} ${plural(count, POSITION.nominative)}`;
}

/** «9 из 10 позиций», «1 из 1 позиции» */
export function countOfPositions(part: number, total: number): string {
  return `${part} из ${total} ${plural(total, POSITION.genitive)}`;
}

/**
 * Номера позиций коротко: [1, 2, 3, 4, 5, 6, 7, 8, 9] → «1–9», [1, 2, 5] → «1–2, 5», [10] → «10».
 * Нужно, чтобы по счёту было видно, какие строки заявки в него входят.
 */
export function formatIdRanges(ids: readonly number[]): string {
  const sorted = [...ids].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let end = sorted[0];
  if (start === undefined || end === undefined) return '';
  for (const id of sorted.slice(1)) {
    if (id === end + 1) {
      end = id;
      continue;
    }
    ranges.push(start === end ? `${start}` : `${start}–${end}`);
    start = id;
    end = id;
  }
  ranges.push(start === end ? `${start}` : `${start}–${end}`);
  return ranges.join(', ');
}
