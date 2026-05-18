import * as fs from "node:fs/promises";

import {
  getAutoresearchDir,
  getConfigPath,
  getScenariosDir,
  getSessionPath,
  getSessionsDir,
  getTracesDir,
} from "./paths.js";
import type { AutoresearchConfig, AutoresearchSessionEntry } from "./types.js";

export async function ensureAutoresearchDirs(): Promise<void> {
  for (const dir of [getAutoresearchDir(), getSessionsDir(), getScenariosDir(), getTracesDir()]) {
    await fs.mkdir(dir, { recursive: true });
  }
}

export async function appendSessionEntry(
  sessionId: string,
  entry: AutoresearchSessionEntry,
): Promise<void> {
  await ensureAutoresearchDirs();
  await fs.appendFile(getSessionPath(sessionId), JSON.stringify(entry) + "\n", "utf8");
}

export async function readSessionEntries(
  sessionId: string,
): Promise<AutoresearchSessionEntry[]> {
  try {
    const data = await fs.readFile(getSessionPath(sessionId), "utf8");
    return data
      .split("\n")
      .filter((line) => line.length > 0)
      .map((line) => JSON.parse(line) as AutoresearchSessionEntry);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

export async function readConfig(): Promise<AutoresearchConfig> {
  try {
    const data = await fs.readFile(getConfigPath(), "utf8");
    return JSON.parse(data) as AutoresearchConfig;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw err;
  }
}

export async function writeConfig(config: AutoresearchConfig): Promise<void> {
  await ensureAutoresearchDirs();
  await fs.writeFile(getConfigPath(), JSON.stringify(config, null, 2) + "\n", "utf8");
}

export async function countSessionEntries(sessionId: string): Promise<number> {
  const entries = await readSessionEntries(sessionId);
  return entries.length;
}

export async function hasReachedMaxIterations(sessionId: string): Promise<boolean> {
  const { maxIterations } = await readConfig();
  if (!maxIterations) return false;
  const count = await countSessionEntries(sessionId);
  return count >= maxIterations;
}
