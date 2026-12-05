/**
 * Copia o sql-wasm.wasm para /public antes de dev/build.
 * (o sql.js precisa servir o arquivo; o bundle JS não embute o binário)
 *
 * O pacote tem dois binários: o build Node (`sql-wasm.wasm`) e o build de
 * navegador (`sql-wasm-browser.wasm`), que é o que o Next usa por causa do
 * campo `browser` do sql.js. Os dois são publicados — sem o segundo o banco
 * não inicializa no navegador.
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const distDir = path.join(root, "node_modules", "sql.js", "dist");
const destDir = path.join(root, "public");
const files = ["sql-wasm.wasm", "sql-wasm-browser.wasm"];

if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true });

for (const file of files) {
  const src = path.join(distDir, file);
  if (!existsSync(src)) {
    console.error(`[copy-wasm] não encontrado: ${src}`);
    process.exit(1);
  }
  const dest = path.join(destDir, file);
  copyFileSync(src, dest);
  console.log(`[copy-wasm] ok -> ${path.relative(root, dest)}`);
}
