import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

type Target = "local" | "static" | "worker";

interface ParsedArgs {
  target: Target;
  verbose: boolean;
}

const isWin = process.platform === "win32";
const pnpmCmd = isWin ? "pnpm.cmd" : "pnpm";
const wranglerCmd = isWin ? "wrangler.cmd" : "wrangler";

function printHelp(): void {
  console.log(`Usage: pnpm preview [target] [flags]

Targets:
  --local   Seed the dev catalog and run Vite dev server on 127.0.0.1:5173
  --static  Build and run Vite preview server on 127.0.0.1:5173 (default)
  --worker  Build, seed local R2 catalog, and run Wrangler dev on 127.0.0.1:5173

Flags:
  -v, --verbose  Show verbose output
  -h, --help     Show this help guide

Examples:
  pnpm preview          # Build and serve static preview on 127.0.0.1:5173
  pnpm preview --local  # Run Vite dev server on 127.0.0.1:5173
  pnpm preview --static # Build and serve static preview on 127.0.0.1:5173
  pnpm preview --worker # Build and serve Worker with local R2 on 127.0.0.1:5173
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

    if (arg === "--local" || arg === "--static" || arg === "--worker") {
      target = arg.slice(2) as Target;
      continue;
    }

    console.error(`Error: Unsupported argument: "${arg}"\n`);
    printHelp();
    process.exit(1);
  }

  return {
    target: target ?? "static",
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
  capture?: boolean;
}

interface StepResult {
  code: number;
  stdout: string;
  stderr: string;
}

function runStep(config: StepConfig, verbose: boolean): Promise<StepResult> {
  const { promise, resolve } = Promise.withResolvers<StepResult>();
  const capture = Boolean(config.capture) && !verbose;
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
      })
    : spawn(config.command, config.args, {
        stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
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
    console.error(err.message);
    resolve({ code: 1, stdout, stderr });
  });

  return promise;
}

function filterWarningLines(output: string): string {
  return output
    .split("\n")
    .filter((line) => /\b(?:warn(?:ing)?|error|failed|deprecat\w*)\b/i.test(line))
    .join("\n")
    .trim();
}

function getCatalogFixturePath(): string {
  return existsSync("public/catalog.json") ? "public/catalog.json" : "public/catalog.example.json";
}

function getStepsForTarget(target: Target, verbose: boolean): StepConfig[] {
  const seedStep: StepConfig = {
    command: process.execPath,
    args: ["scripts/dev/seed-dev-catalog.ts", ...(verbose ? ["--verbose"] : [])],
  };
  const buildStep: StepConfig = {
    command: process.execPath,
    args: ["scripts/dev/build.ts", ...(verbose ? ["--verbose"] : [])],
  };

  switch (target) {
    case "local":
      return [
        seedStep,
        {
          command: pnpmCmd,
          args: [
            "exec",
            "vite",
            "--host",
            "127.0.0.1",
            "--port",
            "5173",
            "--logLevel",
            verbose ? "info" : "warn",
          ],
        },
      ];
    case "static":
      return [
        seedStep,
        buildStep,
        {
          command: pnpmCmd,
          args: [
            "exec",
            "vite",
            "preview",
            "--host",
            "127.0.0.1",
            "--port",
            "5173",
            "--logLevel",
            verbose ? "info" : "warn",
          ],
        },
      ];
    case "worker":
      return [
        seedStep,
        buildStep,
        {
          command: wranglerCmd,
          args: [
            "r2",
            "object",
            "put",
            "nff-mod-list/published/catalog.json",
            "--file",
            getCatalogFixturePath(),
            "--local",
            "--persist-to",
            "temp/local-r2",
            "-c",
            "wrangler.jsonc",
            "--content-type",
            "application/json; charset=utf-8",
          ],
          capture: true,
        },
        {
          command: wranglerCmd,
          args: [
            "dev",
            "-c",
            "wrangler.jsonc",
            "--local",
            "--persist-to",
            "temp/local-r2",
            "--assets",
            "dist",
            "--ip",
            "127.0.0.1",
            "--port",
            "5173",
            "--log-level",
            verbose ? "info" : "warn",
          ],
        },
      ];
  }
}

async function main(): Promise<void> {
  const { target, verbose } = parseArgs(process.argv.slice(2));
  const steps = getStepsForTarget(target, verbose);

  if (!verbose) {
    console.log(`Server (${target}): http://127.0.0.1:5173`);
  }

  for (const step of steps) {
    const result = await runStep(step, verbose);
    if (result.code !== 0) {
      if (!verbose) {
        if (result.stdout) process.stdout.write(result.stdout);
        if (result.stderr) process.stderr.write(result.stderr);
      }
      process.exit(result.code);
    }

    if (!verbose) {
      const warningOutput = filterWarningLines(result.stdout);
      if (warningOutput) process.stderr.write(`${warningOutput}\n`);
      if (result.stderr.trim()) process.stderr.write(result.stderr);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
