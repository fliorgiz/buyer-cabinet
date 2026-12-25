import { defineConfig } from 'astro/config';

// Адрес сайта и базовый путь не зашиты в конфиг: локально сайт открывается с корня,
// а при публикации их передаёт сборке GitHub Actions (флаги --site и --base, см. .github/workflows/deploy.yml).
export default defineConfig({
  trailingSlash: 'always',
  // В Astro 7 по умолчанию 'jsx': пробелы между строчными элементами на соседних строках пропадают.
  // Для текстовой страницы нужно обычное поведение HTML.
  compressHTML: true,
  devToolbar: { enabled: false },
});
