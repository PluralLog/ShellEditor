// Each event runs in a fresh worker. Views are pure functions returning parts:
// [element ID, HTML, key]. A part is only replaced when its key changes, so a
// refresh from System never wipes a form somebody is still filling in.
const LIMIT = 115000;
const ROLES = {
  fronting: "Co-fronting",
  co_conscious: "Co-conscious",
  passive_influence: "Passive influence",
};
const VIEWS = {
  dashboard,
  switching,
  history,
  members,
  journal,
  chat,
  notes,
  polls,
  analytics,
  organise,
  tools,
};
// Inputs to empty after System confirms a save.
const CLEARS = {
  "journal.add": ["entry"],
  "journalEntries.add": ["entry", "tags", "emotion"],
  "messages.send": ["message"],
  "frontMessages.send": ["note"],
  "polls.add": ["question", "options"],
};

function handle({
  page,
  event,
  fields = {},
  data = {},
  state,
  resources = {},
}) {
  if (!Object.hasOwn(VIEWS, page)) return;
  const old = state || {};
  const route = data.route ? JSON.stringify(data.route) : "";
  const s = {
    off: old.off || {},
    channelId: old.channelId,
    route,
    seq: data.receipt?.sequence,
    ui: old.ui || {},
    seen: old.seen || {},
  };
  if (event === "load") {
    s.seen = {};
    s.ui = old.open?.page === page ? old.open : {};
    if (route && route !== old.route) s.ui = fromRoute(data.route, s);
  }
  const c = context(data, s, resources);
  let notice = "";
  if (event !== "load" && event !== "refresh") {
    const result = Object.hasOwn(ACTIONS, event)
      ? ACTIONS[event](fields, c, s)
      : null;
    if (typeof result === "string") notice = result;
    else if (result) return { state: s, ...result };
  }
  const updates = [];
  // A receipt is reported once. Failed saves keep the draft.
  const saved =
    event === "refresh" && data.receipt?.ok !== false && s.seq !== old.seq;
  if (saved && page !== "history")
    for (const target of CLEARS[data.receipt?.op] || [])
      if (hasInput(page, target)) updates.push({ target, value: "" });
  if (
    saved &&
    [
      "journalEntries.update",
      "journal.update",
      "journal.delete",
      "journal.hide",
      "history.update",
      "history.delete",
      "messages.update",
    ].includes(data.receipt?.op)
  )
    delete s.ui.edit;
  if (saved && data.receipt?.op === "members.archive") s.ui = {};
  if (saved && data.receipt?.op === "profiles.add" && data.receipt.id)
    s.ui = { memberId: data.receipt.id };

  let room = LIMIT;
  for (let [target, html, key = html] of [
    ...VIEWS[page](c, s),
    ["notice", esc(notice)],
    [
      "system",
      route
        ? '<button data-native="back">Back</button><button data-native="original">Continue in System</button>'
        : null,
    ],
  ]) {
    if (html === null) continue;
    const cost = JSON.stringify(html).length;
    if (cost > room) {
      html = key =
        '<p class="empty">This is too long to show here. Open it in System.</p>';
    } else room -= cost;
    const mark = hash(key);
    if (s.seen[target] === mark) continue;
    s.seen[target] = mark;
    updates.push({ target, html });
  }
  return { state: s, updates };
}

function hasInput(page, id) {
  return {
    dashboard: ["entry"],
    journal: ["entry", "tags", "emotion"],
    chat: ["message"],
    notes: ["note"],
    polls: ["question", "options"],
  }[page]?.includes(id);
}
function fromRoute(route, s) {
  if (["memberDetail", "memberEdit"].includes(route.name))
    return { memberId: route.id };
  if (route.name === "memberNew") return { memberId: "" };
  if (["journalEdit", "switchEdit"].includes(route.name))
    return { edit: route.id };
  if (route.name === "switchPast") return { past: true };
  if (route.name === "conversation" && route.id) s.channelId = route.id;
  return {};
}

/* ---------- Shared helpers ---------- */
function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
function hash(v) {
  let h = 5381;
  for (let i = 0; i < v.length; i++) h = ((h * 33) ^ v.charCodeAt(i)) | 0;
  return h + ":" + v.length;
}
const cut = (v, n) => (
  (v = String(v ?? "")),
  v.length > n ? v.slice(0, n) + "…" : v
);
const pad = (n) => String(n).padStart(2, "0");
// Plain formatting: starting Intl in a fresh worker can use up the 1.5 s limit.
const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const clock = (t) => (
  (t = new Date(t)),
  (t.getHours() % 12 || 12) +
    ":" +
    pad(t.getMinutes()) +
    (t.getHours() < 12 ? " am" : " pm")
);
const day = (t) => (
  (t = new Date(t)),
  DAYS[t.getDay()] +
    ", " +
    t.getDate() +
    " " +
    MONTHS[t.getMonth()] +
    " " +
    t.getFullYear()
);
const when = (t) =>
  t
    ? new Date(t).getDate() +
      " " +
      MONTHS[new Date(t).getMonth()].slice(0, 3) +
      ", " +
      clock(t)
    : "";
function local(t) {
  if (!t) return "";
  const d = new Date(t);
  return (
    d.getFullYear() +
    "-" +
    pad(d.getMonth() + 1) +
    "-" +
    pad(d.getDate()) +
    "T" +
    pad(d.getHours()) +
    ":" +
    pad(d.getMinutes())
  );
}
function span(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return m + " min";
  if (m < 2880) return Math.floor(m / 60) + " h " + (m % 60) + " min";
  return Math.floor(m / 1440) + " days " + Math.floor((m % 1440) / 60) + " h";
}
const hidden = (name, value) =>
  '<input type="hidden" name="' + esc(name) + '" value="' + esc(value) + '">';
const input = (name, label, value = "", extra = "") =>
  "<label>" +
  label +
  '<input name="' +
  name +
  '" value="' +
  esc(value) +
  '" ' +
  extra +
  "></label>";
