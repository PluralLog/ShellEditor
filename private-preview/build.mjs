import {readFileSync,writeFileSync,readdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
execFileSync(process.execPath, ["build.mjs"], {cwd:root});
const pkg = JSON.parse(readFileSync(root + "dist/shell.json"));
const config = JSON.parse(pkg.files["config.json"]);
if (!pkg.files["berrytree.json"]) throw Error("Select the berry source first.");
config.name += " (client preview)";
config.permissions.push("assets", "assets.pick", "assets.remove","storage.keys","profiles.save","profileArt","reminders","reminders.add","reminders.remove");
pkg.files["config.json"] = JSON.stringify(config);
pkg.files["main.js"] += "\n" + readFileSync(root + "private-preview/extension.js","utf8");
const spec = JSON.parse(pkg.files["berrytree.json"]);
const mime = {mp3:"audio/mpeg",ogg:"audio/ogg",wav:"audio/wav",woff2:"font/woff2"};
for (const file of readdirSync(root + "src-berry")) {
  const match = /^([A-Za-z0-9_-]+)\.(mp3|ogg|wav|woff2)$/.exec(file);
  if (!match) continue;
  const [,name,ext] = match;
  const data = "data:" + mime[ext] + ";base64," + readFileSync(root + "src-berry/" + file).toString("base64");
  if (ext === "woff2") {
    pkg.files["style.css"] += "\n@font-face{font-family:'" + name + "';src:url('" + data + "') format('woff2')}";
    if (!spec.fonts.includes(name)) spec.fonts.push(name);
  } else pkg.files[file] = data;
}
pkg.files["berrytree.json"] = JSON.stringify(spec);
const output = JSON.stringify(pkg);
if (Buffer.byteLength(output) > 2097152) throw Error("Preview package exceeds 2 MiB.");
writeFileSync(root + "private-preview/shell.json", output);
