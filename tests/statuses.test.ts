import { describe, expect, it } from 'vitest';
import rawOrder from '../src/data/order.json';
import { parseOrder } from '../src/domain/order';
import {
  PAYMENT,
  PROCESSING,
  SHIPPING,
  laneSteps,
  paymentStatusOf,
  processingStatusOf,
  type Axis,
} from '../src/domain/statuses';

const order = parseOrder(rawOrder);
const states = <Status extends string>(axis: Axis<Status>, status: Status) =>
  laneSteps(axis, status).map((step) => step.state);

describe('статусы выводятся из данных заявки', () => {
  it('обработка: принята, пока нет предложений; подбор, пока есть позиции без предложения; затем завершён', () => {
    const nothingMatched = { ...order, invoices: [], items: order.items.filter((item) => item.status === 'pending') };
    const allMatched = { ...order, items: order.items.filter((item) => item.status === 'matched') };
    expect(processingStatusOf(nothingMatched)).toBe('received');
    expect(processingStatusOf(order)).toBe('matching');
    expect(processingStatusOf(allMatched)).toBe('ready');
  });

  it('оплата: счёта нет, ждём оплату, оплачено', () => {
    const [invoice] = order.invoices;
    expect(paymentStatusOf({ invoices: [] })).toBe('no_invoice');
    expect(paymentStatusOf(order)).toBe('awaiting_payment');
    expect(paymentStatusOf({ invoices: [{ ...invoice!, paid: true }] })).toBe('paid');
  });

  it('оплата не считается полной, пока не оплачен каждый счёт', () => {
    const [invoice] = order.invoices;
    const invoices = [{ ...invoice!, paid: true }, { ...invoice!, number: 'DEMO-2', paid: false }];
    expect(paymentStatusOf({ invoices })).toBe('awaiting_payment');
  });
});

describe('этапы на осях', () => {
  it('обработка: заявка принята, затем подбор товаров', () => {
    expect(states(PROCESSING, 'received')).toEqual(['current', 'upcoming']);
    expect(states(PROCESSING, 'matching')).toEqual(['done', 'current']);
    expect(states(PROCESSING, 'ready')).toEqual(['done', 'done']);
  });

  it('оплата: пока счёта нет, оба этапа впереди; после счёта текущий этап за покупателем', () => {
    expect(states(PAYMENT, 'no_invoice')).toEqual(['upcoming', 'upcoming']);
    expect(states(PAYMENT, 'awaiting_payment')).toEqual(['done', 'current']);
    expect(states(PAYMENT, 'paid')).toEqual(['done', 'done']);
  });

  it('отгрузка: не началась, сборка, отгружено', () => {
    expect(states(SHIPPING, 'not_started')).toEqual(['upcoming', 'upcoming']);
    expect(states(SHIPPING, 'preparing')).toEqual(['current', 'upcoming']);
    expect(states(SHIPPING, 'shipped')).toEqual(['done', 'done']);
  });

  it('на каждой оси не больше одного текущего этапа, и он идёт сразу за пройденными', () => {
    for (const axis of [PROCESSING, PAYMENT, SHIPPING] as Axis<string>[]) {
      for (const status of Object.keys(axis.statuses)) {
        const sequence = states(axis, status).join(' ');
        expect(sequence, `${axis.title}: ${status}`).toMatch(/^(done ?)*(current ?)?(upcoming ?)*$/);
      }
    }
  });

  it('у каждого статуса своё название', () => {
    const labels = (axis: Axis<string>) => Object.values(axis.statuses).map((status) => status.label);
    expect(labels(PROCESSING)).toEqual(['Заявка принята', 'Подбираем товары', 'Подбор завершён']);
    expect(labels(PAYMENT)).toEqual(['Счёта пока нет', 'Ждём оплату', 'Оплачено']);
    expect(labels(SHIPPING)).toEqual(['Ещё не началась', 'Собираем заказ', 'Отгружено']);
  });

  it('оплата принадлежит покупателю, остальные оси продавцу', () => {
    expect([PROCESSING.owner, PAYMENT.owner, SHIPPING.owner]).toEqual(['seller', 'buyer', 'seller']);
  });
});
