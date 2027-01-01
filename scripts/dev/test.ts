import { spawn } from "node:child_process";

type Target = "unit" | "worker" | "all";

interface ParsedArgs {
  target: Target;
  verbose: boolean;
  filterArgs: string[];
}

const isWin = process.platform === "win32";
const pnpmCmd = isWin ? "pnpm.cmd" : "pnpm";

function printHelp(): void {
  console.log(`Usage: pnpm test [target] [flags] [filters...]

Targets:
  --unit          Run unit tests with Vitest (excludes worker tests)
  --worker        Run Cloudflare Worker tests
  --all           Run all tests with Vitest (default)

Flags:
  -v, --verbose   Show verbose output (inherit stdio)
  -h, --help      Show this help guide

Filtering:
  Pass file paths or pattern flags to filter tests.
  Value flags: -t, -g, --grep, --testNamePattern, -k, --maxWorkers,
    --project, --reporter, --timeout, --bail, --exclude (also --flag=value).
  Boolean flags: --runInBand, --changed, -u, --update,
    --passWithNoTests, --silent.

Examples:
  pnpm test                                 # Run all tests
  pnpm test --unit                          # Run unit tests
  pnpm test --worker                        # Run worker tests
  pnpm test --all                           # Run all tests
  pnpm test -t "query"                      # Run tests matching pattern
  pnpm test tests/domain/config.test.ts     # Run specific test file
`);
}

function parseArgs(args: string[]): ParsedArgs {
  let target: Target | null = null;
  let verbose = false;
  const filterArgs: string[] = [];

  let i = 0;
  while (i < args.length) {
    const arg = args[i];

    if (arg === "-h" || arg === "--help") {
      printHelp();
      process.exit(0);
    }

    if (arg === "-v" || arg === "--verbose") {
      verbose = true;
      i++;
      continue;
    }

    if (arg === "--unit" || arg === "--worker" || arg === "--all") {
      target = arg.slice(2) as Target;
      i++;
      continue;
    }

    // Recognize common filter and runner options with separate values
    if (
      arg === "-t" ||
      arg === "-g" ||
      arg === "--grep" ||
      arg === "--testNamePattern" ||
      arg === "-k" ||
      arg === "--maxWorkers" ||
      arg === "--project" ||
      arg === "--reporter" ||
      arg === "--timeout" ||
      arg === "--bail" ||
      arg === "--exclude"
    ) {
      filterArgs.push(arg);
      if (i + 1 < args.length && !args[i + 1].startsWith("-")) {
        filterArgs.push(args[i + 1]);
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    // Recognize options with = format or known boolean flags
    if (
      arg.startsWith("-t=") ||
      arg.startsWith("-g=") ||
      arg.startsWith("--grep=") ||
      arg.startsWith("--testNamePattern=") ||
      arg.startsWith("-k=") ||
      arg.startsWith("--maxWorkers=") ||
      arg.startsWith("--project=") ||
      arg.startsWith("--reporter=") ||
      arg.startsWith("--timeout=") ||
      arg.startsWith("--bail=") ||
      arg.startsWith("--exclude=") ||
      arg === "--runInBand" ||
      arg === "--changed" ||
      arg === "-u" ||
      arg === "--update" ||
      arg === "--passWithNoTests" ||
      arg === "--silent"
    ) {
      filterArgs.push(arg);
      i++;
      continue;
    }

    // File path or pattern (not starting with -)
    if (!arg.startsWith("-")) {
      filterArgs.push(arg);
      i++;
      continue;
    }

    console.error(`Error: Unsupported argument: "${arg}"\n`);
    printHelp();
    process.exit(1);
  }

  return {
    target: target ?? "all",
    verbose,
    filterArgs,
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
  env?: NodeJS.ProcessEnv;
}

function runStep(
  config: StepConfig,
  verbose: boolean,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const { promise, resolve } = Promise.withResolvers<{
    code: number;
    stdout: string;
    stderr: string;
  }>();
  const isCmdOrBat = isWin && /\.(cmd|bat)$/i.test(config.command);
  const cmdLine =
    config.args.length > 0
      ? `${config.command} ${config.args.map(quoteArg).join(" ")}`
      : config.command;

  let stdout = "";
  let stderr = "";

  const child = verbose
    ? isCmdOrBat
      ? spawn(cmdLine, {
          shell: true,
          stdio: "inherit",
          env: config.env ?? process.env,
        })
      : spawn(config.command, config.args, {
          stdio: "inherit",
          env: config.env ?? process.env,
        })
    : isCmdOrBat
      ? spawn(cmdLine, {
          shell: true,
          stdio: ["ignore", "pipe", "pipe"],
          env: config.env ?? process.env,
        })
      : spawn(config.command, config.args, {
          stdio: ["ignore", "pipe", "pipe"],
          env: config.env ?? process.env,
        });

  if (!verbose) {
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

function extractWarningOutput(output: string): string {
  const ansiRe = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
  const lines = output.split("\n");
  const kept: string[] = [];
  let inWarningBlock = false;

  for (const line of lines) {
    const plain = line.replace(ansiRe, "");
    if (plain.startsWith("stderr | ")) {
      inWarningBlock = true;
      kept.push(line);
      continue;
    }

    if (inWarningBlock) {
      if (plain.trim() === "") {
        inWarningBlock = false;
        kept.push("");
      } else {
        kept.push(line);
      }
      continue;
    }

    if (/^(?:Warning|Warning:|DeprecationWarning|Error)\b/.test(plain.trim())) {
      kept.push(line);
    }
  }

  return kept.join("\n").trim();
}

function getStepsForTarget(target: Target, filterArgs: string[]): StepConfig[] {
  const hasReporter = filterArgs.some(
    (arg) => arg === "--reporter" || arg.startsWith("--reporter="),
  );
  const reporterArgs = hasReporter ? [] : ["--reporter=default"];
  switch (target) {
    case "unit": {
      const args = [
        "exec",
        "vitest",
        "run",
        "--exclude",
        "tests/worker/**",
        ...reporterArgs,
        ...filterArgs,
      ];
      return [{ command: pnpmCmd, args }];
    }
    case "worker": {
      const args = ["exec", "vitest", "run", "tests/worker", ...reporterArgs, ...filterArgs];
      return [{ command: pnpmCmd, args }];
    }
    case "all": {
      const args = ["exec", "vitest", "run", ...reporterArgs, ...filterArgs];
      return [{ command: pnpmCmd, args }];
    }
  }
}

async function main(): Promise<void> {
  const { target, verbose, filterArgs } = parseArgs(process.argv.slice(2));
  const steps = getStepsForTarget(target, filterArgs);

  const startTime = Date.now();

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
      const warningOutput = extractWarningOutput(result.stdout);
      if (warningOutput) console.warn(warningOutput);
      if (result.stderr.trim()) console.warn(result.stderr.trimEnd());
    }
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`✓ Tests passed in ${duration}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
