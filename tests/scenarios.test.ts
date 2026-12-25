import { describe, expect, it } from 'vitest';
import rawOrder from '../src/data/order.json';
import { assertInvoicesConsistent, invoiceTotalKopecks, isMatched, parseOrder, summarize } from '../src/domain/order';
import { DEMO_OFFER, getScenario, scenarios } from '../src/domain/scenarios';
import { paymentStatusOf, processingStatusOf } from '../src/domain/statuses';

describe('состояние по умолчанию', () => {
  const training = getScenario('matching');

  it('в точности повторяет учебные данные и открывается с корня сайта', () => {
    expect(training.isTrainingData).toBe(true);
    expect(training.path).toBe('/');
    expect(training.order).toEqual(parseOrder(rawOrder));
  });

  it('единственное помечено как учебные данные', () => {
    expect(scenarios.filter((scenario) => scenario.isTrainingData)).toHaveLength(1);
  });

  it('называет покупателю те же числа, что и задание', () => {
    expect(training.headline).toBe('Подобрали 9 из 10 позиций');
    expect(training.body).toContain('Тройник DN160/110 45°');
    expect(training.action.title).toBe('Оплатить счёт на 131 786 ₽');
    expect(training.captions.payment).toBe('Счёт на 131 786 ₽ не оплачен');
  });

  it('разводит обработку и оплату: подбор ещё идёт, а счёт уже ждёт оплаты', () => {
    expect(training.processing).toBe('matching');
    expect(training.payment).toBe('awaiting_payment');
    expect(training.shipping).toBe('not_started');
    expect(training.action.required).toBe(true);
  });

  it('объясняет, что итог не окончательный', () => {
    expect(training.totalNote).toContain('Итог не окончательный');
    expect(training.totalNote).toContain('позиция 10');
  });
});

describe('правила статусов', () => {
  it.each(scenarios.map((scenario) => [scenario.id, scenario] as const))('%s: статусы выведены из данных', (_id, scenario) => {
    const { matchedCount } = summarize(scenario.order);

    expect(scenario.processing).toBe(processingStatusOf(scenario.order));
    expect(scenario.payment).toBe(paymentStatusOf(scenario.order));
    expect(() => assertInvoicesConsistent(scenario.order)).not.toThrow();

    // Счёт возможен только при позициях с ценой.
    if (scenario.order.invoices.length > 0) expect(matchedCount).toBeGreaterThan(0);

    // Отгрузка начинается только после оплаты хотя бы одного счёта.
    if (scenario.shipping !== 'not_started') expect(summarize(scenario.order).paidKopecks).toBeGreaterThan(0);

    // Заказ отгружен целиком, только когда всё подобрано и оплачено.
    if (scenario.shipping === 'shipped') {
      expect(scenario.processing).toBe('ready');
      expect(scenario.payment).toBe('paid');
    }
  });

  it('действие от покупателя требуется ровно тогда, когда есть неоплаченный счёт', () => {
    for (const scenario of scenarios) {
      expect(scenario.action.required, scenario.id).toBe(scenario.payment === 'awaiting_payment');
    }
  });

  it('состояния идут в порядке жизни заявки и имеют разные адреса', () => {
    expect(scenarios.map((scenario) => scenario.id)).toEqual(['received', 'matching', 'paid', 'second-invoice', 'shipped']);
    expect(new Set(scenarios.map((scenario) => scenario.path)).size).toBe(scenarios.length);
  });

  it('оси движутся независимо: оплата приходит раньше конца подбора, а подбор заканчивается при неоплаченном счёте', () => {
    expect(getScenario('paid')).toMatchObject({ processing: 'matching', payment: 'paid', shipping: 'preparing' });
    expect(getScenario('second-invoice')).toMatchObject({ processing: 'ready', payment: 'awaiting_payment' });
  });
});

