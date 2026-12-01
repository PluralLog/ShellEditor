import test from "node:test";
import assert from "node:assert/strict";
import { build } from "./contract.mjs";

const files = {
  "home.html": "<main>Home</main>",
  "journal.html": "<p>Notes</p>",
};
const config = {
  name: "Test",
  palette: { background: "#ffffff", ink: "#000000", accent: "#335F52" },
  pages: { dashboard: "home.html" },
  permissions: [],
};
const project = (changes) =>
  build({ ...files, "config.json": JSON.stringify({ ...config, ...changes }) });

test("packages HTML without changing it", () => {
  const result = project({});
  assert.equal(result.version, 2);
  assert.equal(result.files["home.html"], files["home.html"]);
});
for (const [label, changes] of Object.entries({
  "missing page": { pages: { dashboard: "missing.html" } },
  "settings override": {
    pages: { dashboard: "home.html", settings: "home.html" },
  },
  "unknown permission": { permissions: ["delete"] },
  "insecure endpoint": {
    permissions: ["network"],
    endpoint: "http://example.org",
  },
  "invalid palette": { palette: {} },
}))
  test("rejects " + label, () => assert.throws(() => project(changes)));
test("counts bytes for the size limit", () => {
  assert.throws(
    () => build({ ...project({}).files, "style.css": "é".repeat(1060000) }),
    /2 MiB/,
  );
});

test("embeds flat resources and rejects paths", () => {
  const files = {
    ...project({}).files,
    "leaf.png": "data:image/png;base64,YQ==",
    "notes.txt": "Hello",
  };
  assert.deepEqual(build(files).files, files);
  assert.throws(() => build({ ...files, "../notes.txt": "outside" }));
});
