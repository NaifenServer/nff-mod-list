import { spawn } from "node:child_process";

type Target = "ts" | "md" | "svelte" | "yml" | "types" | "dead" | "design";
type Mode = "check" | "fix";
type TaskMode = "check" | "fix" | "check_and_lint";

interface CommandStep {
  command: string;
  args: string[];
}

interface CheckTask {
  id: string;
  name: string;
  targets: Target[];
  mode: TaskMode;
  command?: string;
  args?: string[];
  steps?: CommandStep[];
  /** Tool accepts explicit file paths, so `-- <files>` narrows it. */
  supportsFiles?: boolean;
}

const isWin = process.platform === "win32";
const pnpmCmd = isWin ? "pnpm.cmd" : "pnpm";
const actionlintCmd = isWin ? "actionlint.exe" : "actionlint";

const ALL_TARGETS: Target[] = ["ts", "md", "svelte", "yml", "types", "dead", "design"];

const TASKS: CheckTask[] = [
  // TS / JS: Biome
  {
    id: "biome",
    name: "Biome",
    targets: ["ts", "md", "yml"],
    mode: "check_and_lint",
    command: pnpmCmd,
    args: ["exec", "biome", "check"],
    supportsFiles: true,
  },
  {
    id: "biome-fix",
    name: "Biome fix",
    targets: ["ts", "md", "yml"],
    mode: "fix",
    command: pnpmCmd,
    args: [
      "exec",
      "biome",
      "check",
      "--write",
      "--no-errors-on-unmatched",
      "--files-ignore-unknown=true",
    ],
    supportsFiles: true,
  },
  // Svelte: Dprint
  {
    id: "dprint-check",
    name: "Dprint",
    targets: ["svelte"],
    mode: "check",
    command: pnpmCmd,
    args: ["exec", "dprint", "check", "--allow-no-files"],
    supportsFiles: true,
  },
  {
    id: "dprint-fix",
    name: "Dprint fix",
    targets: ["svelte"],
    mode: "fix",
    command: pnpmCmd,
    args: ["exec", "dprint", "fmt", "--allow-no-files"],
    supportsFiles: true,
  },
  // Types: Svelte Check
  {
    id: "svelte-check",
    name: "Svelte Check",
    targets: ["types"],
    mode: "check_and_lint",
    command: pnpmCmd,
    args: ["exec", "svelte-check", "--tsconfig", "./tsconfig.check.json"],
  },
  // Actionlint (YAML)
  {
    id: "actionlint",
    name: "Actionlint",
    targets: ["yml"],
    mode: "check_and_lint",
    command: actionlintCmd,
    args: [],
  },
  // Dead code & dependency hygiene (Knip)
  {
    id: "knip",
    name: "Knip",
    targets: ["dead"],
    mode: "check_and_lint",
    command: pnpmCmd,
    args: ["exec", "knip", "--include", "dependencies,unlisted,files,binaries"],
  },
  // DESIGN.md lint
  {
    id: "designmd",
    name: "DESIGN.md lint",
    targets: ["design"],
    mode: "check_and_lint",
    command: pnpmCmd,
    args: ["exec", "designmd", "lint", "DESIGN.md"],
  },
];

function printHelp(): void {
  console.log(`Usage: pnpm check [targets...] [flags]
       pnpm fix [targets...] [flags]

Modes:
  --check               Run all validation checks (lint + format checks, default)
  --fix                 Run code formatters and auto-fixers in place

Available targets:
  ts, --ts, js, --js    TypeScript & JavaScript (Biome)
  md, --md, markdown    Markdown (Biome)
  svelte, --svelte      Svelte (Dprint)
  yml, --yml, yaml      YAML & GitHub Actions (Biome, Actionlint)
  types, --types        Type checking (svelte-check)
  dead, --dead          Dead code & dependency hygiene (Knip)
  design, --design      DESIGN.md lint (designmd)
  all, --all            All checks (default)

Flags:
  -v, --verbose         Show verbose output (display passing checks)
  -h, --help            Show this help guide
  --files <paths...>    Scope file-aware tools to these paths (Git hooks pass staged files)

Examples:
  pnpm check            # Run all checks in parallel (warnings and errors only)
  pnpm check --dead     # Run dead code & dependency hygiene only
  pnpm check --types    # Run svelte-check only
  pnpm check --ts       # Run Biome only
  pnpm fix --md         # Auto-format Markdown files
  pnpm check -v         # Run all checks and show individual task timings
`);
}