describe('смоделированные состояния', () => {
  it('до начала подбора нет ни цен, ни счетов', () => {
    const received = getScenario('received');
    expect(received.order.invoices).toEqual([]);
    expect(summarize(received.order)).toMatchObject({ matchedCount: 0, pendingCount: 10, totalKopecks: 0, dueKopecks: 0 });
    expect(received).toMatchObject({ processing: 'received', payment: 'no_invoice' });
  });

  it('оплата первого счёта не меняет ни позиции, ни итог', () => {
    const paid = getScenario('paid');
    expect(paid.order.items).toEqual(getScenario('matching').order.items);
    expect(summarize(paid.order)).toMatchObject({ totalKopecks: 13_178_600, paidKopecks: 13_178_600, dueKopecks: 0 });
  });

  it('после подбора итог вырастает ровно на стоимость последней позиции', () => {
    const before = summarize(getScenario('matching').order);
    const after = summarize(getScenario('second-invoice').order);
    expect(after.matchedCount).toBe(10);
    expect(after.totalKopecks - before.totalKopecks).toBe(4 * DEMO_OFFER.unitPriceKopecks);
    expect(after.totalKopecks).toBe(13_758_600);
  });

  it('на последнюю позицию выставляется отдельный счёт, первый остаётся прежним', () => {
    const { order } = getScenario('second-invoice');
    const [first, second] = order.invoices;
    expect(order.invoices).toHaveLength(2);
    expect(first).toEqual({ ...getScenario('matching').order.invoices[0], paid: true });
    expect(second).toMatchObject({ number: 'DEMO-853933-2', url: '/materials/invoice-demo-2.pdf', itemIds: [10], paid: false });
    expect(invoiceTotalKopecks(order, first!)).toBe(13_178_600);
    expect(invoiceTotalKopecks(order, second!)).toBe(580_000);
    expect(summarize(order)).toMatchObject({ paidKopecks: 13_178_600, dueKopecks: 580_000 });
  });

  it('счета вместе покрывают весь итог заявки', () => {
    for (const id of ['second-invoice', 'shipped'] as const) {
      const summary = summarize(getScenario(id).order);
      expect(summary.paidKopecks + summary.dueKopecks, id).toBe(summary.totalKopecks);
    }
    expect(summarize(getScenario('shipped').order)).toMatchObject({ paidKopecks: 13_758_600, dueKopecks: 0 });
  });

  it('не меняют девять позиций из учебных данных', () => {
    const trainingMatched = getScenario('matching').order.items.filter(isMatched);
    for (const id of ['paid', 'second-invoice', 'shipped'] as const) {
      expect(getScenario(id).order.items.slice(0, 9), id).toEqual(trainingMatched);
    }
  });

  it('называют покупателю верные суммы', () => {
    expect(getScenario('paid').captions.payment).toBe('Счёт на 131 786 ₽ оплачен');
    const second = getScenario('second-invoice');
    expect(second.action.title).toBe('Оплатить счёт на 5 800 ₽');
    expect(second.body).toContain('Итог заявки вырос до 137 586 ₽');
    expect(second.captions.payment).toBe('Оплачено 131 786 ₽, к оплате ещё 5 800 ₽');
    expect(getScenario('shipped').captions.payment).toBe('Оба счёта оплачены: 137 586 ₽');
  });

  it('позиция с условным предложением помечена, позиции из задания нет', () => {
    expect(scenarios.map((scenario) => scenario.modelledItemIds)).toEqual([[], [], [], [10], [10]]);
  });

  it('предупреждают, что в PDF оплаченного учебного счёта написано «не оплачено»', () => {
    for (const scenario of scenarios) {
      const isFirstPaid = scenario.order.invoices[0]?.paid ?? false;
      expect(scenario.demoNote.includes('написано «не оплачено»'), scenario.id).toBe(isFirstPaid);
    }
  });

  it('честно помечены как смоделированные', () => {
    for (const scenario of scenarios.filter((candidate) => !candidate.isTrainingData)) {
      expect(scenario.demoNote, scenario.id).toMatch(/^Смоделировано:/);
    }
  });
});
