import { spawn } from "node:child_process";

interface ParsedArgs {
  verbose: boolean;
}

const isWin = process.platform === "win32";
const pnpmCmd = isWin ? "pnpm.cmd" : "pnpm";

function printHelp(): void {
  console.log(`Usage: pnpm build [flags]

Flags:
  -v, --verbose   Show full Vite info output
  -h, --help      Show this help guide

Examples:
  pnpm build        # Build with warnings and errors only
  pnpm build -v     # Build with full Vite output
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

function runStep(config: StepConfig): Promise<number> {
  const { promise, resolve } = Promise.withResolvers<number>();
  const isCmdOrBat = isWin && /\.(cmd|bat)$/i.test(config.command);
  const cmdLine =
    config.args.length > 0
      ? `${config.command} ${config.args.map(quoteArg).join(" ")}`
      : config.command;

  const child = isCmdOrBat
    ? spawn(cmdLine, { shell: true, stdio: "inherit" })
    : spawn(config.command, config.args, { stdio: "inherit" });

  child.on("close", (code) => {
    resolve(code ?? 0);
  });

  child.on("error", (err) => {
    console.error(err.message);
    resolve(1);
  });

  return promise;
}

async function main(): Promise<void> {
  const { verbose } = parseArgs(process.argv.slice(2));
  const startTime = Date.now();
  const code = await runStep({
    command: pnpmCmd,
    args: ["exec", "vite", "build", "--logLevel", verbose ? "info" : "warn"],
  });

  if (code !== 0) {
    process.exit(code);
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`✓ Build passed in ${duration}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
