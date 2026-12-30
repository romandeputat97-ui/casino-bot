#!/usr/bin/env node
/**
 * One-click export of the local XENONDROP PostgreSQL database
 * into your cloud Neon PostgreSQL URL.
 *
 * Usage:
 *   DATABASE_URL="postgresql://user:pass@ep-your-host.neon.tech/neondb?sslmode=require" npm run export-db
 *
 * It will:
 * 1. Push the complete Drizzle schema to your Neon DB (creates all tables).
 * 2. Export every table from the local sandbox database to neon_export.json.
 * 3. Stream all rows (upsert-safe) into your cloud Neon database.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import pg from "pg";

const SOURCE_URL =
  process.env.LOCAL_DATABASE_URL ||
  "postgresql://postgres:postgres@127.0.0.1:5432/app_db";
const TARGET_URL = process.env.DATABASE_URL;

if (!TARGET_URL) {
  console.error(
    "❌ Сначала вставьте ваш Neon DATABASE_URL перед командой (в кавычках, с ?sslmode=require)!"
  );
  console.error(
    'Пример: DATABASE_URL="postgresql://user:pass@ep-...neon.tech/neondb?sslmode=require" npm run export-db'
  );
  process.exit(1);
}

const TABLES = [
  "gifts",
  "cases",
  "case_items",
  "users",
  "user_inventory",
  "game_logs",
  "star_transactions",
  "chicken_games",
  "crash_games",
  "mines_games",
  "nft_deposits",
  "case_promo_codes",
  "promo_redemptions",
  "global_settings",
];

const SEQUENCES = [
  "gifts_id_seq",
  "cases_id_seq",
  "case_items_id_seq",
  "users_id_seq",
  "user_inventory_id_seq",
  "game_logs_id_seq",
  "star_transactions_id_seq",
  "chicken_games_id_seq",
  "crash_games_id_seq",
  "mines_games_id_seq",
  "nft_deposits_id_seq",
  "case_promo_codes_id_seq",
  "promo_redemptions_id_seq",
];

async function main() {
  console.log("🔄 1/3. Применяю схему Drizzle к вашей базе Neon...");
  const drizzleCfg = path.join(process.cwd(), "drizzle.config.json");
  const cfg = JSON.parse(fs.readFileSync(drizzleCfg, "utf8"));
  cfg.dbCredentials = { url: TARGET_URL };
  const tmpCfg = path.join(process.cwd(), "drizzle.config.neon.json");
  fs.writeFileSync(tmpCfg, JSON.stringify(cfg, null, 2));

  const push = spawnSync("npx", ["drizzle-kit", "push", "--config", tmpCfg], {
    stdio: "inherit",
  });
  fs.unlinkSync(tmpCfg);
  if (push.status !== 0) {
    process.exit(push.status || 1);
  }

  console.log("🔄 2/3. Экспортирую все таблицы в neon_export.json...");
  const srcClient = new pg.Client({ connectionString: SOURCE_URL });
  const dstClient = new pg.Client({
    connectionString: TARGET_URL,
    ssl: { rejectUnauthorized: false },
  });

  const exportObj = {};
  await srcClient.connect();
  for (const table of TABLES) {
    const res = await srcClient.query(`SELECT * FROM ${table}`);
    exportObj[table] = res.rows;
  }
  const seqObj = {};
  for (const seq of SEQUENCES) {
    try {
      const r = await srcClient.query(`SELECT last_value FROM ${seq}`);
      if (r.rows[0]) seqObj[seq] = r.rows[0].last_value;
    } catch {
      // ignore missing sequences
    }
  }
  await srcClient.end();
  fs.writeFileSync("neon_export.json", JSON.stringify(exportObj, null, 2));
  console.log("✅ neon_export.json сохранён локально (резервная копия).");

  console.log("🔄 3/3. Загружаю данные в вашу Neon-базу...");
  await dstClient.connect();
  await dstClient.query("BEGIN");

  try {
    for (const table of TABLES) {
      const rows = exportObj[table];
      if (!rows.length) continue;

      const columns = Object.keys(rows[0]);
      const quotedCols = columns.map((c) => `"${c}"`).join(", ");
      const conflictTarget =
        table === "case_items" ? "" : ` ON CONFLICT (id) DO NOTHING`;

      let batchCount = 0;
      for (let i = 0; i < rows.length; i += 200) {
        const batch = rows.slice(i, i + 200);
        const placeholders = [];
        const params = [];

        batch.forEach((row, idx) => {
          const base = idx * columns.length;
          placeholders.push(
            `(${columns.map((_, c) => `$${base + c + 1}`).join(", ")})`
          );
          columns.forEach((col) => params.push(row[col]));
        });

        await dstClient.query(
          `INSERT INTO ${table} (${quotedCols}) VALUES ${placeholders.join(
            ", "
          )}${conflictTarget}`,
          params
        );
        batchCount += batch.length;
      }
      console.log(`  ✓ ${table}: перенесено ${batchCount} строк`);
    }

    for (const [seq, val] of Object.entries(seqObj)) {
      try {
        await dstClient.query(`SELECT setval($1, $2, true)`, [
          seq,
          Number(val) || 1,
        ]);
      } catch {
        // ignore sequences that do not exist yet
      }
    }

    await dstClient.query("COMMIT");
    console.log("🎉 Готово! Ваша база на Neon полностью заполнена (подарки, кейсы, игроки, промокоды).");
    console.log("➡️  Теперь в настройках Railway/Render/Vercel укажите DATABASE_URL вашей базы Neon и нажмите «⚡ Подключить бота» в /admin.");
  } catch (err) {
    await dstClient.query("ROLLBACK");
    console.error("❌ Ошибка переноса данных:", err);
    process.exitCode = 1;
  } finally {
    await dstClient.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
