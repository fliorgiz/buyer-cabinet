/**
 * Демо-состояния заявки.
 *
 * Задание просит показать, как меняется интерфейс в разных состояниях. Каждое состояние здесь описано целиком:
 * данные заявки, отгрузка и тексты для покупателя. По ним собираются отдельные статические страницы.
 *
 * Состояние «matching» в точности повторяет учебные данные (src/data/order.json) и открывается по умолчанию.
 * Остальные получены из него и нужны только для демонстрации: в них есть условные данные, которых в задании нет.
 * Статусы обработки и оплаты нигде не задаются вручную: они выводятся из позиций и счетов (см. statuses.ts).
 */

import rawOrder from '../data/order.json';
import { formatRub } from './money';
import {
  assertInvoicesConsistent,
  invoiceTotalKopecks,
  isMatched,
  parseOrder,
  summarize,
  type Invoice,
  type MatchedItem,
  type Order,
  type OrderItem,
  type PendingItem,
} from './order';
import { POSITION, countOfPositions, plural } from './plural';
import {
  paymentStatusOf,
  processingStatusOf,
  type PaymentStatus,
  type ProcessingStatus,
  type ShippingStatus,
} from './statuses';

export type ScenarioId = 'received' | 'matching' | 'paid' | 'second-invoice' | 'shipped';

export interface Scenario {
  id: ScenarioId;
  /** Путь страницы состояния внутри сайта. */
  path: string;
  /** Подпись в демо-переключателе. */
  switcherLabel: string;
  /** true только у состояния, которое в точности повторяет учебные данные. */
  isTrainingData: boolean;
  /** Честная пометка для проверяющего: что в этом состоянии взято из задания, а что смоделировано. */
  demoNote: string;
  /** Позиции, у которых товар, цена и срок придуманы для демонстрации: на странице они помечены. */
  modelledItemIds: number[];
  order: Order;
  processing: ProcessingStatus;
  payment: PaymentStatus;
  /** Отгрузки в учебных данных нет: в демо-состояниях она задаётся явно. */
  shipping: ShippingStatus;
  /** Ответ на вопрос «что сейчас с заявкой». */
  headline: string;
  body: string;
  /** Ответ на вопрос «что требуется от вас». Есть в каждом состоянии, даже когда он «ничего». */
  action: { required: boolean; title: string; text: string };
  /** Ответ на вопрос «что будет дальше». */
  next: string;
  /** Короткие пояснения под статусом каждой оси. */
  captions: { processing: string; payment: string; shipping: string };
  /** Пояснение к итогу одной фразой: окончательный ли он. Стоит и рядом с итогом, и под списком позиций. */
  totalNote: string;
  /** Продолжение пояснения: как итог изменится или уже изменился. Показывается один раз, рядом с итогом. */
  totalDetails?: string;
}

/** Учебная заявка: данные задания без изменений, прошедшие проверку целостности. */
export const trainingOrder: Order = parseOrder(rawOrder);

/**
 * Условное предложение для позиции, которая в учебных данных ещё ожидает подбора.
 * Нужно только состояниям «после подбора»: показать, как меняются итог и счета. В order.json этих данных нет.
 */
export const DEMO_OFFER = {
  supplierName: 'Тройник ПВХ для наружной канализации DN160/110, 45°',
  supplierSku: 'DEMO-010',
  unitPriceKopecks: 145_000,
  shippingEta: '5-7 рабочих дней после оплаты',
} as const;

/** Условный второй счёт: на позицию, подобранную уже после оплаты первого. Файл лежит рядом с учебным. */
export const DEMO_SECOND_INVOICE = {
  filename: 'invoice-demo-2.pdf',
  url: '/materials/invoice-demo-2.pdf',
  isTraining: true,
  note: 'Условный счёт. Не для реальных платежей.',
} as const;

function toPending({ id, clientName, quantity, unit }: OrderItem): PendingItem {
  return { id, clientName, quantity, unit, status: 'pending' };
}

function toMatched(item: OrderItem): MatchedItem {
  if (isMatched(item)) return item;
  return {
    ...item,
    ...DEMO_OFFER,
    status: 'matched',
    lineTotalKopecks: item.quantity * DEMO_OFFER.unitPriceKopecks,
  };
}

function withPaid(invoice: Invoice): Invoice {
  return { ...invoice, paid: true };
}

