export type BootMode = "dev" | "normal";

let fleetCoreBootMode: BootMode = "normal";
let selfImprovementCaptureEnabled = false;

export function setFleetCoreBootMode(mode: BootMode): void {
  fleetCoreBootMode = mode;
}

export function setSelfImprovementCaptureEnabled(enabled: boolean): void {
  selfImprovementCaptureEnabled = enabled;
}

export function getBootMode(): BootMode {
  return fleetCoreBootMode;
}

export function isFleetCoreDevMode(): boolean {
  return getBootMode() === "dev";
}

export function isSelfImprovementCaptureEnabled(): boolean {
  return selfImprovementCaptureEnabled || process.env.FLEET_SELF_IMPROVEMENT_CAPTURE === "1";
}