function parseArgs(
  args: string[],
): { mode: Mode; targets: Set<Target>; verbose: boolean; files: string[] } | null {
  let mode: Mode | null = null;
  const targets = new Set<Target>();
  let verbose = false;

  // A trailing file list narrows file-capable tasks (used by Git hooks to scope
  // formatting to staged files). Accepted as `--files a b` or `-- a b`.
  const separator = args.indexOf("--");
  const filesFlag = args.indexOf("--files");
  const fileStart = separator !== -1 ? separator : filesFlag;
  const flags = fileStart === -1 ? args : args.slice(0, fileStart);
  const files = fileStart === -1 ? [] : args.slice(fileStart + 1);

  for (const arg of flags) {
    if (arg === "-h" || arg === "--help") {
      printHelp();
      process.exit(0);
    } else if (arg === "-v" || arg === "--verbose") {
      verbose = true;
    } else if (arg === "--check") {
      mode = "check";
    } else if (arg === "--fix") {
      mode = "fix";
    } else if (arg === "ts" || arg === "--ts" || arg === "js" || arg === "--js") {
      targets.add("ts");
    } else if (arg === "md" || arg === "--md" || arg === "markdown" || arg === "--markdown") {
      targets.add("md");
    } else if (arg === "svelte" || arg === "--svelte") {
      targets.add("svelte");
    } else if (arg === "yml" || arg === "--yml" || arg === "yaml" || arg === "--yaml") {
      targets.add("yml");
    } else if (arg === "types" || arg === "--types") {
      targets.add("types");
    } else if (arg === "dead" || arg === "--dead") {
      targets.add("dead");
    } else if (arg === "design" || arg === "--design") {
      targets.add("design");
    } else if (arg === "all" || arg === "--all") {
      for (const t of ALL_TARGETS) targets.add(t);
    } else {
      console.error(`\x1b[31mError:\x1b[0m Unsupported argument: "${arg}"\n`);
      printHelp();
      process.exit(1);
    }
  }

  const selectedMode = mode ?? "check";
  const selectedTargets = targets.size > 0 ? targets : new Set(ALL_TARGETS);

  return { mode: selectedMode, targets: selectedTargets, verbose, files };
}

function selectTasks(mode: Mode, targets: Set<Target>): { tasks: CheckTask[]; label: string } {
  const matchedTasks: CheckTask[] = [];
  const seenIds = new Set<string>();

  for (const task of TASKS) {
    const modeMatches =
      (mode === "check" && (task.mode === "check" || task.mode === "check_and_lint")) ||
      (mode === "fix" && task.mode === "fix");

    if (!modeMatches) {
      continue;
    }

    const targetMatches = task.targets.some((t) => targets.has(t));
    if (!targetMatches) {
      continue;
    }

    if (!seenIds.has(task.id)) {
      seenIds.add(task.id);
      matchedTasks.push(task);
    }
  }

  const modeLabel = mode === "fix" ? "fixes and formatters" : "checks";

  return { tasks: matchedTasks, label: modeLabel };
}

interface TaskResult {
  id: string;
  name: string;
  code: number | null;
  output: string;
  durationMs: number;
}

function getLogLevelArgs(taskId: string, verbose: boolean): string[] {
  const level = verbose ? "info" : "warn";
  switch (taskId) {
    case "biome":
    case "biome-fix":
      return [`--diagnostic-level=${level}`];
    case "dprint-fix":
      return [`--log-level=${level}`];
    default:
      return [];
  }
}

function getWarningOutput(taskId: string, output: string): string {
  const trimmed = output.trimEnd();
  if (!trimmed) return "";

  if (taskId === "svelte-check") {
    return trimmed
      .split("\n")
      .filter((line) => / (WARNING|ERROR) /.test(line))
      .join("\n");
  }

  if (taskId === "biome" || taskId === "biome-fix") {
    return trimmed
      .split("\n")
      .filter(
        (line) =>
          !/^Checked \d+ files? in .+\. (?:No fixes applied\.|Fixed \d+ files?\.)$/.test(
            line.trim(),
          ) && !/^Found \d+ (?:errors?|warnings?|info)\.$/.test(line.trim()),
      )
      .join("\n")
      .trim();
  }

  if (taskId === "designmd") {
    try {
      const parsed = JSON.parse(trimmed) as {
        findings?: Array<{ severity?: string }>;
      };
      const findings = (parsed.findings ?? []).filter((finding) => finding.severity !== "info");
      if (findings.length === 0) return "";
      return JSON.stringify({ ...parsed, findings }, null, 2);
    } catch {
      return trimmed;
    }
  }

  return trimmed;
}

