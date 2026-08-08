import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

/**
 * SQLite, not Postgres: this is a single-operator local harness (ADR-0001), so the
 * database is one file next to the repo rather than a service to stand up.
 *
 * `node:sqlite` is the built-in driver — no native build step, which keeps the
 * `agent/` ↔ `harness/` seam exactly one thing: Trace JSON (ADR-0002).
 */

/** Default location of the harness database, overridable with `HDE_DB_PATH`. */
export function databasePath(): string {
  return resolve(process.env.HDE_DB_PATH ?? "harness.db");
}

/**
 * Open a connection with the pragmas this harness assumes everywhere.
 *
 * Pass `":memory:"` for a throwaway database — tests do, so they never touch disk.
 */
export function openDatabase(path: string = databasePath()): DatabaseSync {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }

  const db = new DatabaseSync(path);
  // Referential integrity is off by default in SQLite; the harness relies on it.
  db.exec("PRAGMA foreign_keys = ON");
  if (path !== ":memory:") {
    // WAL keeps a long-running labelling session's reads from blocking on writes.
    db.exec("PRAGMA journal_mode = WAL");
  }
  return db;
}
