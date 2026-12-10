import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (process.env.GITHUB_ACTIONS !== "true") process.exit(0);

function run(command, args, { env = process.env, stdio = "inherit", capture = false } = {}) {
  const result = spawnSync(command, args, { env, stdio: capture ? ["ignore", "pipe", "inherit"] : stdio, encoding: "utf8" });
  if (result.error || result.status !== 0) throw new Error(`Falhou a execução de ${command}.`);
  return result.stdout?.trim();
}

function restoredDatabase() {
  const source = new URL(process.env.DATABASE_URL ?? "");
  if (source.hostname !== "localhost" && source.hostname !== "127.0.0.1") throw new Error("O restore da CI exige o serviço PostgreSQL local.");
  const containers = run("docker", ["ps", "--filter", "ancestor=postgres:17-alpine", "--format", "{{.ID}}"], { capture: true }).split(/\s+/).filter(Boolean);
  if (containers.length !== 1) throw new Error("A CI precisa de um único serviço de banco descartável.");
  const [container] = containers;
  const user = decodeURIComponent(source.username);
  const database = decodeURIComponent(source.pathname.slice(1));
  const name = `retrofoot_restore_${randomBytes(5).toString("hex")}`;
  const temporary = mkdtempSync(join(tmpdir(), "retrofoot-restore-"));
  const archive = join(temporary, "database.dump");
  const exec = (command, options = {}) => run("docker", ["exec", "-i", container, ...command], options);
  const counts = (target) => exec([
    "psql", "-U", user, "-d", target, "-At", "-v", "ON_ERROR_STOP=1", "-c",
    "SELECT (SELECT count(*) FROM _prisma_migrations), (SELECT count(*) FROM club_seasons), (SELECT count(*) FROM games), (SELECT count(*) FROM fixtures);",
  ], { capture: true });

  try {
    const output = openSync(archive, "w");
    try {
      exec(["pg_dump", "-U", user, "-d", database, "--format=custom", "--no-owner", "--no-privileges"], { stdio: ["ignore", output, "inherit"] });
    } finally { closeSync(output); }
    exec(["createdb", "-U", user, name]);
    const input = openSync(archive, "r");
    try {
      exec(["pg_restore", "-U", user, "-d", name, "--exit-on-error", "--single-transaction", "--no-owner", "--no-privileges"], { stdio: [input, "inherit", "inherit"] });
    } finally { closeSync(input); }
    if (counts(database) !== counts(name)) throw new Error("As contagens de validação divergiram após o restore.");
    source.pathname = `/${name}`;
    console.log("Backup restaurado e validado em um banco separado.");
    return source.toString();
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

const database = restoredDatabase();
run("npm", ["run", "benchmark:seasons"], { env: { ...process.env, BENCHMARK_DATABASE_URL: database } });
run("npm", ["run", "build:release"]);
run("npm", ["--prefix", "tests/e2e", "install", "--package-lock=false", "--ignore-scripts", "--no-audit", "--no-fund"]);
run(process.execPath, ["tests/e2e/node_modules/playwright/cli.js", "install", "--with-deps", "--only-shell", "chromium"]);
run("npm", ["run", "test:e2e"], {
  env: {
    ...process.env,
    E2E_DATABASE_URL: database,
    E2E_AUTH_SECRET: randomBytes(32).toString("hex"),
    E2E_WEBHOOK_SECRET: `whsec_${randomBytes(24).toString("hex")}`,
    E2E_STRIPE_KEY: `sk_test_${randomBytes(24).toString("hex")}`,
  },
});
