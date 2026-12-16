import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { build } from "./contract.mjs";
import { active } from "./swap.mjs";
const sourceDirectory = active();
const files = {};
for (const name of readdirSync(sourceDirectory)) {
  const extension = name.split(".").pop();
  if (!/^(html|js|css|json|txt|md|csv|png|jpe?g|gif|webp)$/.test(extension))
    continue;
  const isImage = /^(png|jpe?g|gif|webp)$/.test(extension);
  const bytes = readFileSync(sourceDirectory + "/" + name);
  if (isImage) {
    const imageType = extension === "jpg" ? "jpeg" : extension;
    files[name] =
      "data:image/" + imageType + ";base64," + bytes.toString("base64");
  } else {
    files[name] = bytes.toString("utf8");
  }
}
const result = build(files);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/shell.json", JSON.stringify(result));
console.log("Built dist/shell.json from " + sourceDirectory);
