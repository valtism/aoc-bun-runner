// This file is spawned as a subprocess by runner.ts
// It can be killed if it gets stuck in an infinite loop

import chalk from "chalk";
import * as readline from "readline";

const dayFilePath = Bun.argv[2];
const puzzleInput = Bun.argv[3];
const dayNum = Bun.argv[4];

if (!dayFilePath || !puzzleInput || !dayNum) {
  console.error("Missing arguments");
  process.exit(1);
}

const dayIndex = parseInt(dayNum) - 1;

type Test = { input: string; expected: unknown };
type Part = { tests: Test[]; solution: (input: string) => unknown };
type Run = { part1: Part; part2: Part; onlyTests: boolean };

type PartResult = {
  result: string | null;
  attempts: string[];
  time: number | null;
};

type DayResult = {
  part1: PartResult;
  part2: PartResult;
};

type Results = {
  year: number;
  days: DayResult[];
};

const resultsPath = "results.json";

async function loadResults(): Promise<Results> {
  const file = Bun.file(resultsPath);
  if (await file.exists()) {
    return await file.json();
  }
  return { year: 2025, days: [] };
}

async function saveResults(results: Results): Promise<void> {
  await Bun.write(resultsPath, JSON.stringify(results, null, 2) + "\n");
}

function ensureDayExists(results: Results, dayIdx: number): void {
  while (results.days.length <= dayIdx) {
    results.days.push({
      part1: { result: null, attempts: [], time: null },
      part2: { result: null, attempts: [], time: null },
    });
  }
}

function getPartResult(results: Results, dayIdx: number, part: 1 | 2): PartResult {
  ensureDayExists(results, dayIdx);
  return part === 1 ? results.days[dayIdx]!.part1 : results.days[dayIdx]!.part2;
}

async function submitAnswer(
  part: 1 | 2,
  answer: string,
  timeMs: number,
): Promise<void> {
  const results = await loadResults();
  const partResult = getPartResult(results, dayIndex, part);

  // Check if already solved
  if (partResult.result !== null) {
    console.log(chalk.yellow(`\n⚠ Part ${part} already solved with: ${partResult.result}`));
    return;
  }

  // Check if this answer was already attempted
  if (partResult.attempts.includes(answer)) {
    console.log(chalk.yellow(`\n⚠ Already tried "${answer}" - it was incorrect`));
    return;
  }

  const sessionKey = Bun.env.AOC_SESSION_KEY;
  if (!sessionKey) {
    console.error(chalk.red("AOC_SESSION_KEY not found"));
    return;
  }

  console.log(chalk.cyan(`\nSubmitting Part ${part} answer: ${answer}...`));

  const response = await fetch(
    `https://adventofcode.com/2025/day/${dayNum}/answer`,
    {
      method: "POST",
      headers: {
        Cookie: `session=${sessionKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: `level=${part}&answer=${encodeURIComponent(answer)}`,
    },
  );

  const html = await response.text();

  // Parse the response message
  if (html.includes("That's the right answer")) {
    console.log(chalk.green.bold("✓ Correct!"));
    partResult.result = answer;
    partResult.time = parseFloat(timeMs.toPrecision(3));
    await saveResults(results);
  } else if (html.includes("That's not the right answer")) {
    console.log(chalk.red.bold("✗ Wrong answer"));
    if (html.includes("too high")) {
      console.log(chalk.yellow("  Hint: Your answer is too high"));
    } else if (html.includes("too low")) {
      console.log(chalk.yellow("  Hint: Your answer is too low"));
    }
    partResult.attempts.push(answer);
    await saveResults(results);
  } else if (html.includes("You gave an answer too recently")) {
    const match = html.match(/You have (\d+)s left to wait/);
    const wait = match ? match[1] : "some time";
    console.log(chalk.yellow(`⏳ Rate limited. Wait ${wait}s before submitting again.`));
  } else if (html.includes("Did you already complete it")) {
    console.log(chalk.yellow("⚠ Already completed this part"));
    // Mark as solved if we didn't know about it
    if (partResult.result === null) {
      partResult.result = answer;
      partResult.time = parseFloat(timeMs.toPrecision(3));
      await saveResults(results);
    }
  } else {
    console.log(chalk.yellow("Unknown response from server"));
  }
}

function promptForSubmit(
  rl: readline.Interface,
  solutionResults: { part: 1 | 2; answer: string; timeMs: number }[],
) {
  if (solutionResults.length === 0) {
    rl.close();
    return;
  }

  const options = solutionResults.map((r) => `${r.part}`).join("/");
  rl.question(
    chalk.cyan(`\nSubmit answer? [${options}/n]: `),
    async (input) => {
      const choice = input.trim().toLowerCase();
      if (choice === "n" || choice === "") {
        rl.close();
        return;
      }

      const partNum = parseInt(choice);
      const result = solutionResults.find((r) => r.part === partNum);
      if (result) {
        await submitAnswer(result.part, result.answer, result.timeMs);
      } else {
        console.log(chalk.red("Invalid choice"));
      }

      promptForSubmit(rl, solutionResults);
    },
  );
}

const solutionResults: { part: 1 | 2; answer: string; timeMs: number }[] = [];

try {
  // Add query param for cache busting
  const module = await import(`./${dayFilePath}?t=${Date.now()}`);
  const run: Run = module.run;

  for (const partName of ["part1", "part2"] as const) {
    const part = run[partName];
    const partLabel = partName === "part1" ? "Part 1" : "Part 2";
    const partNum = partName === "part1" ? 1 : 2;
    console.log(chalk.yellow.bold(`--- ${partLabel} ---`));

    // Run tests
    if (part.tests.length > 0) {
      for (let i = 0; i < part.tests.length; i++) {
        const test = part.tests[i]!;
        const result = part.solution(test.input);
        const passed = result === test.expected;
        if (passed) {
          console.log(chalk.green(`  ✓ Test ${i + 1}: Passed`));
        } else {
          console.log(chalk.red(`  ✗ Test ${i + 1}: Failed`));
          console.log(`    ${chalk.dim("Expected:")} ${test.expected}`);
          console.log(`    ${chalk.dim("Got:     ")} ${chalk.red(String(result))}`);
        }
      }
    } else {
      console.log(chalk.dim("  No tests defined"));
    }

    // Run solution on puzzle input (unless onlyTests is true)
    if (!run.onlyTests) {
      const start = performance.now();
      const result = part.solution(puzzleInput);
      const timeMs = performance.now() - start;
      const elapsed = timeMs.toFixed(2);
      console.log(
        `  ${chalk.magenta.bold("Result:")} ${chalk.bold(String(result))} ${chalk.dim(`(${elapsed}ms)`)}`,
      );

      if (result !== undefined && result !== null) {
        solutionResults.push({ part: partNum as 1 | 2, answer: String(result), timeMs });
      }
    }
    console.log();
  }

  // Prompt for submission if we have results
  if (solutionResults.length > 0) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    promptForSubmit(rl, solutionResults);
  }
} catch (error) {
  console.error(chalk.red("Error running solutions:"), error);
}
