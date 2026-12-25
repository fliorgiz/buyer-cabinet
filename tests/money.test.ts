import { describe, expect, it } from 'vitest';
import { formatRub, fractionDigitsFor, splitMoney, toRubValue } from '../src/domain/money';

describe('formatRub', () => {
  it('показывает итог учебной заявки так же, как в задании', () => {
    expect(formatRub(13178600)).toBe('131 786 ₽');
  });

  it('разделяет тысячи обычным пробелом и не трогает короткие суммы', () => {
    expect(formatRub(41000)).toBe('410 ₽');
    expect(formatRub(203800)).toBe('2 038 ₽');
    expect(formatRub(123456789000)).toBe('1 234 567 890 ₽');
    expect(formatRub(0)).toBe('0 ₽');
  });

  it('показывает копейки по требованию', () => {
    expect(formatRub(203800, 2)).toBe('2 038,00 ₽');
    expect(formatRub(203805, 2)).toBe('2 038,05 ₽');
  });

  it('никогда не теряет ненулевые копейки', () => {
    expect(formatRub(203850)).toBe('2 038,50 ₽');
  });

  it('ставит минус для отрицательных сумм', () => {
    expect(formatRub(-150000)).toBe('−1 500 ₽');
  });

  it('отказывается форматировать дробные копейки', () => {
    expect(() => formatRub(10.5)).toThrow(TypeError);
  });
});

describe('fractionDigitsFor', () => {
  it('выбирает целые рубли, когда копеек нет ни в одной сумме', () => {
    expect(fractionDigitsFor([203800, 1630400])).toBe(0);
  });

  it('включает копейки для всего набора, если они есть хотя бы в одной сумме', () => {
    expect(fractionDigitsFor([203800, 1630450])).toBe(2);
  });
});

describe('toRubValue', () => {
  it('отдаёт значение в рублях с точкой для атрибута value', () => {
    expect(toRubValue(13178600)).toBe('131786.00');
  });
});

describe('splitMoney', () => {
  it('выделяет сумму внутри фразы', () => {
    expect(splitMoney('Счёт на 131 786 ₽ ждёт оплаты')).toEqual([
      { text: 'Счёт на ', isMoney: false },
      { text: '131 786 ₽', isMoney: true },
      { text: ' ждёт оплаты', isMoney: false },
    ]);
  });

  it('находит несколько сумм, в том числе с копейками и в конце фразы', () => {
    const parts = splitMoney(`Оплачено ${formatRub(13178600)}, к оплате ${formatRub(580050)}`);
    expect(parts.filter((part) => part.isMoney).map((part) => part.text)).toEqual(['131 786 ₽', '5 800,50 ₽']);
  });

  it('не захватывает число, которое стоит перед суммой', () => {
    expect(splitMoney('На 9 позиций: 410 ₽').filter((part) => part.isMoney)).toEqual([{ text: '410 ₽', isMoney: true }]);
  });

  it('оставляет фразу без сумм как есть и собирается обратно без потерь', () => {
    expect(splitMoney('Подобрано 9 из 10 позиций')).toEqual([{ text: 'Подобрано 9 из 10 позиций', isMoney: false }]);
    const phrase = 'К прежним 131 786 ₽ добавилась позиция 10: 5 800 ₽.';
    expect(splitMoney(phrase).map((part) => part.text).join('')).toBe(phrase);
  });
});
