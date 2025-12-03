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

type Test = { input: string; expected: unknown };
type Part = { tests: Test[]; solution: (input: string) => unknown };
type Run = { part1: Part; part2: Part; onlyTests: boolean };

async function runSolutions() {
  console.clear();
  console.log(`\n${"=".repeat(50)}`);
  console.log(`Running Day ${dayNum}`);
  console.log(`${"=".repeat(50)}\n`);

  try {
    // Use a cache-busting query to force re-import
    const module = await import(`./${dayFilePath}?t=${Date.now()}`);
    const run: Run = module.run;

    for (const partName of ["part1", "part2"] as const) {
      const part = run[partName];
      console.log(`--- ${partName.toUpperCase()} ---`);

      // Run tests
      let allTestsPassed = true;
      if (part.tests.length > 0) {
        for (let i = 0; i < part.tests.length; i++) {
          const test = part.tests[i]!;
          const result = part.solution(test.input);
          const passed = result === test.expected;
          if (passed) {
            console.log(`  Test ${i + 1}: ✓ Passed`);
          } else {
            console.log(`  Test ${i + 1}: ✗ Failed`);
            console.log(`    Expected: ${test.expected}`);
            console.log(`    Got: ${result}`);
            allTestsPassed = false;
          }
        }
      } else {
        console.log("  No tests defined");
      }

      // Run solution on puzzle input (unless onlyTests is true)
      if (!run.onlyTests) {
        const start = performance.now();
        const result = part.solution(puzzleInput);
        const elapsed = (performance.now() - start).toFixed(2);
        console.log(`  Result: ${result} (${elapsed}ms)`);
      }
      console.log();
    }
  } catch (error) {
    console.error("Error running solutions:", error);
  }
}

// Initial run
await runSolutions();

console.log(`Watching ${dayFilePath} for changes... (Ctrl+C to exit)\n`);

watch(dayFilePath, async () => {
  await runSolutions();
});
