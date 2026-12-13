import { makeEnv } from "../../tests/support/env";
export const env = makeEnv();
(globalThis as { __env?: unknown }).__env = env;
export function waitUntil(p: Promise<unknown>) { void p; }
