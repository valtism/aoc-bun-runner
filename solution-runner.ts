// This file is spawned as a subprocess by runner.ts
// It can be killed if it gets stuck in an infinite loop

import chalk from "chalk";

const dayFilePath = Bun.argv[2];
const puzzleInput = Bun.argv[3];

if (!dayFilePath || !puzzleInput) {
  console.error("Missing arguments");
  process.exit(1);
}

type Test = { input: string; expected: unknown };
type Part = { tests: Test[]; solution: (input: string) => unknown };
type Run = { part1: Part; part2: Part; onlyTests: boolean };

try {
  // Add query param for cache busting
  const module = await import(`./${dayFilePath}?t=${Date.now()}`);
  const run: Run = module.run;

  for (const partName of ["part1", "part2"] as const) {
    const part = run[partName];
    const partLabel = partName === "part1" ? "Part 1" : "Part 2";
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
    }
    console.log();
  }
} catch (error) {
  console.error(chalk.red("Error running solutions:"), error);
}
