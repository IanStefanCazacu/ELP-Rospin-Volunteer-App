// Runs the project's own command-line tools (prisma, tsx, next, playwright) through the current
// Node executable. Works the same on Windows, macOS and Linux: no `npx`, no shell, no `.cmd` shims
// (on Windows `npx` is `npx.cmd`, which child_process cannot start without a shell).
import { execFileSync, type ExecFileSyncOptions } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(ROOT, 'package.json'));

const TOOLS = { prisma: 'prisma', tsx: 'tsx', next: 'next', playwright: '@playwright/test' } as const;
export type Tool = keyof typeof TOOLS;

/** Absolute path of a tool's JavaScript entry point (its package.json "bin"). */
export function toolPath(tool: Tool): string {
  const pkgJson = require.resolve(`${TOOLS[tool]}/package.json`);
  const pkg = JSON.parse(readFileSync(pkgJson, 'utf8')) as { bin: string | Record<string, string> };
  const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin[tool] ?? Object.values(pkg.bin)[0];
  return join(dirname(pkgJson), bin);
}

/** Runs a tool synchronously from the project root; output goes to this terminal unless overridden. */
export function runTool(tool: Tool, args: string[], opts: ExecFileSyncOptions = {}): Buffer | string {
  return execFileSync(process.execPath, [toolPath(tool), ...args], { cwd: ROOT, stdio: 'inherit', ...opts });
}
