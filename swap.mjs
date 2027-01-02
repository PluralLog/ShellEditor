// Choose which source folder build.mjs packages. Files are never moved.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const sources = { full: "src", bare: "src-bare", berry: "src-berry" };
const read = () => {
  try {
    const name = readFileSync(".source", "utf8").trim();
    return Object.hasOwn(sources, name) ? name : "full";
  } catch {
    return "full";
  }
};
export const active = () => sources[read()];
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const name = process.argv[2] ?? (read() === "full" ? "bare" : "full");
  if (!Object.hasOwn(sources, name)) {
    console.error("Use: npm run swap [full|bare|berry]");
    process.exit(1);
  }
  writeFileSync(".source", name + "\n");
  console.log(
    "Using " +
      sources[name] +
      " (" +
      name +
      "). Run npm run build to package it.",
  );
}
