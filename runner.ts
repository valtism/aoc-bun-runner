import type { Subprocess } from "bun";
import chalk from "chalk";
import { watch } from "fs";

const resultsPath = "results.json";
const aocStartYear = 2015;

type Results = {
  year: number;
  days: unknown[];
};

async function selectYear(): Promise<number> {
  const currentYear = new Date().getFullYear();
  const years = Array.from(
    { length: currentYear - aocStartYear + 1 },
    (_, i) => aocStartYear + i,
  );
  let selectedIndex = years.length - 1; // Start at current year

  // Hide cursor
  process.stdout.write("\x1b[?25l");

  const renderMenu = () => {
    // Clear previous render
    process.stdout.write(`\x1b[${years.length + 2}A\x1b[J`);

    console.log(chalk.cyan.bold("\nSelect Advent of Code year:\n"));
    for (let i = 0; i < years.length; i++) {
      const year = years[i];
      if (i === selectedIndex) {
        console.log(chalk.cyan.bold(`  ▸ ${year}`));
      } else {
        console.log(chalk.dim(`    ${year}`));
      }
    }
  };

  // Initial render
  console.log(chalk.cyan.bold("\nSelect Advent of Code year:\n"));
  for (let i = 0; i < years.length; i++) {
    const year = years[i];
    if (i === selectedIndex) {
      console.log(chalk.cyan.bold(`  ▸ ${year}`));
    } else {
      console.log(chalk.dim(`    ${year}`));
    }
  }

  return new Promise((resolve) => {
    process.stdin.setRawMode(true);
    process.stdin.resume();

    const onKeypress = (data: Buffer) => {
      const key = data.toString();

      if (key === "\x1b[A" || key === "k") {
        // Up arrow or k
        selectedIndex = Math.max(0, selectedIndex - 1);
        renderMenu();
      } else if (key === "\x1b[B" || key === "j") {
        // Down arrow or j
        selectedIndex = Math.min(years.length - 1, selectedIndex + 1);
        renderMenu();
      } else if (key === "\r" || key === "\n") {
        // Enter
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdin.removeListener("data", onKeypress);
        process.stdout.write("\x1b[?25h"); // Show cursor
        console.log();
        resolve(years[selectedIndex]!);
      } else if (key === "\x03") {
        // Ctrl+C
        process.stdout.write("\x1b[?25h"); // Show cursor
        process.exit(0);
      }
    };

    process.stdin.on("data", onKeypress);
  });
}

async function getOrCreateYear(): Promise<number> {
  const resultsFile = Bun.file(resultsPath);

  if (await resultsFile.exists()) {
    const results: Results = await resultsFile.json();
    return results.year;
  }

  const year = await selectYear();
  const results: Results = { year, days: [] };
  await Bun.write(resultsPath, JSON.stringify(results, null, 2) + "\n");
  console.log(chalk.green(`Created ${resultsPath} for year ${year}`));

  return year;
}

const aocYear = await getOrCreateYear();

const dayNum = Number(Bun.argv[2]);

if (isNaN(dayNum)) {
  console.error("Invalid day number. Please provide a valid numeric argument.");
  process.exit(1);
}

const dayStr = dayNum.toString().padStart(2, "0");
const dayFilePath = `src/day${dayStr}.ts`;
const inputFilePath = `src/day${dayStr}-input.txt`;

// Fetch puzzle input if it doesn't exist
const inputFile = Bun.file(inputFilePath);
if (!(await inputFile.exists())) {
  const sessionKey = Bun.env.AOC_SESSION_KEY;
  if (!sessionKey) {
    console.error("AOC_SESSION_KEY not found in environment variables.");
    process.exit(1);
  }

  const response = await fetch(
    `https://adventofcode.com/${aocYear}/day/${dayNum}/input`,
    { headers: { Cookie: `session=${sessionKey}` } },
  );

  if (!response.ok) {
    console.error(
      `Failed to fetch input: ${response.status} ${response.statusText}`,
    );
    process.exit(1);
  }

  await Bun.write(inputFile, await response.text());
  console.log(`Downloaded input to ${inputFilePath}`);
} else {
  console.log(`${inputFilePath} already exists.`);
}

// Create day file from template if it doesn't exist
const dayFile = Bun.file(dayFilePath);
if (!(await dayFile.exists())) {
  const template = await Bun.file("template.ts").text();
  await Bun.write(dayFile, template);
  console.log(`Created ${dayFilePath} from template.`);
} else {
  console.log(`${dayFilePath} already exists.`);
}

const puzzleInput = await inputFile.text();

let currentProcess: Subprocess | null = null;

function runSolutions() {
  if (currentProcess) {
    currentProcess.kill();
    currentProcess = null;
  }

  console.clear();
  console.log(`\n${chalk.cyan.bold("-".repeat(32))}`);
  console.log(chalk.cyan.bold(`  Advent of Code ${aocYear} - Day ${dayNum}`));
  console.log(`${chalk.cyan.bold("-".repeat(32))}\n`);

  currentProcess = Bun.spawn(
    [
      "bun",
      "run",
      "solution-runner.ts",
      dayFilePath,
      puzzleInput,
      String(dayNum),
    ],
    {
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
      onExit: () => {
        currentProcess = null;
        console.log(
          chalk.dim(
            `\nWatching ${dayFilePath} for changes... (Ctrl+C to exit)`,
          ),
        );
      },
    },
  );
}

runSolutions();

watch(dayFilePath, runSolutions);
