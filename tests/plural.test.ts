import { describe, expect, it } from 'vitest';
import { POSITION, countOfPositions, countPositions, formatIdRanges, plural } from '../src/domain/plural';

describe('plural', () => {
  it('склоняет «позицию» с любым числом', () => {
    expect(countPositions(1)).toBe('1 позиция');
    expect(countPositions(3)).toBe('3 позиции');
    expect(countPositions(9)).toBe('9 позиций');
    expect(countPositions(11)).toBe('11 позиций');
    expect(countPositions(21)).toBe('21 позиция');
    expect(countPositions(0)).toBe('0 позиций');
  });

  it('согласует общее число после «из»', () => {
    expect(countOfPositions(9, 10)).toBe('9 из 10 позиций');
    expect(countOfPositions(1, 1)).toBe('1 из 1 позиции');
    expect(countOfPositions(2, 3)).toBe('2 из 3 позиций');
  });

  it('знает формы для «по … подобранным позициям» и «на … подобранных позиций»', () => {
    expect(plural(9, POSITION.dativeMatched)).toBe('подобранным позициям');
    expect(plural(1, POSITION.dativeMatched)).toBe('подобранной позиции');
    expect(plural(9, POSITION.accusativeMatched)).toBe('подобранных позиций');
    expect(plural(2, POSITION.accusativeMatched)).toBe('подобранные позиции');
    expect(plural(1, POSITION.accusative)).toBe('позицию');
    expect(plural(9, POSITION.accusativePaid)).toBe('оплаченных позиций');
    expect(plural(1, POSITION.accusativePaid)).toBe('оплаченную позицию');
  });
});

describe('formatIdRanges', () => {
  it('сворачивает номера подряд в диапазон', () => {
    expect(formatIdRanges([1, 2, 3, 4, 5, 6, 7, 8, 9])).toBe('1–9');
  });

  it('оставляет одиночные номера и разрывы как есть', () => {
    expect(formatIdRanges([10])).toBe('10');
    expect(formatIdRanges([1, 2, 5])).toBe('1–2, 5');
    expect(formatIdRanges([7, 3, 4])).toBe('3–4, 7');
  });

  it('для пустого списка возвращает пустую строку', () => {
    expect(formatIdRanges([])).toBe('');
  });
});