function buildScenarios(): Scenario[] {
  const matching = trainingOrder;
  const [firstInvoice] = matching.invoices;
  const [pendingItem, ...otherPending] = matching.items.filter((item) => !isMatched(item));
  // Смоделированные состояния и их тексты написаны под учебную заявку: один неоплаченный счёт и одна позиция без предложения.
  if (!firstInvoice || firstInvoice.paid || matching.invoices.length !== 1 || !pendingItem || otherPending.length > 0) {
    throw new Error('Демо-состояния рассчитаны на учебную заявку: один неоплаченный счёт и одна позиция, ожидающая подбора');
  }

  /** Заявка только что пришла: предложений и счетов ещё нет. */
  const received: Order = { ...matching, invoices: [], items: matching.items.map(toPending) };

  /** Первый счёт оплачен, последнюю позицию ещё подбираем. */
  const paid: Order = { ...matching, invoices: [withPaid(firstInvoice)] };

  /** Последняя позиция подобрана уже после оплаты: на неё выставлен отдельный счёт. */
  const secondInvoice: Invoice = {
    ...DEMO_SECOND_INVOICE,
    number: `${firstInvoice.number}-2`,
    itemIds: [pendingItem.id],
    paid: false,
  };
  const invoicedTwice: Order = {
    ...matching,
    invoices: [withPaid(firstInvoice), secondInvoice],
    items: matching.items.map(toMatched),
  };

  /** Оплачено всё, заказ отгружен. */
  const completed: Order = { ...invoicedTwice, invoices: invoicedTwice.invoices.map(withPaid) };

  const partial = summarize(matching);
  const full = summarize(invoicedTwice);
  const firstTotal = formatRub(invoiceTotalKopecks(matching, firstInvoice));
  const secondTotal = formatRub(invoiceTotalKopecks(invoicedTwice, secondInvoice));
  const fullTotal = formatRub(full.totalKopecks);

  const email = matching.payer.email;
  const pendingRef = `позицию ${pendingItem.id}`;
  const pendingNamed = `Позицию ${pendingItem.id}, «${pendingItem.clientName}»,`;
  const matchedOf = countOfPositions(partial.matchedCount, partial.totalCount);
  const allOf = countOfPositions(full.matchedCount, full.totalCount);
  const forMatched = `${partial.matchedCount} ${plural(partial.matchedCount, POSITION.accusativeMatched)}`;
  const paidPositions = `${firstInvoice.itemIds.length} ${plural(firstInvoice.itemIds.length, POSITION.accusativePaid)}`;
  const totalNotFinal = {
    totalNote: `Итог не окончательный: позиция ${pendingItem.id} ещё подбирается и в сумму не входит.`,
    totalDetails: `Когда подберём, итог вырастет на её стоимость. На ${pendingRef} выставим отдельный счёт, а сумма уже выставленного счёта не изменится.`,
  };
  const trainingPdfNote = 'В PDF первого счёта написано «не оплачено»: это учебный файл.';

  const drafts: Omit<Scenario, 'processing' | 'payment' | 'modelledItemIds'>[] = [
    {
      id: 'received',
      path: '/received/',
      switcherLabel: 'Заявка принята',
      isTrainingData: false,
      demoNote: 'Смоделировано: та же заявка до начала подбора.',
      order: received,
      shipping: 'not_started',
      headline: 'Заявка принята, скоро начнём подбор',
      body: `Мы получили вашу заявку на ${received.items.length} ${plural(received.items.length, POSITION.accusative)}. Для каждой подберём товар у поставщиков: предложения, цены и сроки отгрузки появятся на этой странице.`,
      action: {
        required: false,
        title: 'Сейчас ничего',
        text: 'Оплата понадобится позже, когда выставим счёт.',
      },
      next: `Подберём товары и выставим счёт. Сообщим об этом на ${email}.`,
      captions: {
        processing: 'Подбор скоро начнётся',
        payment: 'Появится после подбора товаров',
        shipping: 'Начнётся после оплаты',
      },
      totalNote: 'Итог появится, когда подберём товары и узнаем цены.',
    },
    {
      id: 'matching',
      path: '/',
      switcherLabel: 'Идёт подбор',
      isTrainingData: true,
      demoNote: 'Учебные данные задания без изменений.',
      order: matching,
      shipping: 'not_started',
      headline: `Подобрали ${matchedOf}`,
      body: `${pendingNamed} ещё подбираем у поставщиков. Чтобы не задерживать отгрузку, уже выставили счёт на ${forMatched}.`,
      action: {
        required: true,
        title: `Оплатить счёт на ${firstTotal}`,
        text: `Ждать ${pendingRef} не нужно: на неё выставим отдельный счёт. Срок отгрузки отсчитывается от оплаты.`,
      },
      next: `После оплаты соберём и отгрузим ${forMatched}. Когда подберём ${pendingRef}, сообщим на ${email}.`,
      captions: {
        processing: `Подобрано ${matchedOf}`,
        payment: `Счёт на ${firstTotal} не оплачен`,
        shipping: 'Начнётся после оплаты',
      },
      ...totalNotFinal,
    },
    {
      id: 'paid',
      path: '/paid/',
      switcherLabel: 'Счёт оплачен',
      isTrainingData: false,
      demoNote: 'Смоделировано: оплата счёта получена. В PDF написано «не оплачено»: это учебный файл из задания.',
      order: paid,
      shipping: 'preparing',
      headline: `Оплата получена, собираем ${firstInvoice.itemIds.length} ${plural(firstInvoice.itemIds.length, POSITION.accusative)}`,
      body: `Счёт на ${firstTotal} оплачен. Собираем подобранные позиции: срок отгрузки указан у каждой. ${pendingNamed} ещё подбираем.`,
      action: {
        required: false,
        title: 'Сейчас ничего',
        text: `Когда подберём ${pendingRef}, выставим на неё отдельный счёт.`,
      },
      next: `Отгрузим ${paidPositions} в указанные сроки. Когда подберём ${pendingRef}, сообщим на ${email}.`,
      captions: {
        processing: `Подобрано ${matchedOf}`,
        payment: `Счёт на ${firstTotal} оплачен`,
        shipping: `Собираем ${paidPositions}`,
      },
      ...totalNotFinal,
    },
    {
      id: 'second-invoice',
      path: '/second-invoice/',
      switcherLabel: 'Новый счёт',
      isTrainingData: false,
      demoNote: `Смоделировано: у позиции ${pendingItem.id} условные товар, цена и срок, на неё выставлен условный второй счёт. ${trainingPdfNote}`,
      order: invoicedTwice,
      shipping: 'preparing',
      headline: 'Подобрали последнюю позицию',
      body: `Для позиции ${pendingItem.id} подобрали «${DEMO_OFFER.supplierName}»: ${pendingItem.quantity} ${pendingItem.unit} на ${secondTotal}. Итог заявки вырос до ${fullTotal}. Позиции первого счёта оплачены, мы их собираем.`,
      action: {
        required: true,
        title: `Оплатить счёт на ${secondTotal}`,
        text: `На ${pendingRef} выставили отдельный счёт. Первый уже оплачен, платить по нему повторно не нужно.`,
      },
      next: `После оплаты соберём и отгрузим ${pendingRef}, срок указан рядом с ней. Остальные позиции отгрузим в прежние сроки.`,
      captions: {
        processing: `Подобрано ${allOf}`,
        payment: `Оплачено ${firstTotal}, к оплате ещё ${secondTotal}`,
        shipping: `Собираем ${paidPositions}`,
      },
      totalNote: 'Итог окончательный: подобраны все позиции.',
      totalDetails: `К прежним ${firstTotal} добавились ${secondTotal} за ${pendingRef}.`,
    },
    {
      id: 'shipped',
      path: '/shipped/',
      switcherLabel: 'Заказ отгружен',
      isTrainingData: false,
      demoNote: `Смоделировано: условные данные позиции ${pendingItem.id}, оба счёта оплачены, заказ отгружен. ${trainingPdfNote}`,
      order: completed,
      shipping: 'shipped',
      headline: 'Заказ отгружен',
      body: 'Все позиции заявки оплачены и отгружены.',
      action: {
        required: false,
        title: 'Больше ничего',
        text: 'Оба счёта оплачены.',
      },
      next: 'Заявка выполнена. Счета остаются на этой странице, их можно скачать.',
      captions: {
        processing: `Подобрано ${allOf}`,
        payment: `Оба счёта оплачены: ${fullTotal}`,
        shipping: 'Все позиции отгружены',
      },
      totalNote: 'Итог окончательный: все позиции подобраны и оплачены.',
    },
  ];

  return drafts.map((draft) => {
    assertInvoicesConsistent(draft.order);
    return {
      ...draft,
      modelledItemIds: draft.order.items.filter((item) => item.id === pendingItem.id && isMatched(item)).map((item) => item.id),
      processing: processingStatusOf(draft.order),
      payment: paymentStatusOf(draft.order),
    };
  });
}

/** Состояния в порядке жизни заявки: так они идут и в демо-переключателе. */
export const scenarios: readonly Scenario[] = buildScenarios();

export function getScenario(id: ScenarioId): Scenario {
  const scenario = scenarios.find((candidate) => candidate.id === id);
  if (!scenario) throw new Error(`Неизвестное демо-состояние: ${id}`);
  return scenario;
}
