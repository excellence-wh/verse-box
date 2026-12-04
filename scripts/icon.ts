#!/usr/bin/env bun
/* eslint-disable no-console */
import { existsSync, mkdirSync } from "node:fs";
import { relative, resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const iconsDir = resolve(projectRoot, "src-tauri", "icons");

const usage = `Usage: bun icon <icon-path> [tauri icon options]

Generates the full Tauri icon set (Windows, macOS, Linux, iOS, Android).

Arguments:
  icon-path    Squared PNG/SVG with transparency, or an icon manifest JSON

Options:
  Any extra arguments are forwarded to \`tauri icon\`, e.g. --fit contain

Examples:
  bun icon ./app-icon.png
  bun icon ./app-icon.png --fit contain
  bun icon ./app-icon.json

Output:
  ${relative(process.cwd(), iconsDir) || iconsDir}
`;

const args = Bun.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
  console.log(usage);
  process.exit(0);
}

const [input, ...extraArgs] = args;

if (!input) {
  console.error(usage);
  process.exit(1);
}

const sourcePath = resolve(process.cwd(), input);

if (!existsSync(sourcePath)) {
  console.error(`Icon source not found: ${sourcePath}`);
  process.exit(1);
}

mkdirSync(iconsDir, { recursive: true });

console.log(`Generating Tauri icons from ${sourcePath}`);
console.log(`Output: ${iconsDir}`);

const proc = Bun.spawn(
  ["bunx", "tauri", "icon", "-o", iconsDir, ...extraArgs, sourcePath],
  { stdio: ["inherit", "inherit", "inherit"] },
);

const exitCode = await proc.exited;

if (exitCode !== 0) {
  console.error(`tauri icon failed with exit code ${exitCode}`);
  process.exit(exitCode);
}

console.log("Icons generated.");
