#!/usr/bin/env bun

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const args = Bun.argv.slice(2);
const [command, ...commandArgs] = args;
const projectRoot = resolve(import.meta.dirname, "..");

function readWindowDefaults(): Record<string, unknown> {
  try {
    const configPath = resolve(projectRoot, "src-tauri", "tauri.conf.json");
    const config = JSON.parse(readFileSync(configPath, "utf8")) as {
      app?: { windows?: unknown[] };
    };
    const window = config.app?.windows?.[0];

    return window && typeof window === "object" && !Array.isArray(window)
      ? { ...(window as Record<string, unknown>) }
      : {};
  } catch {
    return {};
  }
}

function readEnv(name: string): string | undefined {
  const value = Bun.env[name]?.trim();
  return value ? value : undefined;
}

function readInt(name: string): number | undefined {
  const raw = readEnv(name);
  if (!raw) return undefined;

  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

function readBool(name: string): boolean | undefined {
  const value = readEnv(name)?.toLowerCase();
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return undefined;
}

const config: Record<string, unknown> = {};

const productName = readEnv("APP_PRODUCT_NAME");
const version = readEnv("APP_VERSION");
const identifier = readEnv("APP_IDENTIFIER");

if (productName) config.productName = productName;
if (version) config.version = version;
if (identifier) config.identifier = identifier;

const build: Record<string, unknown> = {};

const devUrl = readEnv("APP_DEV_URL");
if (devUrl) {
  build.devUrl = devUrl;
} else {
  const port = readEnv("PORT");
  const host = readEnv("TAURI_DEV_HOST");
  if (port || host) {
    build.devUrl = `http://${host ?? "localhost"}:${port ?? "1420"}`;
  }
}

if (Object.keys(build).length > 0) config.build = build;

const app: Record<string, unknown> = {};

const windowConfig = readWindowDefaults();
let hasWindowOverrides = false;
const title = readEnv("VITE_APP_TITLE");
const width = readInt("APP_WIDTH");
const height = readInt("APP_HEIGHT");
const decorations = readBool("APP_DECORATIONS");

if (title) {
  windowConfig.title = title;
  hasWindowOverrides = true;
}
if (width) {
  windowConfig.width = width;
  hasWindowOverrides = true;
}
if (height) {
  windowConfig.height = height;
  hasWindowOverrides = true;
}
if (decorations !== undefined) {
  windowConfig.decorations = decorations;
  hasWindowOverrides = true;
}
if (hasWindowOverrides) app.windows = [windowConfig];

if (Object.keys(app).length > 0) config.app = app;

const usesConfig = command === "dev" || command === "build";
const cliArgs =
  usesConfig && Object.keys(config).length > 0
    ? ["bunx", "tauri", command, "--config", JSON.stringify(config), ...commandArgs]
    : ["bunx", "tauri", ...args];

const proc = Bun.spawn(cliArgs, { stdio: ["inherit", "inherit", "inherit"] });
process.exit(await proc.exited);

export {};
