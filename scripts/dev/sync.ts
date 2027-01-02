import { spawn } from "node:child_process";

type Target = "build" | "upload";

interface ParsedArgs {
  target: Target;
  verbose: boolean;
}

const isWin = process.platform === "win32";

function printHelp(): void {
  console.log(`Usage: pnpm sync [target] [flags]

Targets:
  --build        Generate sharded zh-mcmod index files (default)
  --upload       Generate shards and upload them to R2

Flags:
  -v, --verbose  Show verbose output
  -h, --help     Show this help guide

Examples:
  pnpm sync          # Generate sharded zh-mcmod index files
  pnpm sync --build  # Generate sharded zh-mcmod index files
  pnpm sync --upload # Generate shards and upload them to R2
`);
}

function parseArgs(args: string[]): ParsedArgs {
  let target: Target | null = null;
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

    if (arg === "--build" || arg === "--upload") {
      target = arg.slice(2) as Target;
      continue;
    }

    console.error(`Error: Unsupported argument: "${arg}"\n`);
    printHelp();
    process.exit(1);
  }

  return {
    target: target ?? "build",
    verbose,
  };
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

function getStepForTarget(target: Target): StepConfig {
  switch (target) {
    case "build":
      return {
        command: process.execPath,
        args: ["scripts/ci/sync-zh-mcmod-index.ts"],
      };
    case "upload":
      return {
        command: process.execPath,
        args: ["scripts/ci/sync-zh-mcmod-index.ts", "--upload"],
      };
  }
}

async function main(): Promise<void> {
  const { target, verbose } = parseArgs(process.argv.slice(2));
  const step = getStepForTarget(target);
  const startTime = Date.now();
  const result = await runStep(step, verbose);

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
  console.log(`✓ zh-mcmod index ${target} completed in ${duration}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
