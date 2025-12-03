import type { Subprocess } from "bun";
import chalk from "chalk";
import { watch } from "fs";

const dayNum = Number(Bun.argv[2]);

if (isNaN(dayNum)) {
  console.error(
    "Invalid day number provided. Please provide a valid numeric argument.",
  );
  process.exit(1);
}

const dayStr = dayNum.toString().padStart(2, "0");

// Fetch puzzle input if it doesn't exist
const inputFile = Bun.file(`src/day${dayStr}-input.txt`);
if (!(await inputFile.exists())) {
  const sessionKey = Bun.env.AOC_SESSION_KEY;
  if (!sessionKey) {
    console.error("AOC_SESSION_KEY not found in environment variables.");
    process.exit(1);
  }

  const url = `https://adventofcode.com/2025/day/${dayNum}/input`;
  const response = await fetch(url, {
    headers: {
      Cookie: `session=${sessionKey}`,
    },
  });

  if (!response.ok) {
    console.error(
      `Failed to fetch input: ${response.status} ${response.statusText}`,
    );
    process.exit(1);
  }

  const input = await response.text();
  await Bun.write(inputFile, input);
  console.log(`Downloaded input to day${dayStr}-input.txt`);
} else {
  console.log(`day${dayStr}-input.txt already exists.`);
}

// Create day file from template if it doesn't exist
const dayFilePath = `src/day${dayStr}.ts`;
const file = Bun.file(dayFilePath);
if (!(await file.exists())) {
  const template = Bun.file("template.ts");
  const templateContent = await template.text();
  await Bun.write(file, templateContent);
  console.log(`Created ${file.name} from template.`);
} else {
  console.log(`${file.name} already exists.`);
}

// Read the puzzle input
const puzzleInput = await inputFile.text();

let currentProcess: Subprocess | null = null;

function runSolutions() {
  // Kill any existing process
  if (currentProcess) {
    currentProcess.kill();
    currentProcess = null;
  }

  console.clear();
  console.log(`\n${chalk.cyan.bold("-".repeat(32))}`);
  console.log(chalk.cyan.bold(`  Advent of Code 2025 - Day ${dayNum}`));
  console.log(`${chalk.cyan.bold("-".repeat(32))}\n`);

  // Spawn a subprocess to run the solutions
  currentProcess = Bun.spawn(
    ["bun", "run", "solution-runner.ts", dayFilePath, puzzleInput, String(dayNum)],
    {
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
      onExit: () => {
        currentProcess = null;
        console.log(
          chalk.dim(`\nWatching ${dayFilePath} for changes... (Ctrl+C to exit)`),
        );
      },
    },
  );
}

// Initial run
runSolutions();

watch(dayFilePath, () => {
  runSolutions();
});
