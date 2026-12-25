import { describe, expect, it } from 'vitest';
import rawOrder from '../src/data/order.json';
import {
  OrderDataError,
  assertInvoicesConsistent,
  invoiceTotalKopecks,
  isMatched,
  parseOrder,
  summarize,
  type RawOrder,
} from '../src/domain/order';

const copyOfRaw = (): RawOrder => structuredClone(rawOrder) as RawOrder;

describe('учебная заявка', () => {
  const order = parseOrder(rawOrder);

  it('проходит проверку целостности и сохраняет номер', () => {
    expect(order.number).toBe('853933');
  });

  it('содержит один неоплаченный счёт на девять подобранных позиций', () => {
    expect(order.invoices).toHaveLength(1);
    const [invoice] = order.invoices;
    expect(invoice).toMatchObject({ number: 'DEMO-853933', filename: 'invoice-demo.pdf', paid: false });
    expect(invoice?.itemIds).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(invoiceTotalKopecks(order, invoice!)).toBe(13_178_600);
  });

  it('считает, сколько оплачено и сколько к оплате', () => {
    expect(summarize(order)).toMatchObject({ paidKopecks: 0, dueKopecks: 13_178_600 });
    const paid = { ...order, invoices: order.invoices.map((invoice) => ({ ...invoice, paid: true })) };
    expect(summarize(paid)).toMatchObject({ paidKopecks: 13_178_600, dueKopecks: 0 });
  });

  it('содержит 10 позиций: 9 подобраны, одна ожидает подбора', () => {
    expect(summarize(order)).toMatchObject({ totalCount: 10, matchedCount: 9, pendingCount: 1 });
  });

  it('даёт итог 131 786 ₽ по подобранным позициям', () => {
    expect(summarize(order).totalKopecks).toBe(13_178_600);
  });

  it('в каждой подобранной строке сумма равна количеству, умноженному на цену', () => {
    for (const item of order.items.filter(isMatched)) {
      expect(item.lineTotalKopecks, `позиция ${item.id}`).toBe(item.quantity * item.unitPriceKopecks);
    }
  });

  it('не даёт неподобранной позиции ни цены, ни суммы, ни товара', () => {
    const pending = order.items.filter((item) => !isMatched(item));
    expect(pending).toHaveLength(1);
    expect(pending[0]).toEqual({
      id: 10,
      status: 'pending',
      clientName: 'Тройник DN160/110 45°',
      quantity: 4,
      unit: 'шт.',
    });
  });
});