const area = (name, label, value = "", extra = "") =>
  "<label>" +
  label +
  '<textarea name="' +
  name +
  '" ' +
  extra +
  ">\n" +
  esc(value) +
  "</textarea></label>";
const option = (value, label, on) =>
  '<option value="' +
  esc(value) +
  '"' +
  (on ? " selected" : "") +
  ">" +
  esc(cut(label, 80)) +
  "</option>";
const select = (name, label, rows, current, none) =>
  "<label>" +
  label +
  '<select name="' +
  name +
  '">' +
  (none ? option("", none, !current) : "") +
  rows.map((r) => option(r.id, r.name, r.id === current)).join("") +
  "</select></label>";
const form = (kind, name, body, button, cls = "") =>
  "<form data-" +
  kind +
  '="' +
  name +
  '" class="' +
  cls +
  '">' +
  body +
  "<button>" +
  button +
  "</button></form>";
// One-button forms. Buttons alone cannot carry a record ID.
const act = (kind, name, values, label, cls = "") =>
  form(
    kind,
    name,
    Object.entries(values)
      .map(([k, v]) => hidden(k, v))
      .join(""),
    label,
    "act " + cls,
  );
const fold = (title, body) =>
  "<details><summary>" + title + "</summary>" + body + "</details>";
const empty = (text) => '<p class="empty">' + text + "</p>";
// Join rows until the space runs out, and say so rather than dropping them silently.
function fit(rows, max = 80000) {
  let out = "",
    used = 0;
  for (let i = 0; i < rows.length; i++) {
    used += JSON.stringify(rows[i]).length;
    if (used > max) return out + empty(rows.length - i + " more in System.");
    out += rows[i];
  }
  return out;
}
function pager(op, rows, s, extra = {}) {
  const at = s.off[op] || 0;
  if (!at && (rows?.length || 0) < 50) return "";
  const go = (offset, label) =>
    act("event", "page", { op, offset, ...extra }, label, "quiet");
  return (
    '<div class="pager">' +
    (at ? go(Math.max(0, at - 50), "Newer") : "<span></span>") +
    "<span>From " +
    (at + 1) +
    "</span>" +
    ((rows?.length || 0) >= 50 ? go(at + 50, "Older") : "<span></span>") +
    "</div>"
  );
}

// While a record is open for editing, only a change to that record redraws its
// list. Undefined falls back to the HTML itself as the key.
const editing = (row) => (row ? "edit" + JSON.stringify(row) : undefined);

