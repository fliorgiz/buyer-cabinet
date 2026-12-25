/**
 * Ссылка внутри сайта с учётом базового пути.
 * Локально сайт открывается с корня, а на GitHub Pages лежит в подкаталоге репозитория,
 * поэтому абсолютные пути вида «/materials/…» нельзя писать в разметке напрямую.
 */
export function withBase(path: string): string {
  return `${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`;
}
