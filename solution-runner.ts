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

type Test = { input: string; expected: unknown };
type Part = { tests: Test[]; solution: (input: string) => unknown };
type Run = { part1: Part; part2: Part; onlyTests: boolean };

async function submitAnswer(part: 1 | 2, answer: string): Promise<void> {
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
  } else if (html.includes("That's not the right answer")) {
    console.log(chalk.red.bold("✗ Wrong answer"));
    if (html.includes("too high")) {
      console.log(chalk.yellow("  Hint: Your answer is too high"));
    } else if (html.includes("too low")) {
      console.log(chalk.yellow("  Hint: Your answer is too low"));
    }
  } else if (html.includes("You gave an answer too recently")) {
    const match = html.match(/You have (\d+)s left to wait/);
    const wait = match ? match[1] : "some time";
    console.log(chalk.yellow(`⏳ Rate limited. Wait ${wait}s before submitting again.`));
  } else if (html.includes("Did you already complete it")) {
    console.log(chalk.yellow("⚠ Already completed this part"));
  } else {
    console.log(chalk.yellow("Unknown response from server"));
  }
}

function promptForSubmit(rl: readline.Interface, results: { part: 1 | 2; answer: string }[]) {
  if (results.length === 0) {
    rl.close();
    return;
  }

  const options = results.map((r) => `${r.part}`).join("/");
  rl.question(
    chalk.cyan(`\nSubmit answer? [${options}/n]: `),
    async (input) => {
      const choice = input.trim().toLowerCase();
      if (choice === "n" || choice === "") {
        rl.close();
        return;
      }

      const partNum = parseInt(choice);
      const result = results.find((r) => r.part === partNum);
      if (result) {
        await submitAnswer(result.part, result.answer);
      } else {
        console.log(chalk.red("Invalid choice"));
      }

      promptForSubmit(rl, results);
    },
  );
}

const results: { part: 1 | 2; answer: string }[] = [];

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
      const elapsed = (performance.now() - start).toFixed(2);
      console.log(
        `  ${chalk.magenta.bold("Result:")} ${chalk.bold(String(result))} ${chalk.dim(`(${elapsed}ms)`)}`,
      );

      if (result !== undefined && result !== null) {
        results.push({ part: partNum as 1 | 2, answer: String(result) });
      }
    }
    console.log();
  }

  // Prompt for submission if we have results
  if (results.length > 0) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    promptForSubmit(rl, results);
  }
} catch (error) {
  console.error(chalk.red("Error running solutions:"), error);
}