/* ---------- Records, joined for display ---------- */
function context(data, s, resources) {
  const profiles = new Map((data.profiles || []).map((p) => [p.id, p]));
  const people = (data.members || data.profiles || []).map((m) => ({
    ...profiles.get(m.id),
    id: m.id,
    name: m.name,
  }));
  const byId = new Map(people.map((p) => [p.id, p]));
  const name = (id) =>
    byId.get(id)?.name ??
    (!id || id === "unknown" || id === "__unknown__"
      ? "Unknown"
      : "Unlisted member");
  const avatar = (id) => {
    const p = byId.get(id);
    const color = /^#[0-9a-f]{6}$/i.test(p?.color) ? p.color : "";
    const light =
      color &&
      [1, 3, 5].reduce(
        (n, i, k) =>
          n + parseInt(color.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k],
        0,
      ) > 150;
    return (
      '<span class="avatar" aria-hidden="true"' +
      (color
        ? ' style="background:' +
          color +
          ";color:" +
          (light ? "#222" : "#fff") +
          '"'
        : "") +
      ">" +
      esc(p?.avatarEmoji || [...name(id)][0] || "?") +
      "</span>"
    );
  };
  const log = [...(data.history || [])].sort(
    (a, b) => b.startTime - a.startTime,
  );
  const current = s.off.history ? undefined : log.find((r) => !r.endTime);
  const role = (row, id) => row.participantStates?.[id] || "fronting";
  const party = (row) => [
    row.memberId,
    ...(row.cofronterIds || []).filter((id) => id !== row.memberId),
  ];
  const fronting = current
    ? party(current).filter((id) => role(current, id) === "fronting")
    : [];
  return {
    data,
    people,
    byId,
    name,
    avatar,
    log,
    current,
    role,
    party,
    fronting,
    resources,
  };
}
function persons(c, row) {
  return c
    .party(row)
    .map((id, i) => {
      const p = c.byId.get(id);
      const about = [i ? ROLES[c.role(row, id)] : "", p?.pronouns]
        .filter(Boolean)
        .join(" · ");
      return (
        '<div class="person">' +
        c.avatar(id) +
        "<span><strong>" +
        esc(cut(c.name(id), 120)) +
        "</strong>" +
        (about ? "<small>" + esc(cut(about, 160)) + "</small>" : "") +
        "</span></div>"
      );
    })
    .join("");
}
// The same form logs a switch now, adds a past one, or edits a saved one.
function frontForm(c, event, button, { row, times } = {}) {
  const listed = c.people.map((p) => ({ id: p.id, name: p.name }));
  if (row?.memberId && !c.byId.has(row.memberId))
    listed.push({ id: row.memberId, name: c.name(row.memberId) });
  const others = (row?.cofronterIds || []).filter((id) => !c.byId.has(id));
  return form(
    "event",
    event,
    (row && event === "editFront" ? hidden("id", row.id) : "") +
      select(
        "memberId",
        "Main fronter",
        listed,
        row?.memberId ?? c.fronting[0],
      ) +
      (listed.length > 1
        ? "<fieldset><legend>Who else is around?</legend>" +
          c.people
            .map(
              (p) =>
                '<label class="who">' +
                c.avatar(p.id) +
                "<span>" +
                esc(cut(p.name, 80)) +
                '</span><select name="' +
                esc("with_" + p.id) +
                '">' +
                option("", "Not here") +
                Object.entries(ROLES)
                  .map(([k, v]) =>
                    option(
                      k,
                      v,
                      (row?.cofronterIds || []).includes(p.id) &&
                        c.role(row, p.id) === k,
                    ),
                  )
                  .join("") +
                "</select></label>",
            )
            .join("") +
          "</fieldset>"
        : "") +
      others.map((id) => hidden("with_" + id, c.role(row, id))).join("") +
      (times
        ? input(
            "start",
            "Started",
            local(row?.startTime),
            'type="datetime-local" required',
          ) +
          input(
            "end",
            row && !row.endTime
              ? "Ended (blank while still fronting)"
              : "Ended",
            local(row?.endTime),
            'type="datetime-local"' + (row && !row.endTime ? "" : " required"),
          )
        : "") +
      input(
        "label",
        "Label (optional)",
        row?.customFrontLabel,
        'placeholder="Blurry, at work, quiet day"',
      ) +
      area("notes", "Notes (optional)", row?.notes),
    button,
  );
}
function readFront(f, row) {
  if (!f.memberId) return "Choose who is fronting.";
  const around = Object.entries(f).filter(
    ([k, v]) => k.startsWith("with_") && v && k.slice(5) !== f.memberId,
  );
  if (around.length > 64) return "Choose up to 64 others.";
  if ((f.label || "").length > 120)
    return "Keep the label under 120 characters.";
  if ((f.notes || "").length > 8000)
    return "Keep the notes under 8,000 characters.";
  const out = {
    memberId: f.memberId,
    cofronterIds: around.map(([k]) => k.slice(5)),
    participantStates: Object.fromEntries(
      around.map(([k, v]) => [k.slice(5), v]),
    ),
  };
  if ((f.label || "").trim() !== (row?.customFrontLabel || ""))
    out.customFrontLabel = f.label.trim();
  if ((f.notes || "").trim() !== (row?.notes || "")) out.notes = f.notes.trim();
  // Only send times that were changed: the picker drops seconds.
  for (const [k, key] of [
    ["start", "startTime"],
    ["end", "endTime"],
  ]) {
    if (!f[k] || (row && f[k] === local(row[key]))) continue;
    out[key] = new Date(f[k]).getTime();
    if (!Number.isFinite(out[key])) return "Check the dates.";
    if (out[key] > Date.now()) return "Times cannot be in the future.";
  }
  const start = out.startTime ?? row?.startTime,
    end = out.endTime ?? row?.endTime;
  if (start && end && end <= start) return "The end must be after the start.";
  return out;
}
function authors(c, chosen) {
  const gone = chosen.filter((id) => !c.byId.has(id));
  return (
    "<fieldset><legend>Written by</legend>" +
    '<div class="checks">' +
    c.people
      .map(
        (p) =>
          '<label><input type="checkbox" name="' +
          esc("by_" + p.id) +
          '"' +
          (chosen.includes(p.id) ? " checked" : "") +
          "><span>" +
          esc(cut(p.name, 80)) +
          "</span></label>",
      )
      .join("") +
    "</div></fieldset>" +
    gone.map((id) => hidden("by_" + id, "on")).join("")
  );
}
function readEntry(f) {
  if (!f.text?.trim()) return "Write something first.";
  if (f.text.length > 32000) return "Keep entries under 32,000 characters.";
  const by = Object.keys(f)
    .filter((k) => k.startsWith("by_"))
    .map((k) => k.slice(3));
  return {
    text: f.text,
    authorIds: by.length ? by : ["unknown"],
    tags: [
      ...new Set(
        (f.tags || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    ],
    emotion: (f.emotion || "").trim(),
  };
}

/* ---------- Events ---------- */
const ACTIONS = {
  page(f, c, s) {
    const offset = Number(f.offset) || 0;
    s.off = { ...s.off, [f.op]: offset };
    return {
      op: f.op,
      fields: { offset, ...(f.channelId ? { channelId: f.channelId } : {}) },
    };
  },
  open(f, c, s) {
    s.ui = { ...s.ui, memberId: f.id };
  },
  newMember(f, c, s) {
    s.ui = { ...s.ui, memberId: "" };
  },
  list(f, c, s) {
    s.ui = { q: s.ui.q, folder: s.ui.folder };
  },
  find(f, c, s) {
    s.ui = { ...s.ui, q: f.q || "", folder: f.folder || "" };
  },
  edit(f, c, s) {
    s.ui = { ...s.ui, edit: f.id };
  },
  cancel(f, c, s) {
    s.ui = { ...s.ui, edit: undefined };
  },
  range(f, c, s) {
    s.ui = { ...s.ui, days: Number(f.days) };
  },
  startFront(f) {
    const out = readFront(f);
    return typeof out === "string" ? out : { op: "front.start", fields: out };
  },
  pastFront(f) {
    const out = readFront(f);
    if (typeof out === "string") return out;
    return out.startTime && out.endTime
      ? { op: "history.add", fields: out }
      : "Enter a start and an end.";
  },
  editFront(f, c) {
    const row = c.log.find((r) => r.id === f.id);
    if (!row) return "That switch is no longer loaded.";
    const out = readFront(f, row);
    if (typeof out === "string") return out;
    if (row.endTime && !f.end) return "Enter an end time.";
    return { op: "history.update", fields: { id: row.id, ...out } };
  },
  addEntry(f, c) {
    const out = readEntry(f);
    if (typeof out === "string") return out;
    if (!c.data.members && !c.data.profiles) delete out.authorIds;
    if (!out.emotion) delete out.emotion;
    return { op: "journalEntries.add", fields: out };
  },
  editEntry(f, c) {
    const row = c.data.journalEntries?.find((r) => r.id === f.id);
    const out = readEntry(f);
    if (typeof out === "string") return out;
    if (!row)
      return { op: "journal.update", fields: { id: f.id, text: f.text } };
    const change = { id: row.id };
    if (out.text !== row.text) change.text = out.text;
    if (
      [...out.authorIds].sort().join() !==
      [...(row.authorIds || [])].sort().join()
    )
      change.authorIds = out.authorIds;
    if (out.tags.join() !== (row.tags || []).join()) change.tags = out.tags;
    if (out.emotion !== (row.emotion || "")) change.emotion = out.emotion;
    return Object.keys(change).length > 1
      ? { op: "journalEntries.update", fields: change }
      : "Nothing has changed.";
  },
  saveProfile(f) {
    const { parentMemberId, headspaceId, ...out } = f;
    if (parentMemberId !== undefined)
      out.parentMemberId = parentMemberId || null;
    if (headspaceId !== undefined) out.headspaceId = headspaceId || null;
    if (!f.id) {
      if (!f.name?.trim()) return "Enter a name.";
      for (const k of Object.keys(out)) if (!out[k]) delete out[k];
    }
    return { op: f.id ? "profiles.update" : "profiles.add", fields: out };
  },
  channel(f, c, s) {
    s.channelId = f.id;
    s.off = { ...s.off, messages: 0 };
    s.ui = {};
    return { op: "messages", fields: { channelId: f.id, offset: 0 } };
  },
  send(f, c, s) {
    const channelId = channelOf(c, s);
    if (!channelId) return "Make a channel first.";
    if (!f.text?.trim()) return "Write a message first.";
    return {
      op: "messages.send",
      fields: {
        channelId,
        text: f.text,
        ...(f.authorId ? { authorId: f.authorId } : {}),
      },
    };
  },
  leaveNote(f) {
    if (!f.fromMemberId || !f.toMemberId)
      return "Choose who the note is from and for.";
    if (!f.text?.trim()) return "Write a note first.";
    return {
      op: "frontMessages.send",
      fields: {
        fromMemberId: f.fromMemberId,
        toMemberId: f.toMemberId,
        text: f.text,
      },
    };
  },
  addPoll(f) {
    const options = [
      ...new Set(
        (f.options || "")
          .split("\n")
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    ];
    if (!f.question?.trim()) return "Enter a question.";
    if (options.length < 2 || options.length > 50)
      return "Enter 2 to 50 different options, one per line.";
    return {
      op: "polls.add",
      fields: {
        question: f.question.trim(),
        options,
        allowUnknownVotes: f.anonymous === "on",
      },
    };
  },
  vote(f) {
    const option = Number(f.option);
    return f.memberId
      ? { op: "polls.vote", fields: { id: f.id, memberId: f.memberId, option } }
      : { op: "polls.voteUnknown", fields: { id: f.id, option } };
  },
  greet(f, c) {
    const greeting = (f.greeting || "").trim();
    if (!c.data.storage) return "Allow storage to save this.";
    if (greeting.length > 100) return "Keep the greeting under 100 characters.";
    return { op: "storage", fields: { ...c.data.storage, greeting } };
  },
};

/* ---------- Pages ---------- */
function dashboard(c, s) {
  const { data, current: now } = c;
  const greeting = data.storage?.greeting || resourcesText(c, "greeting.txt");
  const before =
    now && c.log.find((r) => r.endTime && r.startTime < now.startTime);
  const front = now
    ? persons(c, now) +
      "<p>Since " +
      when(now.startTime) +
      " · " +
      span(Date.now() - now.startTime) +
      "</p>" +
      (now.customFrontLabel
        ? '<p><span class="tag">' +
          esc(cut(now.customFrontLabel, 120)) +
          "</span></p>"
        : "") +
      (now.notes
        ? '<p class="text">' + esc(cut(now.notes, 600)) + "</p>"
        : "") +
      (before
        ? '<p class="hint">Before this: ' +
          esc(c.party(before).slice(0, 6).map(c.name).join(", ")) +
          "</p>"
        : "")
    : data.front?.length
      ? "<p><strong>" + esc(data.front.join(", ")) + "</strong></p>"
      : data.front || data.history
        ? "<p><strong>Nobody is logged as fronting</strong></p>"
        : "<p>Allow front access to see who is here.</p>";
  // Most recent fronters first; everyone else follows.
  const recent = [
    ...new Set([...c.log.flatMap(c.party), ...c.people.map((p) => p.id)]),
  ]
    .filter((id) => c.byId.has(id) && id !== now?.memberId)
    .slice(0, 8);
  const unread = (data.frontMessages || []).filter(
    (m) => !m.read && c.fronting.includes(m.toMemberId),
  );
  return [
    [
      "summary",
      '<p class="hello">' +
        esc(greeting) +
        '</p><p class="hint">' +
        day(Date.now()) +
        ", " +
        clock(Date.now()) +
        "</p>" +
        front,
    ],
    [
      "inbox",
      unread.length
        ? "<h2>Notes for you</h2>" +
          fit(
            unread.slice(0, 5).map((m) => noteCard(c, m)),
            30000,
          )
        : "",
    ],
    [
      "quick",
      recent.length
        ? '<h2>Quick switch</h2><div class="grid">' +
          recent
            .map((id) =>
              act(
                "action",
                "switch",
                { memberId: id },
                c.avatar(id) + "<span>" + esc(cut(c.name(id), 40)) + "</span>",
                "quiet",
              ),
            )
            .join("") +
          "</div>"
        : "",
    ],
    [
      "latest",
      s.off.history
        ? act(
            "event",
            "page",
            { op: "history", offset: 0 },
            "Load latest switches",
            "quiet",
          )
        : "",
    ],
  ];
}
function resourcesText(c, name) {
  return (c.resources[name] || "").trim();
}
function switching(c, s) {
  const now = c.current;
  const names = c.data.front?.join(", ");
  const body = frontForm(c, "startFront", "Log this switch", {});
  return [
    [
      "records",
      now
        ? persons(c, now) +
          "<p>Since " +
          when(now.startTime) +
          " · " +
          span(Date.now() - now.startTime) +
          "</p>"
        : "<p><strong>" +
          esc(names || "Nobody is logged as fronting") +
          "</strong></p>",
    ],
    [
      "now",
      now
        ? '<div class="row">' +
          act("action", "front.end", {}, "End front", "quiet") +
          "</div>" +
          fold(
            "Change the current front",
            '<p class="hint">Corrects this record without logging a new switch.</p>' +
              frontForm(c, "editFront", "Save changes", {
                row: now,
                times: true,
              }),
          )
        : names
          ? '<div class="row">' +
            act("action", "front.end", {}, "End front", "quiet") +
            "</div>"
          : "",
      JSON.stringify([now, names, c.people]),
    ],
    [
      "switcher",
      c.people.length
        ? body
        : empty("Add a member first, or allow member access."),
      JSON.stringify([
        c.people,
        now?.id,
        s.seq && c.data.receipt?.op === "front.start" ? s.seq : 0,
      ]),
    ],
  ];
}
function history(c, s) {
  if (!c.data.history)
    return [["records", empty("Allow history access to see your log.")]];
  const row = c.log.find((r) => r.id === s.ui.edit);
  let last;
  const rows = c.log.map((r) => {
    const date = day(r.startTime),
      head = date === last ? "" : "<h2>" + date + "</h2>";
    last = date;
    if (r === row)
      return (
        head +
        frontForm(c, "editFront", "Save changes", { row, times: true }) +
        act("event", "cancel", {}, "Cancel", "quiet")
      );
    return (
      head +
      '<article class="card">' +
      persons(c, r) +
      "<p>" +
      clock(r.startTime) +
      " – " +
      (r.endTime
        ? day(r.endTime) === date
          ? clock(r.endTime)
          : when(r.endTime)
        : "now") +
      " · " +
      span((r.endTime || Date.now()) - r.startTime) +
      "</p>" +
      (r.customFrontLabel
        ? '<p><span class="tag">' +
          esc(cut(r.customFrontLabel, 120)) +
          "</span></p>"
        : "") +
      (r.notes ? '<p class="text">' + esc(cut(r.notes, 500)) + "</p>" : "") +
      '<div class="row">' +
      act("event", "edit", { id: r.id }, "Edit", "quiet") +
      act("action", "history.delete", { id: r.id }, "Delete") +
      "</div></article>"
    );
  });
  return [
    [
      "past",
      (s.ui.past ? "<h2>Add a past switch</h2>" : "") +
        (s.ui.past
          ? frontForm(c, "pastFront", "Add to log", { times: true })
          : fold(
              "Add a past switch",
              frontForm(c, "pastFront", "Add to log", { times: true }),
            )),
      JSON.stringify([
        c.people,
        c.data.receipt?.op === "history.add" && c.data.receipt.ok !== false
          ? s.seq
          : 0,
      ]),
    ],
    [
      "records",
      (fit(rows, 60000) || empty("Nothing logged yet.")) +
        pager("history", c.data.history, s),
      editing(row),
    ],
  ];
}
function members(c, s) {
  const { data } = c,
    id = s.ui.memberId;
  const folder = data.folders?.find((f) => f.id === s.ui.folder);
  const filter = form(
    "event",
    "find",
    input(
      "q",
      "Find a member",
      "",
      'type="search" placeholder="Name, role or pronouns"',
    ) +
      (data.folders?.length
        ? select("folder", "Folder", data.folders, "", "Everyone")
        : ""),
    "Search",
  );
  if (id === undefined) {
    const q = (s.ui.q || "").toLowerCase();
    const found = c.people.filter(
      (p) =>
        (!folder || folder.memberIds?.includes(p.id)) &&
        (!q ||
          [p.name, p.role, p.pronouns].some((v) =>
            v?.toLowerCase().includes(q),
          )),
    );
    return [
      ["profile", ""],
      [
        "filter",
        '<button class="wide" data-event="newMember">New member</button>' +
          (c.people.length > 5 || folder || q ? filter : ""),
        JSON.stringify([
          data.folders?.map((f) => [f.id, f.name]),
          c.people.length > 5,
        ]),
      ],
      [
        "records",
        '<div class="list">' +
          (fit(
            found.map((p) =>
              act(
                "event",
                "open",
                { id: p.id },
                c.avatar(p.id) +
                  "<span><strong>" +
                  esc(cut(p.name, 120)) +
                  "</strong><small>" +
                  esc(
                    cut(
                      [
                        c.fronting.includes(p.id) ? "Fronting now" : "",
                        p.pronouns,
                        p.role,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                      160,
                    ),
                  ) +
                  "</small></span>",
                "quiet",
              ),
            ),
          ) ||
            empty(c.people.length ? "No members match." : "No members yet.")) +
          "</div>" +
          pager("profiles", data.profiles, s),
      ],
    ];
  }
  return [
    ["filter", '<button data-event="list">All members</button>'],
    ["records", ""],
    ["profile", ...profile(c, s, id)],
  ];
}
function profile(c, s, id) {
  const { data } = c;
  const person = c.byId.get(id),
    full = data.profiles?.find((p) => p.id === id);
  if (id && !person) return [empty("This member is not loaded.")];
  const p = full || (id ? {} : data.memberTemplate?.[0] || {});
  const others = c.people.filter((m) => m.id !== id);
  // A choice pointing at an unloaded record is left out so saving cannot clear it.
  const pick = (name, label, rows, current) =>
    rows && (!current || rows.some((r) => r.id === current))
      ? select(name, label, rows, current, "None")
      : "";
  const details = form(
    "event",
    "saveProfile",
    (id ? hidden("id", id) : input("name", "Name", "", "required")) +
      input("pronouns", "Pronouns", p.pronouns) +
      input("role", "Role", p.role) +
      input("avatarEmoji", "Avatar emoji", p.avatarEmoji) +
      input("color", "Colour", p.color || "#335f52", 'type="color"') +
      area("description", "About", p.description) +
      area("profileMarkdown", "Longer profile (Markdown)", p.profileMarkdown) +
      pick(
        "parentMemberId",
        "Parent member",
        data.members && others,
        p.parentMemberId,
      ) +
      pick("headspaceId", "Headspace", data.headspaces, p.headspaceId),
    id ? "Save profile" : "Create member",
  );
  if (!id)
    return [
      "<h2>New member</h2>" + details,
      JSON.stringify(["new", p, data.headspaces]),
    ];
  const mine = c.log.filter((r) => c.party(r).includes(id));
  const values = data.fieldValues?.find((r) => r.id === id)?.values || {};
  const fields = (data.fields || []).filter((f) =>
    ["text", "markdown"].includes(f.fieldType),
  );
  const links =
    data.relationships?.find((r) => r.id === id)?.relationships || [];
  const owner = hidden("memberId", id);
  const html =
    '<div class="card hero"><div class="person big">' +
    c.avatar(id) +
    "<span><strong>" +
    esc(cut(person.name, 120)) +
    "</strong><small>" +
    esc([p.pronouns, p.role].filter(Boolean).join(" · ")) +
    "</small></span></div>" +
    (p.description
      ? '<p class="text">' + esc(cut(p.description, 2000)) + "</p>"
      : "") +
    (mine[0]
      ? '<p class="hint">' +
        (mine[0].endTime
          ? "Last here " + when(mine[0].endTime)
          : "Here now, since " + when(mine[0].startTime)) +
        "</p>"
      : "") +
    fields
      .filter((f) => values[f.id])
      .map(
        (f) =>
          '<p class="text"><strong>' +
          esc(cut(f.name, 120)) +
          "</strong><br>" +
          esc(cut(values[f.id], 1000)) +
          "</p>",
      )
      .join("") +
    "</div>" +
    (c.current?.memberId === id
      ? ""
      : act(
          "action",
          "switch",
          { memberId: id },
          "Switch to " + esc(cut(person.name, 40)),
        )) +
    fold(
      "Edit profile",
      form(
        "action",
        "members.update",
        hidden("id", id) + input("name", "Name", person.name, "required"),
        "Rename",
      ) +
        (full
          ? details
          : empty(
              "Profile details are not loaded. Use Older on the member list, or allow profile access.",
            )),
    ) +
    (fields.length && data.fieldValues
      ? fold(
          "Custom fields",
          fields
            .map((f) =>
              form(
                "action",
                "fieldValues.update",
                owner +
                  hidden("fieldId", f.id) +
                  area("value", esc(cut(f.name, 120)), values[f.id]),
                "Save",
              ),
            )
            .join(""),
        )
      : "") +
    (data.folders?.length
      ? fold(
          "Folders",
          '<div class="row">' +
            data.folders
              .map((f) => {
                const inside = !!f.memberIds?.includes(id);
                return act(
                  "action",
                  "folders.assign",
                  { id: f.id, memberId: id, included: !inside },
                  (inside ? "✓ " : "+ ") + esc(cut(f.name, 60)),
                  "quiet",
                );
              })
              .join("") +
            "</div>",
        )
      : "") +
    (data.relationships
      ? fold(
          "Relationships",
          links
            .map(
              (r) =>
                form(
                  "action",
                  "relationships.update",
                  owner +
                    hidden("id", r.id) +
                    "<h3>" +
                    esc(cut(c.name(r.targetMemberId), 120)) +
                    "</h3>" +
                    input("type", "Relationship", r.type) +
                    area("notes", "Notes", r.notes),
                  "Save",
                ) +
                act(
                  "action",
                  "relationships.delete",
                  { memberId: id, id: r.id },
                  "Remove",
                ),
            )
            .join("") +
            (others.length
              ? form(
                  "action",
                  "relationships.add",
                  owner +
                    select("targetMemberId", "Member", others) +
                    input(
                      "type",
                      "Relationship",
                      "",
                      'required placeholder="Friend, protector, sibling"',
                    ) +
                    area("notes", "Notes"),
                  "Add relationship",
                )
              : ""),
        )
      : "") +
    act("action", "members.archive", { id }, "Archive member");
  // Folding depends only on this member's own records, not on unrelated changes.
  return [
    html,
    JSON.stringify([
      id,
      person,
      full,
      values,
      fields,
      links,
      others.length,
      c.current?.memberId === id,
      data.folders?.map((f) => [f.id, f.name, f.memberIds?.includes(id)]),
    ]),
  ];
}
function journal(c, s) {
  const { data } = c;
  const rows = data.journalEntries || data.journal;
  const row = rows?.find((r) => r.id === s.ui.edit);
  const editor =
    row &&
    form(
      "event",
      "editEntry",
      hidden("id", row.id) +
        area("text", "Edit entry", row.text, "required") +
        (data.journalEntries
          ? authors(c, row.authorIds || []) +
            input("emotion", "Feeling", row.emotion) +
            input(
              "tags",
              "Tags, separated by commas",
              (row.tags || []).join(", "),
            )
          : ""),
      "Save changes",
    ) + act("event", "cancel", {}, "Cancel", "quiet");
  const q = (s.ui.q || "").toLowerCase();
  const found = (rows || []).filter(
    (r) =>
      !q ||
      [
        r.text,
        r.emotion,
        ...(r.tags || []),
        ...(r.authorIds || []).map(c.name),
      ].some((v) => v?.toLowerCase().includes(q)),
  );
  return [
    ["authors", c.people.length ? authors(c, c.fronting) : ""],
    [
      "records",
      rows
        ? (fit(
            found.map((r) =>
              r === row
                ? editor
                : '<article class="card">' +
                  (r.timestamp || r.authorIds
                    ? '<p class="hint">' +
                      esc(
                        [
                          when(r.timestamp),
                          (r.authorIds || [])
                            .slice(0, 8)
                            .map(c.name)
                            .join(", "),
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      ) +
                      "</p>"
                    : "") +
                  '<p class="text">' +
                  esc(cut(r.text, 700)) +
                  "</p>" +
                  (r.emotion || r.tags?.length
                    ? "<p>" +
                      [r.emotion, ...(r.tags || []).slice(0, 12)]
                        .filter(Boolean)
                        .map(
                          (t) =>
                            '<span class="tag">' + esc(cut(t, 100)) + "</span>",
                        )
                        .join(" ") +
                      "</p>"
                    : "") +
                  '<div class="row">' +
                  act(
                    "event",
                    "edit",
                    { id: r.id },
                    r.text?.length > 700 ? "Read and edit" : "Edit",
                    "quiet",
                  ) +
                  act("action", "journal.hide", { id: r.id }, "Hide", "quiet") +
                  act("action", "journal.delete", { id: r.id }, "Delete") +
                  "</div></article>",
            ),
            60000,
          ) ||
            empty(
              rows.length ? "No loaded entries match." : "No entries yet.",
            )) + pager("journalEntries", data.journalEntries, s)
        : empty("Allow journal access to read entries."),
      editing(row),
    ],
  ];
}
function channelOf(c, s) {
  const all = c.data.channels || [];
  return (all.find((x) => x.id === s.channelId) || all[0])?.id;
}
function chat(c, s) {
  const { data } = c,
    id = channelOf(c, s);
  const rows = (data.messages || [])
    .filter((m) => m.channelId === id)
    .sort((a, b) => b.timestamp - a.timestamp);
  const row = rows.find((m) => m.id === s.ui.edit);
  return [
    [
      "channels",
      (data.channels || [])
        .map((x) =>
          act(
            "event",
            "channel",
            { id: x.id },
            esc(cut([x.icon, x.name].filter(Boolean).join(" "), 80)),
            x.id === id ? "on" : "quiet",
          ),
        )
        .join(""),
    ],
    [
      "sender",
      c.people.length
        ? select("authorId", "Sending as", c.people, c.fronting[0], "Unknown")
        : "",
    ],
    [
      "thread",
      !data.channels
        ? empty("Allow channel access to chat.")
        : !id
          ? empty("Make your first channel below.")
          : (fit(
              rows.map((m) =>
                m === row
                  ? form(
                      "action",
                      "messages.update",
                      hidden("id", row.id) +
                        area("text", "Edit message", row.text, "required"),
                      "Save",
                    ) + act("event", "cancel", {}, "Cancel", "quiet")
                  : '<article class="message">' +
                    c.avatar(m.authorId) +
                    "<div><strong>" +
                    esc(cut(c.name(m.authorId), 80)) +
                    "</strong> <small>" +
                    when(m.timestamp) +
                    (m.pinned ? " · Pinned" : "") +
                    "</small>" +
                    '<p class="text">' +
                    esc(cut(m.text, 1500)) +
                    "</p>" +
                    (m.reactions?.length
                      ? "<p>" + esc(m.reactions.join(" ")) + "</p>"
                      : "") +
                    fold(
                      "Options",
                      '<div class="row">' +
                        act(
                          "action",
                          "messages.react",
                          { id: m.id, emoji: "💚" },
                          "💚",
                          "quiet",
                        ) +
                        act(
                          "action",
                          "messages.pin",
                          { id: m.id },
                          m.pinned ? "Unpin" : "Pin",
                          "quiet",
                        ) +
                        act("event", "edit", { id: m.id }, "Edit", "quiet") +
                        act(
                          "action",
                          "messages.delete",
                          { id: m.id },
                          "Delete",
                        ) +
                        "</div>",
                    ) +
                    "</div></article>",
              ),
            ) || empty("No messages yet.")) +
            pager("messages", data.messages, s, { channelId: id }),
      editing(row),
    ],
  ];
}
function noteCard(c, m) {
  return (
    '<article class="card' +
    (m.read ? "" : " unread") +
    '"><p class="hint">' +
    esc(cut(c.name(m.fromMemberId), 80)) +
    " to " +
    esc(cut(c.name(m.toMemberId), 80)) +
    " · " +
    when(m.createdAt) +
    '</p><p class="text">' +
    esc(cut(m.text, 2000)) +
    '</p><div class="row">' +
    (m.read
      ? ""
      : act(
          "action",
          "frontMessages.read",
          { toMemberId: m.toMemberId },
          "Mark all read for " + esc(cut(c.name(m.toMemberId), 40)),
          "quiet",
        )) +
    act("action", "frontMessages.delete", { id: m.id }, "Delete") +
    "</div></article>"
  );
}
function notes(c, s) {
  const rows = [...(c.data.frontMessages || [])].sort(
    (a, b) => !!a.read - !!b.read || b.createdAt - a.createdAt,
  );
  return [
    [
      "people",
      c.people.length
        ? select("fromMemberId", "From", c.people, c.fronting[0]) +
          select("toMemberId", "For", c.people, null, "Choose someone")
        : empty("Allow member access to leave notes."),
    ],
    [
      "records",
      (c.data.frontMessages
        ? fit(rows.map((m) => noteCard(c, m))) || empty("No notes yet.")
        : empty("Allow front messages to read notes.")) +
        pager("frontMessages", c.data.frontMessages, s),
    ],
  ];
}
function polls(c, s) {
  const { data } = c;
  if (!data.pollDetails)
    return [
      [
        "ballots",
        data.polls?.length
          ? data.polls.map((q) => '<p class="card">' + esc(q) + "</p>").join("")
          : empty("Allow poll details to vote here."),
      ],
    ];
  const rows = [...data.pollDetails].sort((a, b) => !!a.closed - !!b.closed);
  const card = (p) => {
    const total = (p.tallies || []).reduce((a, b) => a + b, 0);
    const votes = Object.entries(
      data.pollVotes?.find((v) => v.id === p.id)?.votes || {},
    );
    return (
      '<article class="card"><h2>' +
      esc(cut(p.question, 1000)) +
      "</h2>" +
      (p.closed ? '<p class="hint">Closed</p>' : "") +
      p.options
        .map((o, i) =>
          bar(
            o,
            (p.tallies?.[i] || 0) + (p.tallies?.[i] === 1 ? " vote" : " votes"),
            p.tallies?.[i] || 0,
            total,
          ),
        )
        .join("") +
      (p.closed
        ? ""
        : fold(
            "Vote",
            form(
              "event",
              "vote",
              hidden("id", p.id) +
                select(
                  "memberId",
                  "Voting as",
                  c.people,
                  c.fronting[0],
                  p.allowUnknownVotes ? "Anonymous" : "",
                ) +
                select(
                  "option",
                  "Choice",
                  p.options.map((name, id) => ({ id, name })),
                ),
              "Vote",
              "plain",
            ),
          )) +
      (votes.length
        ? fold(
            "Who voted",
            votes
              .slice(0, 64)
              .map(
                ([id, i]) =>
                  '<div class="row split"><span>' +
                  esc(cut(c.byId.has(id) ? c.name(id) : "Anonymous", 80)) +
                  ": " +
                  esc(cut(p.options[i], 80)) +
                  "</span>" +
                  (p.closed
                    ? ""
                    : act(
                        "action",
                        "polls.unvote",
                        { id: p.id, voterId: id },
                        "Remove",
                        "quiet",
                      )) +
                  "</div>",
              )
              .join(""),
          )
        : "") +
      '<div class="row">' +
      (p.closed
        ? ""
        : act("action", "polls.close", { id: p.id }, "Close poll", "quiet")) +
      act("action", "polls.delete", { id: p.id }, "Delete") +
      "</div></article>"
    );
  };
  return [
    [
      "ballots",
      (fit(rows.map(card)) || empty("No polls yet.")) +
        pager("pollDetails", data.pollDetails, s),
    ],
  ];
}
function bar(label, detail, value, max) {
  return (
    '<div class="bar"><span>' +
    esc(cut(label, 200)) +
    "</span><span>" +
    detail +
    '</span></div><progress max="' +
    (max || 1) +
    '" value="' +
    value +
    '"></progress>'
  );
}
function analytics(c, s) {
  const days = s.ui.days ?? 30,
    now = Date.now(),
    start = days ? now - days * 86400000 : 0;
  const totals = new Map(),
    hours = [0, 0, 0, 0];
  let count = 0,
    elapsed = 0,
    longest = 0;
  for (const r of c.log) {
    const from = Math.max(start, r.startTime),
      ms = Math.min(now, r.endTime || now) - from;
    if (ms <= 0) continue;
    count++;
    elapsed += ms;
    longest = Math.max(longest, ms);
    if (r.startTime >= start)
      hours[Math.floor(new Date(r.startTime).getHours() / 6)]++;
    for (const id of new Set(c.party(r)))
      if (c.role(r, id) === "fronting") {
        const t = totals.get(id) || [0, 0];
        totals.set(id, [t[0] + ms, t[1] + 1]);
      }
  }
  const stat = (n, label) =>
    '<div class="card stat"><strong>' +
    n +
    "</strong><small>" +
    label +
    "</small></div>";
  return [
    [
      "ranges",
      [
        [7, "7 days"],
        [30, "30 days"],
        [0, "All loaded"],
      ]
        .map(([d, label]) =>
          act(
            "event",
            "range",
            { days: d },
            label,
            d === days ? "on" : "quiet",
          ),
        )
        .join(""),
    ],
    [
      "summary",
      !c.data.history
        ? empty("Allow history access to see insights.")
        : !count
          ? empty("No switches in this range.")
          : '<div class="grid">' +
            stat(count, count === 1 ? "front" : "fronts") +
            stat(span(elapsed), "logged") +
            stat(span(elapsed / count), "average") +
            stat(span(longest), "longest") +
            "</div>" +
            "<h2>Time in front</h2>" +
            [...totals]
              .sort((a, b) => b[1][0] - a[1][0])
              .slice(0, 60)
              .map(([id, [ms, n]]) =>
                bar(c.name(id), span(ms) + " · " + n + "×", ms, elapsed),
              )
              .join("") +
            "<h2>When switches happen</h2>" +
            ["Night", "Morning", "Afternoon", "Evening"]
              .map((l, i) => bar(l, hours[i], hours[i], Math.max(...hours)))
              .join(""),
    ],
    ["pages", pager("history", c.data.history, s)],
  ];
}
function organise(c) {
  const { data } = c;
  const section = (key, title, hint, note, add) => {
    const rows = data[key];
    return (
      "<h2>" +
      title +
      '</h2><p class="hint">' +
      hint +
      "</p>" +
      (rows
        ? fit(
            rows.map((r) =>
              fold(
                esc(
                  cut(
                    [r.icon || r.emoji, r.name].filter(Boolean).join(" "),
                    120,
                  ),
                ) + (r.memberIds ? " · " + r.memberIds.length : ""),
                form(
                  "action",
                  key + ".update",
                  hidden("id", r.id) +
                    input("name", "Name", r.name, "required") +
                    (note && r[note] !== undefined
                      ? area(note, "Description", r[note])
                      : ""),
                  "Save",
                ) + act("action", key + ".delete", { id: r.id }, "Delete"),
              ),
            ),
            30000,
          ) +
          form(
            "action",
            key + ".add",
            input("name", "New " + add, "", "required"),
            "Add " + add,
          )
        : empty("Allow access to manage these."))
    );
  };
  return [
    [
      "folders",
      section(
        "folders",
        "Folders",
        "Group members. Add people from their profile.",
        "description",
        "folder",
      ),
    ],
    [
      "headspaces",
      section(
        "headspaces",
        "Headspaces",
        "Inner places members belong to.",
        "description",
        "headspace",
      ),
    ],
    [
      "fields",
      section(
        "fields",
        "Custom fields",
        "Extra details on every profile, such as triggers or comforts.",
        "",
        "field",
      ),
    ],
  ];
}
function tools(c) {
  const unread = (c.data.frontMessages || []).filter((m) => !m.read).length;
  return [
    [
      "unread",
      unread
        ? "<p><strong>" +
          unread +
          "</strong> unread " +
          (unread === 1 ? "note" : "notes") +
          "</p>"
        : "",
    ],
    [
      "preference",
      c.data.storage
        ? form(
            "event",
            "greet",
            input(
              "greeting",
              "Home greeting",
              c.data.storage.greeting || resourcesText(c, "greeting.txt"),
            ),
            "Save greeting",
          )
        : "",
    ],
  ];
}
