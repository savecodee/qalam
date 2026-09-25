import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const dest = join(process.cwd(), ".vercel/output/functions/__server.func/_libs");
const src = join(process.cwd(), "node_modules/@electric-sql/pglite/dist");
const files = ["pglite.data", "pglite.wasm", "initdb.wasm"];

await mkdir(dest, { recursive: true });
for (const file of files) {
  await copyFile(join(src, file), join(dest, file));
}
console.log("[pglite] copied database assets into the server bundle");
