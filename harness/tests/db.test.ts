import { describe, expect, it } from "vitest";
import { openDatabase } from "@/db";

describe("openDatabase", () => {
  it("round-trips a row through an in-memory database", () => {
    const db = openDatabase(":memory:");
    db.exec("CREATE TABLE probe (id INTEGER PRIMARY KEY, label TEXT NOT NULL)");
    db.prepare("INSERT INTO probe (label) VALUES (?)").run("pass");

    expect(db.prepare("SELECT label FROM probe").all()).toEqual([{ label: "pass" }]);
    db.close();
  });

  it("enforces foreign keys", () => {
    const db = openDatabase(":memory:");
    db.exec(`
      CREATE TABLE run (id TEXT PRIMARY KEY);
      CREATE TABLE label (run_id TEXT NOT NULL REFERENCES run(id));
    `);

    expect(() =>
      db.prepare("INSERT INTO label (run_id) VALUES (?)").run("run-missing"),
    ).toThrow(/FOREIGN KEY/i);
    db.close();
  });
});
