import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./contract.mjs";

const files = Object.fromEntries(
  readdirSync("src").map((n) => [n, readFileSync("src/" + n, "utf8")]),
);
const config = JSON.parse(files["config.json"]);
const handle = Function(files["main.js"] + "\nreturn handle")();
const run = (page, data = {}, event = "load", state, fields = {}) =>
  JSON.parse(
    JSON.stringify(
      handle({ page, event, data, state, fields, resources: files }),
    ),
  );
const part = (r, target) => r.updates.find((u) => u.target === target)?.html;
const hour = 3600000;
const now = Date.now();
const sample = () => ({
  members: [
    { id: "a", name: "Ash" },
    { id: "b", name: "Bo <b>" },
    { id: "c", name: "Cy" },
  ],
  profiles: [
    { id: "a", name: "Ash", role: "Host", color: "#335F52" },
    { id: "b", name: "Bo <b>" },
    { id: "c", name: "Cy" },
  ],
  history: [
    {
      id: "h2",
      memberId: "a",
      cofronterIds: ["b"],
      participantStates: { b: "co_conscious" },
      startTime: now - hour,
      endTime: null,
      notes: "Calm",
    },
    {
      id: "h1",
      memberId: "c",
      cofronterIds: [],
      startTime: now - 3 * hour,
      endTime: now - hour,
    },
  ],
  front: ["Ash"],
  journalEntries: [
    {
      id: "j",
      text: "</textarea><button>",
      authorIds: ["a"],
      tags: ["x"],
      timestamp: now,
    },
  ],
  channels: [{ id: "k", name: "Cafe" }],
  messages: [
    {
      id: "m",
      channelId: "k",
      text: "hello",
      authorId: "a",
      timestamp: now,
      reactions: [],
      pinned: false,
    },
  ],
  frontMessages: [
    {
      id: "n",
      fromMemberId: "c",
      toMemberId: "a",
      text: "Drink water",
      createdAt: now,
      read: false,
    },
  ],
  pollDetails: [
    {
      id: "p",
      question: "Tea?",
      options: ["Yes", "No"],
      tallies: [1, 0],
      allowUnknownVotes: true,
      closed: false,
    },
  ],
  pollVotes: [{ id: "p", votes: { a: 0 } }],
  folders: [{ id: "f", name: "Inner", memberIds: ["a"] }],
  headspaces: [],
  fields: [{ id: "q", name: "Likes", fieldType: "text" }],
  fieldValues: [{ id: "a", values: { q: "Rain" } }],
  relationships: [
    {
      id: "a",
      relationships: [{ id: "r", targetMemberId: "b", type: "Friend" }],
    },
  ],
  memberTemplate: [{}],
  storage: { other: 1 },
});

