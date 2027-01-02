import { spawn } from "node:child_process";

interface ParsedArgs {
  verbose: boolean;
}

const isWin = process.platform === "win32";

function printHelp(): void {
  console.log(`Usage: pnpm refresh [flags]

Refreshes en/mods.json and fills missing zh-CN mod names from the published
catalog (published/catalog.json in R2, or LOCALE_IMPORT_CATALOG_FILE for a
local override).

Flags:
  -v, --verbose  Show verbose output
  -h, --help     Show this help guide

Examples:
  pnpm refresh  # Refresh locales from the published catalog
`);
}

function parseArgs(args: string[]): ParsedArgs {
  let verbose = false;

  for (const arg of args) {
    if (arg === "-h" || arg === "--help") {
      printHelp();
      process.exit(0);
    }

    if (arg === "-v" || arg === "--verbose") {
      verbose = true;
      continue;
    }

    console.error(`Error: Unsupported argument: "${arg}"\n`);
    printHelp();
    process.exit(1);
  }

  return { verbose };
}

function quoteArg(arg: string): string {
  if (/[\s"^&|<>%]/.test(arg)) {
    return `"${arg.replace(/"/g, '\\"')}"`;
  }
  return arg;
}

interface StepConfig {
  command: string;
  args: string[];
}

interface StepResult {
  code: number;
  stdout: string;
  stderr: string;
}

function runStep(config: StepConfig, verbose: boolean): Promise<StepResult> {
  const { promise, resolve } = Promise.withResolvers<StepResult>();
  const capture = !verbose;
  const isCmdOrBat = isWin && /\.(cmd|bat)$/i.test(config.command);
  const cmdLine =
    config.args.length > 0
      ? `${config.command} ${config.args.map(quoteArg).join(" ")}`
      : config.command;

  let stdout = "";
  let stderr = "";

  const child = isCmdOrBat
    ? spawn(cmdLine, {
        shell: true,
        stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
        env: process.env,
      })
    : spawn(config.command, config.args, {
        stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
        env: process.env,
      });

  if (capture) {
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
  }

  child.on("close", (code) => {
    resolve({ code: code ?? 0, stdout, stderr });
  });

  child.on("error", (err) => {
    stderr += `${err.message}\n`;
    resolve({ code: 1, stdout, stderr });
  });

  return promise;
}

async function main(): Promise<void> {
  const { verbose } = parseArgs(process.argv.slice(2));
  const startTime = Date.now();
  const result = await runStep(
    {
      command: process.execPath,
      args: ["scripts/ci/import-mod-locales.ts"],
    },
    verbose,
  );

  if (result.code !== 0) {
    if (!verbose) {
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr) process.stderr.write(result.stderr);
    }
    process.exit(result.code);
  }

  if (!verbose && result.stderr.trim()) {
    process.stderr.write(result.stderr);
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`✓ Mod locales refreshed in ${duration}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
