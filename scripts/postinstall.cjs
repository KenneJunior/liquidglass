const fs = require("node:fs");
const path = require("node:path");

function readPackageMetadata() {
  try {
    const packagePath = path.resolve(__dirname, "..", "package.json");
    const packageJson = JSON.parse(fs.readFileSync(packagePath, "utf8"));

    return {
      name: packageJson.name || "@kennejunior/liquidglass",
      version: packageJson.version || "unknown",
    };
  } catch {
    return {
      name: process.env.npm_package_name || "@kennejunior/liquidglass",
      version: process.env.npm_package_version || "unknown",
    };
  }
}

const { name, version } = readPackageMetadata();

const packageTitle = name
  .split("/")
  .pop()
  .replace(/[-_]/g, " ")
  .toUpperCase();

// --------------------------------------------------
// Terminal color support
// --------------------------------------------------

const forceColor = process.env.FORCE_COLOR;

const useColor =
  forceColor === "0"
    ? false
    : forceColor
      ? true
      : Boolean(
          process.stdout.isTTY &&
          process.env.TERM !== "dumb" &&
          !process.env.NO_COLOR
        );

const colors = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",

  cyan: "\x1b[36m",
  brightCyan: "\x1b[96m",
  green: "\x1b[32m",
  brightGreen: "\x1b[92m",
  yellow: "\x1b[33m",
  white: "\x1b[97m",
  gray: "\x1b[90m",
};

function paint(text, ...styles) {
  if (!useColor || styles.length === 0) return text;

  const prefix = styles.map((style) => colors[style] || "").join("");

  return `${prefix}${text}${colors.reset}`;
}

// --------------------------------------------------
// Banner content
// --------------------------------------------------

const rows = [
  {
    text: `◇ ${packageTitle}`,
    style: ["bold", "brightCyan"],
  },
  {
    text: `GLASSMORPHISM FOR THE MODERN WEB`,
    style: ["dim", "gray"],
  },

  { divider: true },

  {
    text: "✓  INSTALLATION COMPLETE",
    style: ["bold", "brightGreen"],
  },
  {
    text: `${name}  ·  v${version}`,
    style: ["dim", "gray"],
  },

  { text: "" },

  {
    text: "QUICK START",
    style: ["bold", "cyan"],
  },

  {
    text: "01  ADD THE STYLESHEET",
    style: ["bold", "white"],
  },
  {
    text: `    import "${name}/styles.css";`,
    style: ["green"],
  },

  { text: "" },

  {
    text: "02  IMPORT THE COMPONENT",
    style: ["bold", "white"],
  },
  {
    text: `    import { LiquidGlass } from "${name}";`,
    style: ["green"],
  },

  { divider: true },

  {
    text: "You're ready to build. Happy coding!",
    style: ["bold", "brightCyan"],
  },
];

// --------------------------------------------------
// Box rendering
// --------------------------------------------------

const contentWidth = Math.max(
  ...rows.filter((row) => !row.divider).map((row) => row.text.length)
);

const horizontalLine = "─".repeat(contentWidth + 4);

const border = {
  top: `╭${horizontalLine}╮`,
  middle: `├${horizontalLine}┤`,
  bottom: `╰${horizontalLine}╯`,
};

function renderRow(row) {
  if (row.divider) {
    return paint(border.middle, "cyan");
  }

  const content = row.text.padEnd(contentWidth);
  const styledContent = paint(content, ...(row.style || []));

  return [
    paint("│", "cyan"),
    `  ${styledContent}  `,
    paint("│", "cyan"),
  ].join("");
}

// --------------------------------------------------
// Output
// --------------------------------------------------

console.log("");

console.log(paint(border.top, "cyan"));

for (const row of rows) {
  console.log(renderRow(row));
}

console.log(paint(border.bottom, "cyan"));
console.log("");