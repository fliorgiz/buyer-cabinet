import fs from 'node:fs';
import path from 'node:path';

/**
 * Размер файла из папки public в килобайтах. Читается при сборке: если файла на диске нет, сборка упадёт,
 * и ссылка, которая ничего не скачивает, просто не попадёт на сайт.
 */
export function publicFileSizeKb(url: string): number {
  return Math.round(fs.statSync(path.join(process.cwd(), 'public', url)).size / 1024);
}
