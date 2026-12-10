import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync } from "node:fs";

const build = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", ...process.argv.slice(2)], {
  env: { ...process.env, RETROFOOT_STANDALONE: "1" }, stdio: "inherit",
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

mkdirSync(".next/standalone/.next", { recursive: true });
cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
cpSync("public", ".next/standalone/public", { recursive: true });
console.log("Pacote de publicação pronto em .next/standalone.");
