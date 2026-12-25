import { describe, expect, it } from 'vitest';
import { pendingLabel, positionsLabel, totalLabel } from '../src/domain/labels';

describe('подписи по состоянию заявки', () => {
  it('итог относится к подобранным позициям, пока подобраны не все', () => {
    expect(totalLabel({ matchedCount: 0, pendingCount: 10 })).toBe('Итог');
    expect(totalLabel({ matchedCount: 1, pendingCount: 9 })).toBe('Итого по 1 подобранной позиции');
    expect(totalLabel({ matchedCount: 2, pendingCount: 8 })).toBe('Итого по 2 подобранным позициям');
    expect(totalLabel({ matchedCount: 9, pendingCount: 1 })).toBe('Итого по 9 подобранным позициям');
    expect(totalLabel({ matchedCount: 10, pendingCount: 0 })).toBe('Итого по заявке');
  });

  it('счётчик неподобранных позиций согласован с числом', () => {
    expect(pendingLabel(1)).toBe('1 ожидает подбора');
    expect(pendingLabel(2)).toBe('2 ожидают подбора');
    expect(pendingLabel(10)).toBe('10 ожидают подбора');
  });

  it('состав счёта: одна позиция или несколько', () => {
    expect(positionsLabel([10])).toBe('Позиция 10');
    expect(positionsLabel([1, 2, 3, 4, 5, 6, 7, 8, 9])).toBe('Позиции 1–9');
  });
});
