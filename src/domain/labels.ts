/**
 * Подписи, которые зависят от состояния заявки. Правило для каждой записано один раз,
 * поэтому карточка итога и список позиций не могут назвать одно и то же по-разному.
 */

import type { OrderSummary } from './order';
import { POSITION, formatIdRanges, plural } from './plural';

/** К чему относится итог: ко всей заявке или только к подобранным позициям. */
export function totalLabel({ matchedCount, pendingCount }: Pick<OrderSummary, 'matchedCount' | 'pendingCount'>): string {
  if (matchedCount === 0) return 'Итог';
  if (pendingCount === 0) return 'Итого по заявке';
  return `Итого по ${matchedCount} ${plural(matchedCount, POSITION.dativeMatched)}`;
}

/** «1 ожидает подбора», «10 ожидают подбора» */
export function pendingLabel(count: number): string {
  return `${count} ${plural(count, { one: 'ожидает', few: 'ожидают', many: 'ожидают' })} подбора`;
}

/** «Позиция 10», «Позиции 1–9» */
export function positionsLabel(ids: readonly number[]): string {
  return `${ids.length === 1 ? 'Позиция' : 'Позиции'} ${formatIdRanges(ids)}`;
}
