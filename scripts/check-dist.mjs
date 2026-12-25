/**
 * Проверка собранного сайта: тесты в tests/ смотрят на данные и тексты, а этот скрипт на готовый HTML в dist/.
 * Запуск после сборки: npm run check:dist, для сборки с базовым путём: npm run check:dist -- /buyer-cabinet
 */
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
const dist = path.resolve('dist');
const order = JSON.parse(readFileSync('src/data/order.json', 'utf8'));
const read = (page) => readFileSync(path.join(dist, page), 'utf8');
const attributes = (html, name) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map((match) => match[1]);

const pages = globSync('**/*.html', { cwd: dist });
assert.equal(pages.length, 6, 'пять состояний заявки и страница 404');

for (const page of pages) {
  const html = read(page);
  assert.ok(!html.includes('<script'), `${page}: на странице не должно быть скриптов`);
  assert.ok(!/undefined|NaN|\[object/.test(html), `${page}: в тексте видно необработанное значение`);

  for (const link of [...attributes(html, 'href'), ...attributes(html, 'src')]) {
    if (/^(https:|#)/.test(link)) continue;
    assert.ok(link.startsWith(`${base}/`), `${page}: ссылка ${link} не учитывает базовый путь`);
    const file = path.join(dist, link.slice(base.length));
    const target = existsSync(file) && statSync(file).isDirectory() ? path.join(file, 'index.html') : file;
    assert.ok(existsSync(target), `${page}: ссылка ${link} ведёт на несуществующий файл`);
  }
}

const home = read('index.html');
const facts = [`Заявка № ${order.number}`, '131 786 ₽', 'Подобрали 9 из 10 позиций', '1 ожидает подбора'];
const names = order.items.flatMap((item) => [item.clientName, item.supplierName]).filter(Boolean);
for (const text of [...facts, ...names, order.payer.name, order.payer.inn]) {
  assert.ok(home.includes(text), `index.html: нет текста «${text}»`);
}
assert.match(home, /<a[^>]*href="[^"]*\/materials\/invoice-demo\.pdf"[^>]*download="invoice-demo\.pdf"/, 'нет кнопки скачивания счёта');

const pendingRows = home.match(/<tr[^>]*row--pending[\s\S]*?<\/tr>/g) ?? [];
assert.equal(pendingRows.length, 1, 'index.html: позиция без предложения должна быть одна');
assert.ok(!pendingRows[0].includes('₽'), 'index.html: у позиции без предложения не должно быть суммы');

console.log(`Собранный сайт проверен: страниц ${pages.length}, базовый путь «${base || '/'}»`);
