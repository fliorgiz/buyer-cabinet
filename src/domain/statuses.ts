/**
 * Статусы заявки глазами покупателя.
 *
 * Состояние заявки описывают три независимые оси, и у каждой свой «владелец»:
 *   обработка: что с заявкой делаем мы (принять, подобрать товары поставщиков);
 *   оплата:    что происходит со счетами, здесь шаг за покупателем;
 *   отгрузка:  что происходит с товаром после оплаты.
 *
 * Оси не сведены в одну цепочку намеренно. Счёт на подобранные позиции появляется раньше, чем заканчивается подбор
 * (так устроены учебные данные), а оплата может прийти и до конца подбора, и после него.
 * Одна линейная шкала в такой момент показала бы неправду про одну из сторон.
 */

import { summarize, type Order } from './order';

export type ProcessingStatus = 'received' | 'matching' | 'ready';
export type PaymentStatus = 'no_invoice' | 'awaiting_payment' | 'paid';
export type ShippingStatus = 'not_started' | 'preparing' | 'shipped';

export type StepState = 'done' | 'current' | 'upcoming';

export interface LaneStep {
  label: string;
  state: StepState;
}

/** Ось состояния: её этапы и то, как каждый статус раскладывает их на пройденные, текущий и будущие. */
export interface Axis<Status extends string> {
  title: string;
  /** Кто двигает заявку по этой оси. */
  owner: 'seller' | 'buyer';
  steps: readonly [string, string];
  statuses: Record<Status, { label: string; steps: readonly [StepState, StepState] }>;
}

export const PROCESSING: Axis<ProcessingStatus> = {
  title: 'Обработка заявки',
  owner: 'seller',
  steps: ['Заявка принята', 'Подбор товаров'],
  statuses: {
    received: { label: 'Заявка принята', steps: ['current', 'upcoming'] },
    matching: { label: 'Подбираем товары', steps: ['done', 'current'] },
    ready: { label: 'Подбор завершён', steps: ['done', 'done'] },
  },
};

export const PAYMENT: Axis<PaymentStatus> = {
  title: 'Оплата',
  owner: 'buyer',
  steps: ['Счёт выставлен', 'Оплата счёта'],
  statuses: {
    no_invoice: { label: 'Счёта пока нет', steps: ['upcoming', 'upcoming'] },
    awaiting_payment: { label: 'Ждём оплату', steps: ['done', 'current'] },
    paid: { label: 'Оплачено', steps: ['done', 'done'] },
  },
};

export const SHIPPING: Axis<ShippingStatus> = {
  title: 'Отгрузка',
  owner: 'seller',
  steps: ['Сборка заказа', 'Отгрузка'],
  statuses: {
    not_started: { label: 'Ещё не началась', steps: ['upcoming', 'upcoming'] },
    preparing: { label: 'Собираем заказ', steps: ['current', 'upcoming'] },
    shipped: { label: 'Отгружено', steps: ['done', 'done'] },
  },
};

export function laneSteps<Status extends string>(axis: Axis<Status>, status: Status): LaneStep[] {
  const states = axis.statuses[status].steps;
  return axis.steps.map((label, index) => ({ label, state: states[index] ?? 'upcoming' }));
}

/** Обработка выводится из позиций: пока нет ни одного предложения, заявка только принята. */
export function processingStatusOf(order: Pick<Order, 'items' | 'invoices'>): ProcessingStatus {
  const { matchedCount, pendingCount } = summarize(order);
  if (matchedCount === 0) return 'received';
  return pendingCount > 0 ? 'matching' : 'ready';
}

/** Оплата выводится из счетов: пока счетов нет, платить нечего; оплачено, когда оплачен каждый выставленный счёт. */
export function paymentStatusOf(order: Pick<Order, 'invoices'>): PaymentStatus {
  if (order.invoices.length === 0) return 'no_invoice';
  return order.invoices.every((invoice) => invoice.paid) ? 'paid' : 'awaiting_payment';
}