test("pages build, link and only target elements they contain, with or without data", () => {
  build(files);
  for (const [page, file] of Object.entries(config.pages)) {
    for (const [, key] of files[file].matchAll(/data-page="([^"]+)"/g))
      assert.ok(config.pages[key], key);
    for (const data of [
      {},
      sample(),
      { ...sample(), route: { name: "memberDetail", id: "a" } },
    ]) {
      const r = run(page, data);
      assert.ok(!r.op);
      for (const u of r.updates) {
        assert.ok(
          files[file].includes('id="' + u.target + '"'),
          page + " " + u.target,
        );
        assert.doesNotMatch(
          u.html,
          /undefined|NaN|\[object|Bo <b>/,
          page + " " + u.target,
        );
      }
    }
  }
});
test("every operation in the markup has a permission", () => {
  for (const [page, file] of Object.entries(config.pages)) {
    const states = [undefined, { open: { page, memberId: "a" } }];
    const html =
      files[file] +
      states
        .map((s) =>
          run(page, sample(), "load", s)
            .updates.map((u) => u.html)
            .join(""),
        )
        .join("");
    for (const [, op] of html.matchAll(/data-action="([^"]+)"/g))
      assert.ok(config.permissions.includes(op), op);
  }
});
test("home shows the front, its notes and quick switches", () => {
  const r = run("dashboard", sample());
  assert.match(part(r, "summary"), /Ash[\s\S]*Co-conscious/);
  assert.match(part(r, "inbox"), /Drink water/);
  assert.match(part(r, "quick"), /data-action="switch"[\s\S]*value="c"/);
});
test("a switch carries roles and never repeats the main fronter", () => {
  const r = run(
    "switching",
    sample(),
    "startFront",
    {},
    {
      memberId: "a",
      with_a: "fronting",
      with_b: "co_conscious",
      with_c: "",
      label: "",
      notes: " Hi ",
    },
  );
  assert.deepEqual(
    [r.op, r.fields],
    [
      "front.start",
      {
        memberId: "a",
        cofronterIds: ["b"],
        participantStates: { b: "co_conscious" },
        notes: "Hi",
      },
    ],
  );
});
test("past switches validate times and edits send only changed times", () => {
  const f = {
    memberId: "a",
    start: "2024-01-01T10:00",
    end: "2024-01-01T09:00",
  };
  const bad = run("history", sample(), "pastFront", {}, f);
  assert.ok(!bad.op);
  assert.match(part(bad, "notice"), /after the start/);
  const good = run(
    "history",
    sample(),
    "pastFront",
    {},
    { ...f, end: "2024-01-01T11:00" },
  );
  assert.equal(good.fields.endTime - good.fields.startTime, hour);
  const open = run(
    "history",
    sample(),
    "edit",
    run("history", sample()).state,
    { id: "h1" },
  );
  const start = part(open, "records").match(/name="start" value="([^"]+)"/)[1];
  const end = part(open, "records").match(/name="end" value="([^"]+)"/)[1];
  const saved = run("history", sample(), "editFront", open.state, {
    id: "h1",
    memberId: "b",
    start,
    end,
  });
  assert.deepEqual(saved.fields, {
    id: "h1",
    memberId: "b",
    cofronterIds: [],
    participantStates: {},
  });
});
test("refresh keeps drafts, and a confirmed save clears the composer once", () => {
  const data = sample();
  let r = run("switching", data);
  assert.equal(
    part(run("switching", data, "refresh", r.state), "switcher"),
    undefined,
  );
  r = run("journal", data);
  data.receipt = { op: "journalEntries.add", ok: false, sequence: 1 };
  r = run("journal", data, "refresh", r.state);
  assert.ok(!r.updates.some((u) => u.target === "entry"));
  data.receipt = { op: "journalEntries.add", ok: true, sequence: 2 };
  r = run("journal", data, "refresh", r.state);
  assert.ok(r.updates.some((u) => u.target === "entry" && u.value === ""));
  assert.ok(
    !run("journal", data, "refresh", r.state).updates.some(
      (u) => u.target === "entry",
    ),
  );
});
test("an open edit survives other records changing", () => {
  const data = sample();
  const r = run("chat", data, "edit", run("chat", data).state, { id: "m" });
  data.messages.unshift({
    id: "m2",
    channelId: "k",
    text: "new",
    timestamp: now,
  });
  assert.equal(
    part(run("chat", data, "refresh", r.state), "thread"),
    undefined,
  );
});
test("journal text is escaped and edits send only changes", () => {
  const data = sample();
  const r = run("journal", data, "edit", run("journal", data).state, {
    id: "j",
  });
  assert.match(part(r, "records"), /&lt;\/textarea&gt;/);
  const saved = run("journal", data, "editEntry", r.state, {
    id: "j",
    text: data.journalEntries[0].text,
    by_a: "on",
    tags: "x, y",
    emotion: "",
  });
  assert.deepEqual(saved.fields, { id: "j", tags: ["x", "y"] });
});
test("polls, chat and preferences return the right operations", () => {
  assert.equal(
    run("polls", sample(), "vote", {}, { id: "p", memberId: "", option: "1" })
      .op,
    "polls.voteUnknown",
  );
  assert.deepEqual(
    run("polls", sample(), "addPoll", {}, { question: "Q", options: "A\nB\nA" })
      .fields.options,
    ["A", "B"],
  );
  assert.equal(
    run("chat", sample(), "send", {}, { text: "hi", authorId: "a" }).fields
      .channelId,
    "k",
  );
  assert.deepEqual(
    run("tools", sample(), "greet", {}, { greeting: " Hi " }).fields,
    { other: 1, greeting: "Hi" },
  );
});
test("insights leave co-conscious time out of front time", () => {
  const html = part(run("analytics", sample()), "summary");
  assert.match(html, /Cy<\/span><span>2 h 0 min · 1×/);
  assert.doesNotMatch(html, /Bo/);
});
test("large records stay within the result limit", () => {
  const data = sample();
  data.journalEntries = Array.from({ length: 50 }, (_, i) => ({
    id: "" + i,
    text: '"&'.repeat(16000),
    timestamp: now,
    authorIds: [],
  }));
  data.members = Array.from({ length: 400 }, (_, i) => ({
    id: "x" + i,
    name: "&".repeat(120),
  }));
  data.profiles = undefined;
  for (const page of Object.keys(config.pages)) {
    const first = run(page, data);
    assert.ok(JSON.stringify(first).length < 131072, page);
    assert.ok(
      JSON.stringify(run(page, data, "edit", first.state, { id: "0" })).length <
        131072,
      page,
    );
  }
});
test("swap changes what is built and leaves both source folders alone", () => {
  const cwd = mkdtempSync(join(tmpdir(), "daybook-"));
  const node = (file, ...args) =>
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL(file, import.meta.url)), ...args],
      { cwd, stdio: "pipe" },
    );
  const built = () => (
    node("build.mjs"),
    JSON.parse(
      JSON.parse(readFileSync(join(cwd, "dist/shell.json"), "utf8")).files[
        "config.json"
      ],
    ).name
  );
  try {
    for (const dir of ["src", "src-bare"])
      cpSync(new URL(dir, import.meta.url), join(cwd, dir), {
        recursive: true,
      });
    assert.equal(built(), "Daybook");
    node("swap.mjs");
    assert.equal(built(), "My shell");
    node("swap.mjs");
    assert.equal(built(), "Daybook");
    node("swap.mjs", "bare");
    assert.equal(built(), "My shell");
    assert.throws(() => node("swap.mjs", "other"));
    assert.equal(
      readFileSync(join(cwd, "src/main.js"), "utf8"),
      files["main.js"],
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
