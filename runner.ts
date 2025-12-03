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
const file = Bun.file(`src/day${dayStr}.ts`);
if (!(await file.exists())) {
  const template = Bun.file("template.ts");
  const templateContent = await template.text();
  await Bun.write(file, templateContent);
  console.log(`Created ${file.name} from template.`);
} else {
  console.log(`${file.name} already exists.`);
}