describe('проверка целостности', () => {
  it('ловит строку, где сумма не сходится с количеством и ценой', () => {
    const raw = copyOfRaw();
    raw.items[0]!.lineTotalKopecks = 1_630_500;
    expect(() => parseOrder(raw)).toThrow(OrderDataError);
  });

  it('ловит итог, который не равен сумме подобранных позиций', () => {
    const raw = copyOfRaw();
    raw.totalKopecks += 100;
    expect(() => parseOrder(raw)).toThrow(/не равна итогу/);
  });

  it('ловит подобранную позицию без цены', () => {
    const raw = copyOfRaw();
    raw.items[0]!.unitPriceKopecks = null;
    expect(() => parseOrder(raw)).toThrow(/не хватает/);
  });

  it('ловит неподобранную позицию с ценой: её нельзя молча посчитать', () => {
    const raw = copyOfRaw();
    raw.items[9]!.unitPriceKopecks = 0;
    expect(() => parseOrder(raw)).toThrow(/ожидает подбора/);
  });

  it('ловит расхождение счётчика подобранных позиций', () => {
    const raw = copyOfRaw();
    raw.processedCount = 10;
    expect(() => parseOrder(raw)).toThrow(/processedCount/);
  });

  it('ловит расхождение общего числа позиций', () => {
    const raw = copyOfRaw();
    raw.totalCount = 11;
    expect(() => parseOrder(raw)).toThrow(/totalCount/);
  });

  it('ловит валюту, которую страница не умеет показывать', () => {
    const raw = copyOfRaw();
    raw.currency = 'USD';
    expect(() => parseOrder(raw)).toThrow(/только рубли/);
  });

  it('ловит повтор номера позиции', () => {
    const raw = copyOfRaw();
    raw.items[1]!.id = 1;
    expect(() => parseOrder(raw)).toThrow(/повторяются/);
  });

  it.each([0, -1, 1.5])('ловит количество %d', (quantity) => {
    const raw = copyOfRaw();
    raw.items[0]!.quantity = quantity;
    expect(() => parseOrder(raw)).toThrow(/количество/);
  });

  it.each([0, 0.5])('ловит цену %d', (price) => {
    const raw = copyOfRaw();
    raw.items[0]!.unitPriceKopecks = price;
    expect(() => parseOrder(raw)).toThrow(/цена должна быть/);
  });

  it('ловит срок отгрузки у позиции без предложения', () => {
    const raw = copyOfRaw();
    raw.items[9]!.shippingEta = '2-3 рабочих дня после оплаты';
    expect(() => parseOrder(raw)).toThrow(/ожидает подбора/);
  });

  it.each<[string, (raw: any) => void, RegExp]>([
    ['номера заявки', (raw) => delete raw.number, /номер заявки/],
    ['плательщика', (raw) => (raw.payer = null), /нет плательщика/],
    ['почты плательщика', (raw) => delete raw.payer.email, /поле email/],
    ['номера счёта', (raw) => (raw.invoice.number = ''), /счёт, поле number/],
    ['позиций', (raw) => delete raw.items, /ни одной позиции/],
    ['номера позиции', (raw) => (raw.items[0].id = null), /номер позиции/],
    ['наименования', (raw) => (raw.items[0].clientName = null), /позиция 1, наименование/],
    ['единицы измерения', (raw) => delete raw.items[2].unit, /позиция 3, единица измерения/],
    ['товара поставщика', (raw) => delete raw.items[0].supplierName, /не хватает/],
  ])('ловит заявку без %s: «undefined» не попадёт на страницу', (_field, breakIt, message) => {
    const raw = copyOfRaw();
    breakIt(raw);
    expect(() => parseOrder(raw)).toThrow(OrderDataError);
    expect(() => parseOrder(raw)).toThrow(message);
  });

  it('неизвестный срок отгрузки не ошибка: предложение остаётся без срока', () => {
    const raw = copyOfRaw();
    raw.items[0]!.shippingEta = null;
    expect(parseOrder(raw).items[0]).toMatchObject({ status: 'matched', shippingEta: null });
  });

  it('ловит неизвестные статусы', () => {
    const withItemStatus = copyOfRaw();
    withItemStatus.items[0]!.status = 'draft';
    expect(() => parseOrder(withItemStatus)).toThrow(/неизвестный статус позиции/);

    const withPaymentStatus = copyOfRaw();
    withPaymentStatus.paymentStatus = 'refunded';
    expect(() => parseOrder(withPaymentStatus)).toThrow(/неизвестный статус оплаты/);
  });

  it('ловит оплату без счёта', () => {
    const raw = copyOfRaw();
    raw.invoice = null;
    raw.paymentStatus = 'paid';
    expect(() => parseOrder(raw)).toThrow(/счёта в ней нет/);
  });

  it('без счёта и без оплаты заявка остаётся корректной: счетов просто нет', () => {
    const raw = copyOfRaw();
    raw.invoice = null;
    expect(parseOrder(raw).invoices).toEqual([]);
  });
});

describe('согласованность счетов и позиций', () => {
  const order = parseOrder(rawOrder);
  const [invoice] = order.invoices;

  it('не пускает в счёт позицию без цены', () => {
    const broken = { ...order, invoices: [{ ...invoice!, itemIds: [9, 10] }] };
    expect(() => assertInvoicesConsistent(broken)).toThrow(/ещё без цены/);
  });

  it('не даёт выставить одну позицию к оплате дважды', () => {
    const broken = { ...order, invoices: [invoice!, { ...invoice!, number: 'DEMO-2', itemIds: [9] }] };
    expect(() => assertInvoicesConsistent(broken)).toThrow(/уже включена в другой счёт/);
  });

  it('не допускает пустого счёта', () => {
    const broken = { ...order, invoices: [{ ...invoice!, itemIds: [] }] };
    expect(() => assertInvoicesConsistent(broken)).toThrow(/нет ни одной позиции/);
  });
});
