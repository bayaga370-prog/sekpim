// Postgres lokal untuk pengembangan. Data disimpan di luar workspace.
// Jalankan di terminal terpisah: npm run db:dev
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const port = Number(process.env.PGPORT ?? 5432);
const databaseDir = process.env.PGDATA ?? path.join(os.tmpdir(), "sekpim-pgdata");

const pg = new EmbeddedPostgres({
  databaseDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
});

// initdb hanya sekali; data lama dipakai lagi saat server dijalankan ulang.
if (!existsSync(path.join(databaseDir, "PG_VERSION"))) {
  await pg.initialise();
}
await pg.start();
try {
  await pg.createDatabase("sekpim");
} catch {
  // database sudah ada
}
console.log(`Postgres siap di postgresql://postgres:postgres@localhost:${port}/sekpim`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
