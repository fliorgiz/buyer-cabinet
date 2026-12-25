import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatRub } from '../src/domain/money';
import { invoiceTotalKopecks, isMatched } from '../src/domain/order';
import { getScenario, trainingOrder } from '../src/domain/scenarios';
import { SELLER } from '../src/domain/seller';

/**
 * Условный второй счёт (PDF) собирается из HTML-исходника вручную, отдельно от сборки сайта.
 * Тесты следят, чтобы исходник не разошёлся с данными демо-состояния, а оба PDF лежали там, куда ведут кнопки.
 */

const readPublic = (url: string) => readFileSync(new URL(`../public${url}`, import.meta.url));

/** Суммы в счёте записаны как в учебном PDF: «1 450,00», без знака рубля. */
const asInvoiceAmount = (kopecks: number) => formatRub(kopecks, 2).replace(' ₽', '');

describe('условный второй счёт', () => {
  const html = readFileSync(new URL('../scripts/demo-invoice/invoice-demo-2.html', import.meta.url), 'utf8');
  const { order } = getScenario('second-invoice');
  const [firstInvoice, secondInvoice] = order.invoices;
  const item = order.items.find((candidate) => candidate.id === secondInvoice?.itemIds[0]);

  it('выставлен на одну позицию, подобранную после первого счёта', () => {
    expect(order.invoices).toHaveLength(2);
    expect(secondInvoice?.itemIds).toHaveLength(1);
    expect(item && isMatched(item)).toBe(true);
  });

  it('исходник называет тот же номер счёта, заявку и стороны', () => {
    expect(html).toContain(`${secondInvoice!.number} / Заявка №${order.number}`);
    expect(html).toContain(`<title>Учебный счёт ${secondInvoice!.number}</title>`);
    expect(html).toContain(`Поставщик: ${SELLER.name}`);
    expect(html).toContain(`Плательщик: ${order.payer.name}`);
    expect(html).toContain(`ИНН ${order.payer.inn} / КПП ${order.payer.kpp}`);
    expect(html).toContain(`${order.payer.address} / ${order.payer.email}`);
  });

  it('исходник повторяет товар, количество, цену и сумму из демо-состояния', () => {
    if (!item || !isMatched(item)) throw new Error('позиция второго счёта должна быть подобрана');

    expect(html).toContain(`<td>${item.id}</td>`);
    expect(html).toContain(`<td>${item.supplierName}</td>`);
    expect(html).toContain(`<td>${item.quantity} ${item.unit}</td>`);
    expect(html).toContain(`<td>${asInvoiceAmount(item.unitPriceKopecks)}</td>`);
    expect(html).toContain(`<td>${asInvoiceAmount(item.lineTotalKopecks)}</td>`);
    expect(html).toContain(`Итого к оплате: ${asInvoiceAmount(invoiceTotalKopecks(order, secondInvoice!))} руб.`);
  });

  it('исходник ссылается на первый счёт и честно называет документ условным', () => {
    expect(html).toContain(`включены в счёт ${firstInvoice!.number}.`);
    expect(html).toContain('НЕ ДЛЯ РЕАЛЬНЫХ ПЛАТЕЖЕЙ');
    expect(html).toContain('в материалах задания этого счёта нет');
  });
});

describe('файлы счетов', () => {
  const invoices = [...trainingOrder.invoices, ...getScenario('second-invoice').order.invoices];

  it.each([...new Map(invoices.map((invoice) => [invoice.url, invoice])).values()])(
    '$filename лежит по адресу, на который ведёт кнопка, и это PDF',
    (invoice) => {
      expect(invoice.url).toBe(`/materials/${invoice.filename}`);
      expect(readPublic(invoice.url).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    },
  );
});
