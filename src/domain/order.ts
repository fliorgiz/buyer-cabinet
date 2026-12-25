/**
 * Заявка: форма данных учётной системы и её проверенное представление для интерфейса.
 *
 * Учётная система отдаёт позицию одной «плоской» записью, где у неподобранной позиции цена и товар равны null.
 * В интерфейс такая запись попадает уже как отдельный тип без цены (PendingItem): показать её как «0 ₽»
 * нельзя на уровне типов, а не только по договорённости.
 */

/** Позиция в том виде, в каком её отдаёт учётная система (src/data/order.json). */
export interface RawOrderItem {
  id: number;
  clientName: string;
  supplierName: string | null;
  supplierSku: string | null;
  quantity: number;
  unit: string;
  unitPriceKopecks: number | null;
  lineTotalKopecks: number | null;
  shippingEta: string | null;
  status: string;
}

export interface Payer {
  name: string;
  inn: string;
  kpp: string;
  address: string;
  email: string;
  isFictional: boolean;
  note: string;
}

/** Счёт в том виде, в каком его отдаёт учётная система: документ без суммы и состава. */
export interface RawInvoice {
  number: string;
  filename: string;
  url: string;
  isTraining: boolean;
  note: string;
}

/** Заявка в том виде, в каком её отдаёт учётная система. */
export interface RawOrder {
  number: string;
  paymentStatus: string;
  processedCount: number;
  totalCount: number;
  currency: string;
  totalKopecks: number;
  payer: Payer;
  invoice: RawInvoice | null;
  items: RawOrderItem[];
}

interface ItemRequest {
  id: number;
  /** Наименование из заявки покупателя. */
  clientName: string;
  quantity: number;
  unit: string;
}

/** Позиция, по которой есть предложение: товар поставщика, цена и сумма известны. */
export interface MatchedItem extends ItemRequest {
  status: 'matched';
  supplierName: string;
  supplierSku: string;
  unitPriceKopecks: number;
  lineTotalKopecks: number;
  /** Срок отгрузки, если он известен. */
  shippingEta: string | null;
}

/** Позиция, по которой предложения ещё нет: ни товара, ни цены, ни суммы. */
export interface PendingItem extends ItemRequest {
  status: 'pending';
}

export type OrderItem = MatchedItem | PendingItem;

/**
 * Счёт заявки. Оплачивается не заявка целиком, а конкретный счёт: поэтому состав и отметка об оплате живут здесь.
 * Сумма счёта не хранится, а считается по его позициям: так она не может разойтись с таблицей.
 */
export interface Invoice extends RawInvoice {
  /** Номера позиций, на которые выставлен счёт. */
  itemIds: number[];
  paid: boolean;
}

export interface Order {
  number: string;
  payer: Payer;
  /** Счета в порядке выставления. Пока ни у одной позиции нет цены, счетов нет. */
  invoices: Invoice[];
  items: OrderItem[];
}

export interface OrderSummary {
  totalCount: number;
  matchedCount: number;
  pendingCount: number;
  /** Сумма только по подобранным позициям. Неподобранные в итог не входят. */
  totalKopecks: number;
  /** Сколько уже оплачено: сумма оплаченных счетов. */
  paidKopecks: number;
  /** Сколько сейчас к оплате: сумма выставленных, но не оплаченных счетов. */
  dueKopecks: number;
}

export class OrderDataError extends Error {
  override name = 'OrderDataError';
}

function fail(message: string): never {
  throw new OrderDataError(message);
}

export function isMatched(item: OrderItem): item is MatchedItem {
  return item.status === 'matched';
}

/** Сумма счёта: сумма строк тех позиций, на которые он выставлен. */
export function invoiceTotalKopecks(order: Pick<Order, 'items'>, invoice: Pick<Invoice, 'itemIds'>): number {
  return order.items
    .filter(isMatched)
    .filter((item) => invoice.itemIds.includes(item.id))
    .reduce((sum, item) => sum + item.lineTotalKopecks, 0);
}

export function summarize(order: Pick<Order, 'items' | 'invoices'>): OrderSummary {
  const matched = order.items.filter(isMatched);
  const invoiced = (paid: boolean) =>
    order.invoices
      .filter((invoice) => invoice.paid === paid)
      .reduce((sum, invoice) => sum + invoiceTotalKopecks(order, invoice), 0);
  return {
    totalCount: order.items.length,
    matchedCount: matched.length,
    pendingCount: order.items.length - matched.length,
    totalKopecks: matched.reduce((sum, item) => sum + item.lineTotalKopecks, 0),
    paidKopecks: invoiced(true),
    dueKopecks: invoiced(false),
  };
}

/**
 * Проверяет, что счета согласованы с позициями: в счёт попадают только позиции с ценой,
 * и ни одна позиция не выставлена к оплате дважды.
 */
export function assertInvoicesConsistent(order: Pick<Order, 'items' | 'invoices'>): void {
  const matchedIds = new Set(order.items.filter(isMatched).map((item) => item.id));
  const invoicedIds = new Set<number>();
  for (const invoice of order.invoices) {
    if (invoice.itemIds.length === 0) {
      fail(`счёт ${invoice.number} выставлен, но в нём нет ни одной позиции`);
    }
    for (const id of invoice.itemIds) {
      if (!matchedIds.has(id)) fail(`счёт ${invoice.number}: позиция ${id} ещё без цены и не может быть в счёте`);
      if (invoicedIds.has(id)) fail(`счёт ${invoice.number}: позиция ${id} уже включена в другой счёт`);
      invoicedIds.add(id);
    }
  }
}

