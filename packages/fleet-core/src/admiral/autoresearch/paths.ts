import * as path from "node:path";

import { getFleetDataDir } from "../../infra/data-dir/paths.js";

const AUTORESEARCH_SUBDIR = "autoresearch";

export function getAutoresearchDir(): string {
  return path.join(getFleetDataDir(), AUTORESEARCH_SUBDIR);
}

export function getSessionsDir(): string {
  return path.join(getAutoresearchDir(), "sessions");
}

export function getSessionPath(sessionId: string): string {
  return path.join(getSessionsDir(), `${sessionId}.jsonl`);
}

export function getScenariosDir(): string {
  return path.join(getAutoresearchDir(), "scenarios");
}

export function getTracesDir(): string {
  return path.join(getAutoresearchDir(), "traces");
}

export function getConfigPath(): string {
  return path.join(getAutoresearchDir(), "config.json");
}