async function runTask(task: CheckTask, files: string[], verbose: boolean): Promise<TaskResult> {
  const startTime = Date.now();
  const baseSteps: CommandStep[] =
    task.steps ?? (task.command ? [{ command: task.command, args: task.args ?? [] }] : []);
  const logLevelArgs = getLogLevelArgs(task.id, verbose);
  // File-capable tools accept explicit paths, so `-- <files>` scopes them.
  const steps: CommandStep[] =
    task.supportsFiles && files.length > 0
      ? baseSteps.map((step) => ({
          ...step,
          args: [...step.args, ...logLevelArgs, ...files],
        }))
      : baseSteps.map((step) => ({
          ...step,
          args: [...step.args, ...logLevelArgs],
        }));
  let combinedOutput = "";

  for (const step of steps) {
    const isCmdOrBat = isWin && /\.(cmd|bat)$/i.test(step.command);
    const { promise, resolve } = Promise.withResolvers<number | null>();
    let stepOutput = "";
    const cmdLine =
      step.args.length > 0
        ? `${step.command} ${step.args.map((a) => (a.includes(" ") ? `"${a}"` : a)).join(" ")}`
        : step.command;

    const child = isCmdOrBat
      ? spawn(cmdLine, {
          shell: true,
          stdio: ["ignore", "pipe", "pipe"],
        })
      : spawn(step.command, step.args, {
          stdio: ["ignore", "pipe", "pipe"],
        });

    child.stdout?.on("data", (chunk: Buffer) => {
      stepOutput += chunk.toString();
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      stepOutput += chunk.toString();
    });

    child.on("error", (err: Error) => {
      stepOutput += `\nFailed to start ${step.command}: ${err.message}\n`;
      combinedOutput += stepOutput;
      resolve(1);
    });

    child.on("close", (exitCode) => {
      combinedOutput += stepOutput;
      resolve(exitCode);
    });
    const code = await promise;

    if (code !== 0) {
      return {
        id: task.id,
        name: task.name,
        code,
        output: combinedOutput,
        durationMs: Date.now() - startTime,
      };
    }
  }

  return {
    id: task.id,
    name: task.name,
    code: 0,
    output: combinedOutput,
    durationMs: Date.now() - startTime,
  };
}

async function main(): Promise<void> {
  const startTime = Date.now();
  const parsed = parseArgs(process.argv.slice(2));
  if (!parsed) return;

  const { tasks, label } = selectTasks(parsed.mode, parsed.targets);
  const results = await Promise.all(
    tasks.map((task) => runTask(task, parsed.files, parsed.verbose)),
  );
  const totalDuration = ((Date.now() - startTime) / 1000).toFixed(2);

  let failureCount = 0;

  for (const res of results) {
    if (res.code !== 0) {
      failureCount++;
      console.error(`\x1b[31mFAIL\x1b[0m ${res.name} (${res.durationMs}ms)`);
      if (res.output.trim().length > 0) {
        console.error(res.output.trimEnd());
      }
    } else if (parsed.verbose) {
      console.log(`\x1b[32mPASS\x1b[0m ${res.name} (${res.durationMs}ms)`);
      if (res.output.trim().length > 0) {
        console.log(res.output.trimEnd());
      }
    } else {
      const warningOutput = getWarningOutput(res.id, res.output);
      if (warningOutput) {
        console.warn(`\x1b[33mWARN\x1b[0m ${res.name} (${res.durationMs}ms)`);
        console.warn(warningOutput);
      }
    }
  }

  if (failureCount > 0) {
    console.error(
      `\n\x1b[31m✗\x1b[0m ${failureCount} of ${tasks.length} ${label} failed in ${totalDuration}s`,
    );
    process.exit(1);
  } else {
    console.log(`\x1b[32m✓\x1b[0m All ${tasks.length} ${label} passed in ${totalDuration}s`);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