/** Тип обещает строку, но данные приходят снаружи: пустое поле не должно превратиться на странице в «undefined». */
function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(`${field}: значение не заполнено`);
  return value;
}

function parseItem(raw: RawOrderItem): OrderItem {
  if (!Number.isInteger(raw.id) || raw.id <= 0) {
    fail(`номер позиции должен быть положительным целым числом, получено: ${raw.id}`);
  }
  const clientName = requireText(raw.clientName, `позиция ${raw.id}, наименование в заявке`);
  const unit = requireText(raw.unit, `позиция ${raw.id}, единица измерения`);
  const where = `позиция ${raw.id} («${clientName}»)`;
  if (!Number.isInteger(raw.quantity) || raw.quantity <= 0) {
    fail(`${where}: количество должно быть положительным целым числом`);
  }
  const request: ItemRequest = { id: raw.id, clientName, quantity: raw.quantity, unit };

  if (raw.status === 'pending') {
    const offerFields = [raw.supplierName, raw.supplierSku, raw.unitPriceKopecks, raw.lineTotalKopecks, raw.shippingEta];
    if (offerFields.some((value) => value != null)) {
      fail(`${where}: статус «ожидает подбора», но часть данных предложения уже заполнена`);
    }
    return { ...request, status: 'pending' };
  }

  if (raw.status === 'matched') {
    const { supplierName, supplierSku, unitPriceKopecks, lineTotalKopecks } = raw;
    if (!supplierName?.trim() || !supplierSku?.trim() || unitPriceKopecks == null || lineTotalKopecks == null) {
      fail(`${where}: статус «подобрано», но в предложении не хватает товара, артикула, цены или суммы`);
    }
    if (!Number.isInteger(unitPriceKopecks) || unitPriceKopecks <= 0) {
      fail(`${where}: цена должна быть положительным целым числом копеек`);
    }
    if (lineTotalKopecks !== raw.quantity * unitPriceKopecks) {
      fail(`${where}: сумма ${lineTotalKopecks} не равна произведению количества и цены (${raw.quantity} × ${unitPriceKopecks})`);
    }
    return {
      ...request,
      status: 'matched',
      supplierName,
      supplierSku,
      unitPriceKopecks,
      lineTotalKopecks,
      shippingEta: raw.shippingEta?.trim() ? raw.shippingEta : null,
    };
  }

  return fail(`${where}: неизвестный статус позиции «${raw.status}»`);
}

function parsePaid(paymentStatus: string): boolean {
  if (paymentStatus === 'paid') return true;
  if (paymentStatus === 'unpaid') return false;
  return fail(`неизвестный статус оплаты «${paymentStatus}»`);
}

/**
 * Превращает запись учётной системы в проверенную заявку.
 * Пустое обязательное поле или расхождение в цифрах останавливает сборку: лучше не опубликовать страницу, чем показать покупателю неверную сумму.
 */
export function parseOrder(raw: RawOrder): Order {
  if (raw.currency !== 'RUB') {
    fail(`прототип умеет показывать только рубли, получена валюта «${raw.currency}»`);
  }
  const number = requireText(raw.number, 'номер заявки');
  if (!raw.payer) fail('в заявке нет плательщика');
  for (const field of ['name', 'inn', 'kpp', 'address', 'email'] as const) {
    requireText(raw.payer[field], `плательщик, поле ${field}`);
  }
  if (raw.invoice) {
    for (const field of ['number', 'filename', 'url'] as const) {
      requireText(raw.invoice[field], `счёт, поле ${field}`);
    }
  }
  if (!Array.isArray(raw.items) || raw.items.length === 0) fail('в заявке нет ни одной позиции');
  const ids = new Set(raw.items.map((item) => item.id));
  if (ids.size !== raw.items.length) {
    fail('номера позиций в заявке повторяются');
  }

  const items = raw.items.map(parseItem);
  const paid = parsePaid(raw.paymentStatus);
  if (paid && !raw.invoice) {
    fail('заявка отмечена оплаченной, но счёта в ней нет');
  }
  // Учётная система отдаёт один счёт и один статус оплаты на заявку. Состав счёта в записи не указан:
  // как и в учебном PDF, он выставлен на все позиции, по которым есть цена.
  const invoices: Invoice[] = raw.invoice
    ? [{ ...raw.invoice, itemIds: items.filter(isMatched).map((item) => item.id), paid }]
    : [];

  const order: Order = { number, payer: raw.payer, invoices, items };
  assertInvoicesConsistent(order);

  const summary = summarize(order);
  if (summary.totalCount !== raw.totalCount) {
    fail(`в заявке ${summary.totalCount} позиций, а в поле totalCount указано ${raw.totalCount}`);
  }
  if (summary.matchedCount !== raw.processedCount) {
    fail(`подобрано ${summary.matchedCount} позиций, а в поле processedCount указано ${raw.processedCount}`);
  }
  if (summary.totalKopecks !== raw.totalKopecks) {
    fail(`сумма подобранных позиций ${summary.totalKopecks} не равна итогу заявки ${raw.totalKopecks}`);
  }
  return order;
}
