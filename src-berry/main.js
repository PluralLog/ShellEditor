// BerryTree-style shell. Each page is one function returning HTML for #app.
// Tags, fonts and theme slots are declared in berrytree.json. To finish a tag
// marked "stub" there, add it to DRAW and change its status to "ready".
const SWATCHES = ["#F472B6", "#A78BFA", "#818CF8", "#38BDF8", "#34D399", "#FBBF24", "#FB923C", "#F87171"];
const TILES = [
  ["System Profile", "tree"], ["Image Library", "image"], ["Custom Fields", "fields"], ["Templates", "template"],
  ["Members", "users", "members"], ["Fronting", "sun", "switching"], ["Fronting History", "history"], ["Chat", "chat"],
  ["Polls", "poll"], ["Companion", "paw"], ["Friends", "friends"], ["Reminders", "bell"], ["Analytics", "chart"],
  ["System Map", "map"], ["Relationships", "heart"], ["Dynamics", "spin"], ["Inventory", "bag"],
  ["External Contacts", "contact"], ["Journal", "book"], ["Wellness Hub", "leaf"], ["Notes", "note"],
  ["Dictionary", "dict"], ["Folders", "folder", "folders"], ["Subsystems", "sub"], ["Layers", "layers"],
  ["Privacy Buckets", "bucket"], ["Useful Links", "link"], ["User Report", "report"], ["How-tos", "help"],
  ["Accessibility", "access", "theme"], ["Security", "lock"], ["Theme Studio", "palette", "theme"], ["Settings", "gear"], ["Import", "down2"],
];
// Tiles that open PluralLog's own screen.
const NATIVE = { Chat: "chat", Polls: "polls", Analytics: "analytics", Settings: "settings" };
// Simple title + text lists kept in the shell's saved preferences.
const LISTS = ["Notes", "Dictionary", "Useful Links", "Inventory", "Templates", "External Contacts", "Reminders", "Dynamics", "Layers", "Wellness Hub"];
// Tiles a shell can't provide. See api-wishlist/README.md.
const BLOCKED = ["Friends", "Privacy Buckets", "Security", "Settings", "Import"];
const SAMPLE = {
  members: [{ id: "s1", name: "Juniper" }, { id: "s2", name: "Wren" }, { id: "s3", name: "Moss" }],
  profiles: [
    { id: "s1", name: "Juniper", pronouns: "they/them", role: "Host", color: "#818CF8", avatarEmoji: "🌙" },
    { id: "s2", name: "Wren", pronouns: "she/her", color: "#34D399", avatarEmoji: "🐦" },
    { id: "s3", name: "Moss", pronouns: "he/him", role: "Protector", color: "#F472B6", avatarEmoji: "🌱" },
  ],
  folders: [{ id: "f1", name: "Garden", color: "#38BDF8", memberIds: ["s1"] }, { id: "f2", name: "Library", color: "#34D399", memberIds: [] }],
  history: [{ id: "h", memberId: "s1", startTime: Date.now() - 5400000 }],
};
const PAGES = { dashboard, members, member, edit, folders, switching, theme, stub };

function handle({ page, event, fields = {}, data = {}, state, resources = {} }) {
  if (!Object.hasOwn(PAGES, page)) return;
  const s = { view: "grid", ...state };
  const c = context(data, resources);
  const route = data.route ? JSON.stringify(data.route) : "";
  if (event === "load" && route && route !== s.route) s.id = data.route.id || "";
  s.route = route;
  let notice = "";
  if (event !== "load" && event !== "refresh") {
    const r = Object.hasOwn(ACTIONS, event) ? ACTIONS[event](fields, c, s) : "Not built yet.";
    if (typeof r === "string") notice = r;
    else if (r) return { ...r, state: s };
  }
  const t = c.theme;
  const style = Object.keys(c.spec.theme).map((k) => "--" + k + ":" + hex(t[k], c.spec.theme[k])).join(";") +
    ";font-family:" + font(c, t.font) + (light(hex(t.bg, c.spec.theme.bg)) ? ";--flip:brightness(0)" : "") + ";--cols:" + num(t.cols, 2, 5, 3);
  const html = '<div class="bt" style="' + style + '">' +
    (route ? '<div class="row"><button class="ghost" data-native="back">Back</button><button class="ghost" data-native="original">Continue in System</button></div>' : "") +
    PAGES[page](c, s) + (c.sample ? '<p class="hint center">Showing sample data</p>' : "") + "</div>";
  const mark = page + hash(html);
  const updates = [{ target: "notice", text: notice }];
  // Unchanged pages are left alone so a refresh never wipes a half-filled form.
  if (event === "load" || s.mark !== mark) updates.push({ target: "app", html });
  s.mark = mark;
  return { state: s, updates };
}

const ACTIONS = {
  petName: (f, c) => f.name?.trim() ? store(c, { companion: { ...c.saved.companion, name: f.name.trim().slice(0,80) } }) : "Enter a name.",
  visit: (f, c) => store(c, { companion: { ...c.saved.companion, lastVisit: Date.now() } }),
  member: (f, c, s) => openProfile("member",f.id,c,s),
  edit: (f, c, s) => openProfile("edit",f.id,c,s),
  records(f,c,s) {
    if (!["history","journalEntries"].includes(f.collection)) return;
    const offset = Math.max(0,Number(f.offset) || 0);
    s.offsets = {...s.offsets,[f.collection]:offset};
    return {op:f.collection,fields:{offset}};
  },
  stub: (f, c, s) => ((s.title = f.title), { page: "stub" }),
  view: (f, c, s) => void (s.view = f.view),
  memberPage: (f,c,s) => void (s.memberOffset = Math.max(0,Number(f.offset) || 0)),
  selectFolder: (f,c,s) => void (s.manageFolder = s.manageFolder === f.id ? "" : f.id),
  fold: (f, c, s) => void (s.shut = { ...s.shut, [f.name]: !(s.shut?.[f.name] ?? c.saved.folders === "closed") }),
  find: (f, c, s) => void (s.q = f.q, s.memberOffset = 0),
  reveal: (f, c, s) => void (s.shown = !s.shown),
  front(f, c) {
    if (c.sample) return "Sample data can't be changed.";
    return { op: "switch", fields: { memberId: f.id } };
  },
  save(f, c) {
    if (c.sample) return "Sample data can't be changed.";
    if (!f.name?.trim()) return "Enter a name.";
    if (f.id && f.only === "name") return { op: "members.update", fields: { id: f.id, name: f.name.trim() } };
    const fields = { name: f.name.trim(), pronouns: f.pronouns, role: f.role, avatarEmoji: f.emoji, description: f.description, color: f.color };
    for (const k in fields) if (fields[k] === undefined) delete fields[k];
    delete fields[f.id ? "name" : ""];
    return f.id ? { op: "profiles.update", fields: { id: f.id, ...fields } } : { op: "profiles.add", fields };
  },
  art(f, c) {
    const { id, ...art } = f;
    return store(c, { art: { ...c.saved.art, [id]: art } });
  },
  folder(f, c) {
    if (c.sample) return "Sample data can't be changed.";
    return { op: f.id ? "folders.update" : "folders.add", fields: f };
  },
  theme(f, c) {
    for (const k in c.spec.theme) if (!hex(f[k])) return "Enter colors like #25344D.";
    return store(c, { theme: f });
  },
  preset: (f, c) => store(c, { theme: { ...c.saved.theme, ...c.spec.presets[f.name] } }),
  only: (f, c, s) => void (s.only = s.only === f.name ? "" : f.name, s.memberOffset = 0),
  pin: (f, c) => store(c, { pins: c.pins.includes(f.id) ? c.pins.filter((x) => x !== f.id) : [...c.pins, f.id] }),
  folderState: (f, c, s) => ((s.shut = {}), store(c, { folders: f.state })),
  system: (f, c) => store(c, { system: f }),
  addItem: (f, c) => store(c, { lists: { ...c.saved.lists, [f.list]: [...(c.saved.lists?.[f.list] || []), { title: f.title, text: f.text }] } }),
  dropItem: (f, c) => store(c, { lists: { ...c.saved.lists, [f.list]: (c.saved.lists?.[f.list] || []).filter((_, i) => i !== +f.i) } }),
  addImage(f, c) {
    const name = f.name.trim(), src = f.src.trim();
    if (!/^[\w-]{1,40}$/.test(name)) return "Use letters, numbers, - and _ in the name.";
    if (!DATA.test(src)) return "Paste image text that starts with data:image/";
    return store(c, { images: { ...c.saved.images, [name]: src } });
  },
  dropImage(f, c) {
    const { [f.name]: _, ...images } = c.saved.images || {};
    return store(c, { images });
  },
  past(f, c) {
    if (c.sample) return "Sample data can't be changed.";
    const startTime = new Date(f.start).getTime(), endTime = new Date(f.end).getTime();
    if (!(startTime < endTime) || endTime > Date.now()) return "The end must be after the start and not in the future.";
    return { op: "history.add", fields: { memberId: f.memberId, startTime, endTime, ...(f.notes ? { notes: f.notes } : {}) } };
  },
  send(f, c) {
    if (c.sample) return "Sample data can't be changed.";
    const { op: name, ...fields } = f;
    return { op: name, fields };
  },
  link: (f) => (/^https:/.test(f.url) ? { op: "link", fields: { url: f.url } } : "Only https links can open."),
  resetTheme: (f, c) => store(c, { theme: {} }),
};
function profilePage(c,id) {
  if (!id || !Array.isArray(c.data.profiles) || c.data.profiles.some(p => p.id === id)) return;
  const index = c.data.members?.findIndex(p => p.id === id) ?? -1;
  if (index >= 0) return {op:"profiles",fields:{offset:50 * Math.floor(index / 50)}};
}
function openProfile(page,id,c,s) {
  s.id = id || "";
  s.shown = false;
  return {page,...profilePage(c,id)};
}
function pager(c,s,collection) {
  const offset = s.offsets?.[collection] || 0;
  const button = (n,title) => go("records",{collection,offset:n},title,"dark");
  return '<div class="row">' + (offset ? button(Math.max(0,offset-50),"Previous") : "") +
    (c.d[collection]?.length === 50 ? button(offset+50,"Next") : "") + '</div>';
}
function store(c, change) {
  if (!c.data.storage) return "Allow storage to save this.";
  const fields = { ...c.data.storage, berry: { ...c.saved, ...change } };
  // PluralLog allows 32 KiB. Images are the usual reason to reach it.
  if (new TextEncoder().encode(JSON.stringify(fields)).length > 32000) return "Not enough space. Remove an image or a few items.";
  return { op: "storage", fields };
}

/* ---------- Helpers ---------- */
const esc = (v) => String(v ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const hex = (v, or = "") => (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : or);
const num = (v, min, max, or) => (v !== "" && v != null && Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : or);
const font = (c, v) => (c.spec.fonts.includes(v) && v !== "System" ? "'" + v + "'," : "") + "system-ui,sans-serif";
function hash(v) {
  let h = 5381;
  for (let i = 0; i < v.length; i++) h = ((h * 33) ^ v.charCodeAt(i)) | 0;
  return h + ":" + v.length;
}
// Image loader. Looks for a name in: files packaged with the shell, images saved
// in the Image Library, then images returned by an optional network endpoint.
const DATA = /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i;
const packaged = (c) => Object.keys(c.resources).filter((n) => /\.(png|jpe?g|gif|webp)$/i.test(n) && !n.startsWith("i-"));
const images = (c) => [...packaged(c), ...Object.keys(c.saved.images || {}), ...Object.keys(c.remote), ...(c.data.assets || []).map(n => "asset:" + n)];
let room = 90000; // System drops results over 131072 characters.
function img(c, name, cls = "") {
  if (typeof name === "string" && name.startsWith("asset:") && c.data.assets?.includes(name.slice(6))) return '<img src="' + esc(name) + '" alt="" class="' + cls + '">';
  let src = packaged(c).includes(name) ? name : Object.hasOwn(c.saved.images || {}, name) ? c.saved.images[name] : Object.hasOwn(c.remote, name) ? c.remote[name] : "";
  if (!src || (src !== name && (!DATA.test(src) || (room -= src.length) < 0))) return "";
  return '<img src="' + esc(src) + '" alt="" class="' + cls + '">';
}
const ic = (n) => '<img class="ic" src="i-' + n + '.png" alt="">';
const light = (v) => (v = v.length === 4 ? "#" + [...v.slice(1)].map((x) => x + x).join("") : v, [1, 3, 5].reduce((n, i, k) => n + parseInt(v.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) > 150);
const local = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const stamp = (ms) => new Date(ms).toString().slice(0, 10) + " • " + new Date(ms).toTimeString().slice(0, 5);
const hide = (o) => Object.entries(o).map(([k, v]) => '<input type="hidden" name="' + k + '" value="' + esc(v) + '">').join("");
// Buttons can't carry an ID, so each of these is a one-button form.
const go = (event, o, label, cls = "", title = "") =>
  '<form class="act" data-event="' + event + '">' + hide(o) + '<button class="' + cls + '"' + (title ? ' aria-label="' + esc(title) + '"' : "") + ">" + label + "</button></form>";
const op = (action, o, label, cls = "", title = "") => go(action, o, label, cls, title).replace("data-event", "data-action");
const top = (title, right = "", back = "dashboard") =>
  '<header class="top"><button class="round" data-page="' + back + '" aria-label="Back">' + ic("back") + '</button><h1>' + esc(title) + '</h1><div class="right">' + right + "</div></header>";
const label = (v) => '<h2 class="label">' + v + "</h2>";
const field = (title, name, value, hint = "", extra = "") =>
  '<label class="field"><span class="label">' + title + '</span><input name="' + name + '" value="' + esc(value) + '" placeholder="' + esc(hint) + '" ' + extra + "></label>";
const pick = (title, name, rows, value) =>
  '<label class="field"><span class="label">' + title + '</span><select name="' + name + '">' + rows.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === String(value ?? "") ? " selected" : "") + ">" + esc(l) + "</option>").join("") + "</select></label>";
const swatches = (value) => {
  const all = hex(value) && !SWATCHES.includes(value.toUpperCase()) ? [value, ...SWATCHES] : SWATCHES;
  return '<div class="swatches">' + all.map((x) => '<label style="--dot:' + x + '"><input type="radio" name="color" value="' + x + '" aria-label="' + x + '"' + (x.toUpperCase() === value?.toUpperCase() ? " checked" : "") + "></label>").join("") + "</div>";
};

function context(data, resources) {
  const spec = JSON.parse(resources["berrytree.json"]);
  const sample = !data.members && !data.profiles;
  const d = sample ? { ...SAMPLE, profiles: SAMPLE.profiles.map((p, i) => (i ? p : { ...p, description: resources["profile.txt"] })) } : data;
  const saved = data.storage?.berry || {};
  const profiles = new Map((d.profiles || []).map((p) => [p.id, p]));
  const people = (d.members || d.profiles).map((m) => ({ color: "#818CF8", ...profiles.get(m.id), id: m.id, name: m.name, art: saved.art?.[m.id] || {} }));
  const now = (d.history || []).find((r) => !r.endTime);
  const front = now ? [now.memberId, ...(now.cofronterIds || [])] : people.filter(p => d.front?.includes(p.name) && people.filter(x => x.name === p.name).length === 1).map(p => p.id);
  let remote = data.network?.images || {};
  if (Array.isArray(data.network) && typeof data.network[0] === "string") {
    try { remote = JSON.parse(data.network[0])?.images || {}; } catch { remote = {}; }
  }
  return { spec, sample, data, d, saved, people, now, front, resources, folders: d.folders || [], pins: saved.pins || [], remote,
    theme: { ...spec.theme, ...saved.theme }, by: (id) => people.find((p) => p.id === id) };
}
const avatar = (c, p) => '<span class="avatar" style="--mc:' + hex(p.color, "#818CF8") + '">' + (img(c, p.art.avatar) || "<span>" + esc(p.avatarEmoji || [...p.name][0] || "?") + "</span>") + img(c, p.art.frame, "frame") + "</span>";

/* ---------- Pages ---------- */
function dashboard(c) {
  return '<header class="top"><span></span><h1>' + esc(c.saved.system?.name || "Dashboard") + '</h1><div class="right"><button class="round" data-page="theme" aria-label="Theme Studio">' + ic("palette") + '</button></div></header>' +
    '<section class="card"><div class="split">' + label("Fronting") + '<button class="link" data-page="switching">View</button></div>' + fronters(c) + "</section>" +
    '<div class="tiles">' + TILES.map(([name, icon, page]) => {
      const inner = "<span class=\"icon\">" + ic(icon) + "</span><span>" + name + "</span>";
      if (NATIVE[name]) return '<button class="tile" data-native="' + NATIVE[name] + '">' + inner + "</button>";
      return page ? '<button class="tile" data-page="' + page + '">' + inner + "</button>" : go("stub", { title: name }, inner, "tile");
    }).join("") + "</div>";
}
function fronters(c) {
  const rows = c.front.map(c.by).filter(Boolean);
  if (!rows.length) return '<p class="hint">' + (c.d.front?.length ? esc(c.d.front.join(", ")) : "No one is fronting") + "</p>";
  return rows.map((p) => go("member", { id: p.id }, avatar(c, p) + "<span>" + esc(p.name) + "</span>", "person")).join("");
}
function members(c, s) {
  const q = (s.q || "").toLowerCase();
  const matches = c.people.filter((p) => p.name.toLowerCase().includes(q) && (s.only !== "Pinned" || c.pins.includes(p.id)));
  const inFolder = s.only && s.only !== "Pinned" ? c.folders.find(f => f.name === s.only) : null;
  const filtered = inFolder ? matches.filter(p => inFolder.memberIds?.includes(p.id)) : matches;
  const offset = Math.min(s.memberOffset || 0, Math.max(0, Math.floor((filtered.length - 1)/36)*36));
  const show = filtered.slice(offset,offset+36);
  const turn = (at,text) => go("memberPage",{offset:at},text,"dark");
  const pages = (offset ? turn(offset-36,"Previous members") : "") +
    (offset+36 < filtered.length ? turn(offset+36,"More members") : "");
  const filed = new Set(c.folders.flatMap((f) => f.memberIds || []));
  let groups = [...c.folders.map((f) => [f.name, f.color, show.filter((p) => f.memberIds?.includes(p.id))]), ["Unfiled", "", show.filter((p) => !filed.has(p.id))]];
  if (s.only && s.only !== "Pinned") groups = groups.filter((g) => g[0] === s.only);
  const chip = (name, icon) => go("only", { name }, icon + esc(name), "chip" + (s.only === name ? " on" : ""));
  const item = (p) => '<div class="member" style="--mc:' + hex(p.color, "#818CF8") + '">' + img(c, p.art.banner, "banner") +
    go("member", { id: p.id }, avatar(c, p) + "<span>" + esc(p.name) + (s.view === "list" ? [p.pronouns, p.role].filter(Boolean).map((v) => "<small>" + esc(v) + "</small>").join("") : "") + "</span>", "open") +
    (c.front.includes(p.id) ? '<span class="pill on">' + ic("sun") + "<span>Fronting</span></span>" : go("front", { id: p.id }, ic("moon") + "<span>Front</span>", "pill", "Set " + p.name + " as fronting")) + "</div>";
  const mode = (v, icon) => go("view", { view: v }, icon, "round" + (s.view === v ? " on" : ""), v + " view");
  return top("Members", '<button class="round" data-page="switching" aria-label="Fronting">' + ic("sun") + "</button>" + go("edit", {}, ic("plus"), "round main", "Add member")) +
    '<div class="bar"><form class="search" data-event="find"><input type="search" name="q" aria-label="Search members" placeholder="Search" value="' + esc(s.q) + '"><button aria-label="Search">' + ic("search") + '</button></form>' + mode("grid", ic("grid")) + mode("list", ic("list")) + '</div><div class="chips">' + chip("Pinned", ic("pin")) + c.folders.map((f) => chip(f.name, '<i class="dot" style="background:' + hex(f.color, "#9FB0CC") + '"></i>')).join("") + "</div>" +
    groups.map(([name, color, rows]) => {
      const shut = s.shut?.[name] ?? c.saved.folders === "closed";
      return '<section class="folder" style="--fc:' + hex(color, "#46587A") + '">' + go("fold", { name }, "<span>" + ic(shut ? "right" : "down") + ic("folder") + esc(name) + "</span><span>" + rows.length + "</span>", "head") +
        (shut ? "" : '<div class="' + (s.view === "list" ? "list" : "grid") + '">' + (rows.map(item).join("") || '<p class="hint">No members</p>') + "</div>") + "</section>";
    }).join("") + pages;
}
function member(c, s) {
  const p = c.by(s.id);
  if (!p) return top("Member", "", "members") + '<p class="hint">Choose someone from Members.</p>';
  const b = berry(c, p.description || p.profileMarkdown || "");
  const links = (c.d.relationships || []).find((r) => r.id === p.id)?.relationships || [];
  return (b.page ? '<div class="pagebg" style="' + b.page + '">' + b.pageImg + "</div>" : "") +
    top(p.name, go("edit", { id: p.id }, ic("edit"), "round", "Edit") + (c.sample ? "" : op("members.archive", { id: p.id }, ic("trash"), "round danger", "Archive")), "members") +
    '<section class="profile" style="--mc:' + hex(p.color, "#818CF8") + '">' + img(c, p.art.banner, "banner") + '<div class="pinspot">' + go("pin", { id: p.id }, ic("pin"), "round" + (c.pins.includes(p.id) ? " on" : ""), "Pin") + "</div>" + avatar(c, p) + "<h2>" + esc(p.name) + "</h2>" +
    (p.pronouns || p.role ? '<p class="hint">' + esc([p.pronouns, p.role].filter(Boolean).join(" · ")) + "</p>" : "") + "</section>" +
    (c.front.includes(p.id) ? '<p class="primary">' + ic("sun") + "Fronting</p>" : go("front", { id: p.id }, ic("sun") + "Set as fronting", "primary")) +
    (b.html ? '<section class="card desc" style="' + b.box + '">' + b.boxImg + label("Description") + '<div class="md">' + b.html + "</div></section>" : "") +
    '<section class="card">' + label("Relationships") + (links.map((r) => "<p>" + esc(r.type) + " · " + esc(c.by(r.targetMemberId)?.name || "Unlisted member") + "</p>").join("") || '<p class="hint">No relationships yet</p>') + (c.sample || c.people.length < 2 ? "" : '<details><summary>+ Add</summary><form data-action="relationships.add">' + hide({ memberId: p.id }) + pick("Member", "targetMemberId", c.people.filter((x) => x.id !== p.id).map((x) => [x.id, x.name])) + field("Type", "type", "", "e.g. Sibling", "required") + '<button class="primary">Add relationship</button></form></details>') + "</section>" +
    (c.d.fields || []).map((f) => { const v = (c.d.fieldValues || []).find((r) => r.id === p.id)?.values?.[f.id]; const b = berry(c, String(v || ""), true); return '<section class="card desc" style="' + b.box + '">' + b.boxImg + label(esc(f.name)) + (v ? '<div class="md">' + b.html + "</div>" : "") + '<details><summary class="hint">Edit</summary><form data-action="fieldValues.update">' + hide({ memberId: p.id, fieldId: f.id }) + '<textarea name="value" aria-label="' + esc(f.name) + '">\n' + esc(v) + '</textarea><button class="primary">Save</button></form></details></section>'; }).join("") +
    '<section class="card split"><div>' + label("Member ID") + "<p>" + (s.shown ? esc(p.id) : "••••••") + "</p></div>" + go("reveal", {}, ic("eye"), "round", s.shown ? "Hide ID" : "Show ID") + "</section>";
}
function edit(c, s, combined = false) {
  const p = c.by(s.id) || { id: "", name: "", color: SWATCHES[2], ...c.data.memberTemplate?.[0], art: {} };
  if (p.id && !c.sample && (!c.data.profiles || profilePage(c,p.id))) {
    return top("Edit Member","","member") + '<section class="card">' + (c.data.profiles ?
      go("edit",{id:p.id},"Load profile","primary") : '<p class="hint">Allow profile access to edit these details.</p>') + '</section>';
  }
  const files = [["", "None"], ...images(c).map((n) => [n, n])];
  const ready = Object.entries(c.spec.tags).map(([k, t]) => "<p><code>{" + k + "}</code> " + (t.status === "stub" ? '<span class="hint">placeholder</span>' : "") + "</p>").join("");
  return top(p.id ? "Edit Member" : "New Member", "", p.id ? "member" : "members") +
    '<section class="profile" style="--mc:' + hex(p.color, "#818CF8") + '">' + img(c, p.art.banner, "banner") + avatar(c, { ...p, name: p.name || "+" }) + "</section>" +
    (p.id && !combined ? '<form class="inline" data-event="save">' + hide({ id: p.id, only: "name" }) + field("Name", "name", p.name, "", "required") + '<button class="round main" aria-label="Save name">' + ic("check") + "</button></form>" : "") + '<form data-event="save">' + (p.id && combined ? hide({ id: p.id }) + field("Name", "name", p.name, "", "required") : p.id ? hide({ id: p.id, name: p.name }) : field("Name", "name", "", "", "required")) + field("Pronouns", "pronouns", p.pronouns, "e.g. she/her") + field("Role", "role", p.role, "e.g. Protector") + field("Emoji (optional)", "emoji", p.avatarEmoji) +
    '<label class="field"><span class="label">Description</span><textarea name="description" placeholder="Tell us about this part of you…">\n' + esc(p.description) + "</textarea></label>" + label("Color") + swatches(p.color) + '<button class="primary">Save</button></form>' +
    (p.id ? '<form class="card" data-event="art">' + hide({ id: p.id }) + pick("Banner", "banner", files, p.art.banner) + pick("Avatar", "avatar", files, p.art.avatar) + pick("Frame", "frame", files, p.art.frame) + '<p class="hint">Add more in Image Library.</p><button class="primary">Save images</button></form>' : "") +
    '<details class="card"><summary>Supported tags</summary>' + ready + "</details>";
}
function folderMembers(c, folder, state) {
  if (c.sample || !c.people.length) return "";
  const toggle = go("selectFolder",{id:folder.id},"Change membership","dark");
  if (state.manageFolder !== folder.id) return toggle;
  const choices = c.people.map(p => [p.id, p.name + (folder.memberIds?.includes(p.id) ? " (in folder)" : "")]);
  return toggle + '<form data-action="folders.assign">' + hide({id:folder.id}) +
    pick("Member","memberId",choices) + pick("Membership","included",[["true","Include"],["false","Remove"]]) +
    '<button class="primary">Save</button></form>';
}
function folders(c, s) {
  return top("Folders") + '<section class="card">' + label("Default state in members list") + '<div class="row">' + [["open", "Always open"], ["closed", "Always collapsed"]].map(([state, l]) => go("folderState", { state }, l, "dark" + ((c.saved.folders || "open") === state ? " on" : ""))).join("") + "</div></section>" + '<form class="card" data-event="folder">' + label("New folder") + '<input name="name" aria-label="Folder name" placeholder="Name" required>' + swatches(SWATCHES[0]) + '<button class="primary">' + ic("plus") + 'Save</button></form>' +
    c.folders.map((f) => '<section class="card edge" style="--fc:' + hex(f.color, "#46587A") + '"><h3>' + esc(f.name) + '</h3><p class="hint">' + (f.memberIds?.length || 0) + ' members</p><div class="row"><button class="dark" data-page="members">Members</button>' + (c.sample ? "" : op("folders.delete", { id: f.id }, "Delete", "dark danger")) + folderMembers(c, f, s) + '</div><details><summary class="hint">Rename</summary><form data-event="folder">' + hide({ id: f.id }) + '<input name="name" aria-label="New name" required value="' + esc(f.name) + '"><button class="primary">Rename</button></form></details></section>').join("");
}
function switching(c) {
  return top("Fronting") + '<section class="card">' + label("Now") + fronters(c) + (c.now && !c.sample ? op("front.end", {}, "End front", "dark danger") : "") + "</section>" +
    '<section class="card">' + label("Set as fronting") + c.people.filter((p) => !c.front.includes(p.id)).map((p) => go("front", { id: p.id }, avatar(c, p) + "<span>" + esc(p.name) + "</span>", "person")).join("") + "</section>" + backfill(c);
}
function theme(c) {
  const t = c.theme, names = { bg: "Background", surface: "Cards / surfaces", line: "Borders", button: "Buttons", buttonText: "Button text", text: "Body text", muted: "Subtle text" };
  return top("Accessibility") + '<section class="card">' + label("Presets") + '<div class="row">' + Object.keys(c.spec.presets).map((name) => go("preset", { name }, name, "dark")).join("") + "</div></section>" +
    '<form data-event="theme">' + Object.keys(names).map((k) => '<div class="card slot"><span class="block" style="background:' + hex(t[k]) + '"></span>' + field(names[k], k, hex(t[k], c.spec.theme[k]), "#25344D") + "</div>").join("") +
    pick("Font", "font", c.spec.fonts.map((f) => [f, f]), t.font) + pick("Tiles per row", "cols", ["2", "3", "4", "5"].map((n) => [n, n]), t.cols || "3") + '<button class="primary">Apply</button></form>' + go("resetTheme", {}, "Reset to default", "dark wide");
}
function backfill(c) {
  return '<form data-event="past">' + label("Backfill front entry") + '<div class="card">' + pick("Who was fronting?", "memberId", c.people.map((p) => [p.id, p.name])) + field("Started", "start", local(Date.now() - 7200000), "", 'type="datetime-local" required') + field("Ended", "end", local(Date.now() - 3600000), "", 'type="datetime-local" required') + field("Note (optional)", "notes", "") + '<button class="primary">' + ic("check") + "Save</button></div></form>";
}
// Pages reached from the dashboard without a file of their own.
const PANELS = {
  Companion(c) {
    const pet = c.saved.companion || {};
    return '<section class="card center">' + ic("paw") + '<h2>' + esc(pet.name || "Companion") + '</h2><p>' +
      (pet.lastVisit ? "Last visit · " + stamp(pet.lastVisit) : "Choose a name for your companion.") +
      '</p>' + (pet.name ? go("visit", {}, "Spend time together", "primary") : "") + '</section><form class="card" data-event="petName">' +
      field("Name", "name", pet.name, "", "required maxlength=80") + '<button class="primary">Save</button></form>';
  },
  Subsystems(c) {
    if (!c.sample && !c.data.profiles) return '<p class="hint">Allow profile access to view subsystems.</p>';
    const rows = c.people.map(p => [p.id,p.name]);
    const form = rows.length && !c.sample ? '<form class="card" data-action="profiles.update">' +
      pick("Member","id",rows) + pick("Parent member","parentMemberId",[["","None"],...rows]) +
      '<button class="primary">Change parent</button></form>' : "";
    const groups = new Map();
    for (const p of c.people) if (p.parentMemberId) {
      if (!groups.has(p.parentMemberId)) groups.set(p.parentMemberId,[]);
      groups.get(p.parentMemberId).push(p);
    }
    return form + ([...groups].map(([parent, children]) => '<section class="card">' +
      go("member",{id:parent},esc(c.by(parent)?.name || "Parent member"),"person") +
      children.map(child => go("member",{id:child.id},esc(child.name),"chip")).join("") + '</section>').join("") ||
      '<p class="hint">No subsystems in the current profile snapshot.</p>');
  },
  Templates(c) {
    const t = c.data.memberTemplate?.[0] || {};
    return (c.data.memberTemplate ? '<form class="card" data-action="memberTemplate.update">' + label("New member defaults") +
      field("Pronouns","pronouns",t.pronouns) + field("Role","role",t.role) + field("Emoji","avatarEmoji",t.avatarEmoji) +
      '<label class="field"><span class="label">Description</span><textarea name="description">\n' + esc(t.description) + '</textarea></label><button class="primary">Save defaults</button></form>' : "") + list(c, "Templates");
  },
  "User Report"(c) {
    const counts = [["Members", c.d.members], ["Folders", c.d.folders], ["Fronting entries", c.d.history], ["Journal entries", c.d.journalEntries]];
    return '<section class="card">' + label("Current snapshot") + counts.map(([name, rows]) =>
      '<p class="split"><span>' + name + '</span><strong>' + (Array.isArray(rows) ? rows.length : "Unavailable") + '</strong></p>').join("") +
      '<button class="dark" data-native="analytics">Open analytics</button></section>';
  },
  "Image Library": (c) => '<div class="grid">' + images(c).map((n) => '<div class="card center">' + img(c, n, "thumb") + "<p>" + esc(n) + "</p>" + (c.saved.images?.[n] ? go("dropImage", { name: n }, "Remove", "dark danger") : "") + "</div>").join("") + '</div><form class="card" data-event="addImage">' + label("Add image") + field("Name", "name", "", "my-banner", "required") + '<label class="field"><span class="label">Image text</span><textarea name="src" required placeholder="data:image/webp;base64,…"></textarea></label><p class="hint">Make image text with image-tool.html. Space is limited, so keep each image small.</p><button class="primary">Save image</button></form>',
  "System Profile"(c) {
    const y = c.saved.system || {}, b = berry(c, y.description || "");
    return '<section class="profile">' + img(c, y.banner, "banner") + '<span class="avatar">' + (img(c, y.avatar) || ic("tree")) + "</span><h2>" + esc(y.name || "Your system") + '</h2><p class="hint">' + esc(y.status) + "</p></section>" + (b.html ? '<section class="card desc" style="' + b.box + '">' + b.boxImg + '<div class="md">' + b.html + "</div></section>" : "") +
      '<form class="card" data-event="system">' + field("Name", "name", y.name) + field("Status", "status", y.status) + pick("Banner", "banner", [["", "None"], ...images(c).map((n) => [n, n])], y.banner) + pick("Avatar", "avatar", [["", "None"], ...images(c).map((n) => [n, n])], y.avatar) + '<label class="field"><span class="label">Description</span><textarea name="description">\n' + esc(y.description) + '</textarea></label><button class="primary">Save</button></form>';
  },
  "Fronting History": (c,s) => (c.d.history || []).slice(0, 50).map((r) => '<section class="card"><strong>' + esc([r.memberId, ...(r.cofronterIds || [])].map((id) => c.by(id)?.name || "Unknown").join(", ")) + '</strong><p class="hint">' + stamp(r.startTime) + " – " + (r.endTime ? stamp(r.endTime) : "now") + "</p></section>").join("") + pager(c,s,"history") + backfill(c),
  "Custom Fields": (c) => (c.d.fields || []).map((f) => '<section class="card split"><strong>' + esc(f.name) + "</strong>" + op("fields.delete", { id: f.id }, ic("trash"), "round danger", "Delete " + f.name) + "</section>").join("") + '<form class="card" data-event="send">' + hide({ op: "fields.add" }) + field("Name", "name", "", "", "required") + pick("Type", "fieldType", [["text", "Text"], ["markdown", "Markdown"]]) + '<button class="primary">Add field</button></form>',
  Journal: (c,s) => '<form class="card" data-event="send">' + hide({ op: "journalEntries.add" }) + '<label class="field"><span class="label">New entry</span><textarea name="text" required></textarea></label><button class="primary">Save</button></form>' + (c.d.journalEntries || []).slice(0, 50).map((e) => '<section class="card"><p class="hint">' + (e.timestamp ? stamp(e.timestamp) : "") + '</p><div class="md">' + berry(c,String(e.text || "").slice(0, 2000)).html + "</div></section>").join("") + pager(c,s,"journalEntries"),
  "System Map": map,
  Relationships: map,
  "How-tos": (c) => '<section class="card">' + label("Supported tags") + Object.entries(c.spec.tags).map(([k, t]) => "<p><code>{" + k + "}</code> " + esc(t.args.join(", ")) + "</p>").join("") + "</section>",
};
// Members on a circle, joined by rotated 2px lines. Positions are in px.
function map(c, movable = false) {
  const people = c.people.slice(0, 24), n = people.length, size = Math.max(320, n * 34), mid = size / 2, r = mid - 44;
  const at = new Map(people.map((p, i) => [p.id, [mid + r * Math.sin((i * 2 * Math.PI) / n), mid - r * Math.cos((i * 2 * Math.PI) / n)]]));
  if (movable === true) for (const p of people) {
    const point = c.saved.positions?.["map-" + p.id];
    if (point) at.set(p.id, [num(point.x, 24, size - 24, mid),num(point.y, 24, size - 24, mid)]);
  }
  const rows = (c.d.relationships || []).flatMap((m) => (m.relationships || []).map((x) => ({ from: m.id, to: x.targetMemberId, type: x.type })));
  const lines = rows.filter((x) => at.has(x.from) && at.has(x.to)).map((x) => {
    const [a, b] = at.get(x.from), [d, e] = at.get(x.to);
    return '<div class="edgeline" style="left:' + a + "px;top:" + b + "px;width:" + Math.hypot(d - a, e - b) + "px;transform:rotate(" + Math.atan2(e - b, d - a) + 'rad)"></div>';
  });
  return '<section class="card mapbox"><div class="map" style="width:' + size + "px;height:" + size + 'px">' + lines.join("") + people.map((p) => '<div class="node"' + (movable === true ? ' data-movable="map-' + esc(p.id) + '"' : '') + ' style="left:' + at.get(p.id)[0] + "px;top:" + at.get(p.id)[1] + 'px">' + (movable === true ? '<span class="handle" title="Drag member">⠿</span>' : '') + go("member", { id: p.id }, avatar(c, p) + "<small>" + esc(p.name) + "</small>") + "</div>").join("") + "</div></section>" + rows.map((x) => '<p class="hint">' + esc((c.by(x.from)?.name || "Unlisted") + " → " + (c.by(x.to)?.name || "Unlisted") + " · " + x.type) + "</p>").join("") + (rows.length ? "" : '<p class="hint center">Add relationships from a member’s page.</p>');
}
function list(c, name) {
  return (c.saved.lists?.[name] || []).map((x, i) => '<section class="card"><div class="split"><strong>' + esc(x.title) + "</strong>" + go("dropItem", { list: name, i }, ic("trash"), "round danger", "Delete " + x.title) + '</div><div class="md">' + berry(c, x.text || "").html + "</div>" + (name === "Useful Links" && /^https:\/\//i.test(x.text) ? go("link", {url:x.text.trim()}, "Open link", "dark") : "") + "</section>").join("") + '<form class="card" data-event="addItem">' + hide({ list: name }) + field("Title", "title", "", "", "required") + '<label class="field"><span class="label">Text</span><textarea name="text"></textarea></label><button class="primary">Add</button></form>';
}
function stub(c, s) {
  const name = s.title || "BerryTree";
  if (BLOCKED.includes(name)) return top(name) + '<section class="card center"><p>Manage this in PluralLog Settings.</p><button class="primary" data-native="settings">Open Settings</button></section>';
  return top(name) + (Object.hasOwn(PANELS, name) ? PANELS[name](c,s) : LISTS.includes(name) ? list(c, name) : '<button class="dark" data-page="dashboard">Dashboard</button>');
}

/* ---------- Tags ---------- */
// {name:first|key:value}. The first value lands in a[0], the rest by key.
function args(raw = "") {
  const a = { 0: "" };
  raw.split("|").forEach((part, i) => {
    const m = part.match(/^\s*(?!https?:)([a-z_]+)\s*:\s*(.*)$/i);
    if (m) a[m[1].toLowerCase()] = m[2].trim();
    else a[i] = part.trim();
  });
  return a;
}
const col = (a, or) => hex(a.color, or);
const wrap = (cls, style = "") => ['<span class="' + cls + '" style="' + style + '">', "</span>"];
const open2 = (url, text, cls, style) => ['<form class="act inlineform" data-event="link">' + '<input type="hidden" name="url" value="' + (url || "") + '"><button class="' + cls + '" style="' + (style || "") + '">' + text + "</button></form>"];
const fillbar = (v, a) => "conic-gradient(" + col(a, "#818CF8") + " " + v * 100 + "%," + hex(a.track, "#8883") + " 0)";
const DRAW = {
  shadow: (a) => wrap("", "text-shadow:1px 2px 3px " + hex(a[0], "#000")),
  glow: (a) => wrap("", "text-shadow:0 0 8px " + hex(a[0], "#818CF8")),
  neon: (a) => { const k = hex(a[0], "#818CF8"); return wrap("", "text-shadow:0 0 4px " + k + ",0 0 12px " + k + ",0 0 24px " + k); },
  gradient: (a) => wrap("cliptext", gradient({ ...a, angle: 90 })),
  "gradient-text": (a) => DRAW.gradient(a),
  ...Object.fromEntries(["rainbow", "glitch", "typewriter", "shake", "blink", "bounce"].map((n) => [n, () => wrap("fx " + n + (n === "rainbow" ? " cliptext" : ""))])),
  spoiler: () => ['<label class="spoiler"><input type="checkbox" aria-label="Show spoiler"><span>', "</span></label>"],
  canvas: (a, c) => {
    const w = num(a.borderwidth ?? a.border_width ?? a.gradient_width, 0, 30, 1), bg = hex(a.bg, "var(--bg)"), [x, y] = (a.border_gradient || "").split(",").map((v) => hex(v.trim())), neon = hex(a.border_neon), k = hex(a.corners);
    const line = x && y ? "border:" + w + "px solid transparent;background:linear-gradient(" + bg + "," + bg + ") padding-box,linear-gradient(" + num(a.gradient_angle, 0, 360, 90) + "deg," + x + "," + y + ") border-box;" : "background:" + bg + ";" + edge({ width: w, style: a.borderstyle === "march" ? "dashed" : a.borderstyle }, neon || a.border);
    const glow = neon || hex(a.glow);
    return ['<div class="canvas ' + (/pulse|march/i.test(a.animated) ? "pulse" : "") + '" style="width:' + num(a.w, 20, 2000, 320) + "px;height:" + num(a.h, 20, 4000, 200) + "px;border-radius:" + num(a.radius, 0, 200, 12) + "px;" + line + (glow ? "box-shadow:0 0 " + num(a.neon_glow, 0, 60, 14) + "px " + glow + ";" : "") + (hex(a.outline) ? "outline:" + num(a.outlinewidth, 1, 20, 1) + "px solid " + a.outline + ";outline-offset:" + num(a.outline_offset ?? a.outlineoffset, -40, 40, 3) + "px;" : "") + '">' + (k ? ["tl", "tr", "bl", "br"].map((n) => '<span class="corner ' + n + '" style="--k:' + k + ";--s:" + num(a.corner_size, 4, 80, 16) + "px;--w:" + num(a.corner_width, 1, 12, 2) + 'px"></span>').join("") : ""), "</div>"];
  },
  pos: (a) => ['<div style="position:absolute;left:' + num(a.x, -2000, 2000, 0) + "px;top:" + num(a.y, -4000, 4000, 0) + "px;" + (a.w ? "width:" + num(a.w, 1, 2000, 100) + "px;" : "") + (a.h ? "height:" + num(a.h, 1, 4000, 100) + "px;" : "") + "transform:rotate(" + num(a.rotate, -360, 360, 0) + 'deg)">', "</div>"],
  drag: (a) => DRAW.pos(a),
  stack: (a) => { const [x, y] = (a.offset || "8,8").split(","); return ['<div class="stack" style="--x:' + num(x, -200, 200, 8) + "px;--y:" + num(y, -200, 200, 8) + "px;--r:" + num(a.rotate, -90, 90, 0) + 'deg">', "</div>"]; },
  scrollbox: (a, c) => ['<div class="inner scroll" style="height:' + num(a.height, 40, 1000, 160) + "px;background:" + hex(a.bg, "transparent") + ";border-radius:" + num(a.radius, 0, 60, 11) + "px;" + edge({ width: a.borderwidth }, a.border) + '">' + img(c, a.bgimage, "boxbg"), "</div>"],
  accordion: () => ["<div>", "</div>"],
  note: (a) => ['<div class="note" style="background:' + col(a, "#FDE68A") + ";transform:rotate(" + num(a.tilt, -20, 20, -2) + 'deg)">', "</div>"],
  terminal: (a) => ['<div class="term" style="color:' + col(a, "#34D399") + '">' + (a.prompt || "$") + " ", "</div>"],
  ascii: (a) => ['<div class="ascii" style="color:' + col(a, "inherit") + '">', "</div>"],
  marquee: (a) => ['<span class="marquee"><span style="animation-duration:' + num(a.speed, 2, 120, 20) + "s;animation-direction:" + (a.direction === "right" ? "reverse" : "normal") + '">', "</span></span>"],
  ticker: (a) => { const m = DRAW.marquee(a); return [m[0] + '<b style="color:' + col(a, "inherit") + '">' + a[0].split(";").join(" • ") + "</b>" + m[1]]; },
  btn: (a) => open2(a[1], a[0], "btn", a.variant === "outline" || a.variant === "ghost" ? "color:" + col(a, "var(--text)") + (a.variant === "outline" ? ";border-color:currentColor" : "") : "background:" + col(a, "#818CF8") + ";color:#0b1220"),
  social: (a) => open2(a.url, a[0] + " " + (a[1] || ""), "btn", "border-color:var(--line)"),
  spotify: (a) => open2("https://open.spotify.com/" + (/^(track|album|playlist|artist|episode|show)$/.test(a.kind) ? a.kind : "track") + "/" + a[0].replace(/\W/g, ""), "Open in Spotify", "btn", "background:#34D399;color:#0b1220"),
  audio: (a) => open2(a[0], "Open audio", "btn", "border-color:var(--line)"),
  segments: (a) => { const m = Math.round(num(a.max, 1, 40, 5)), n = num(a[0], 0, m, 0); return ['<div class="segs">' + Array.from({ length: m }, (_, i) => '<span style="background:' + (i < n ? col(a, "#818CF8") : hex(a.track, "#8883")) + '"></span>').join("") + "</div>"]; },
  ring: (a) => { const z = num(a.size, 24, 300, 80), m = num(a.max, 1, 1e9, 100); return ['<span class="ring" style="width:' + z + "px;height:" + z + "px;--t:" + num(a.thickness, 2, 60, 8) + "px;--g:" + fillbar(num(a[0], 0, m, 0) / m, a) + '"><span>' + (a.label || a[0]) + "</span></span>"]; },
  stamp: (a) => ['<span class="stamp" style="color:' + col(a, "#F87171") + ";transform:rotate(" + num(a.angle, -90, 90, -8) + 'deg)">' + a[0] + "</span>"],
  step: (a) => ['<div class="hint">' + a[0] + " of " + (a.total || a[0]) + (a.label ? " · " + a.label : "") + "</div>" + DRAW.segments({ ...a, max: a.total })[0]],
  countdown: (a) => { const ms = new Date(a[0] + "T00:00").getTime() - Date.now(); if (!Number.isFinite(ms)) return [""]; const h = Math.floor(Math.abs(ms) / 36e5); return ['<div class="inner center"><strong style="color:' + col(a, "inherit") + '">' + Math.floor(h / 24) + "d" + (a.show ? " " + (h % 24) + "h" : "") + (ms < 0 ? " ago" : "") + "</strong>" + (a.label ? "<br>" + a.label : "") + "</div>"]; },
  c: (a) => ['<span style="color:' + hex(a[0], "inherit") + '">', "</span>"],
  hl: (a) => ['<span class="hl" style="background:' + hex(a[0], "#FBBF24") + '">', "</span>"],
  size: (a) => ['<span style="font-size:' + num(a[0], 8, 72, 16) + 'px">', "</span>"],
  s: (a) => ['<span style="font-size:' + (a[0] === "small" ? ".8em" : "1.3em") + '">', "</span>"],
  font: (a, c) => ['<span style="font-family:' + font(c, a[0]) + '">', "</span>"],
  a: (a) => ['<div style="text-align:' + (["center", "right", "justify"].includes(a[0]) ? a[0] : "left") + '">', "</div>"],
  row: (a) => ['<div class="row" style="gap:' + num(a.gap, 0, 64, 8) + 'px">', "</div>"],
  columns: (a) => ['<div class="columns" style="--n:' + num(a[0], 1, 4, 2) + '">', "</div>"],
  card: (a) => ['<div class="inner" style="' + edge(a, a.border) + '">', "</div>"],
  quote: () => ['<div class="quote">', "</div>"],
  titlebox: (a) => ['<div class="inner" style="border-color:' + col(a, "var(--line)") + '"><strong>' + a[0] + "</strong><br>", "</div>"],
  callout: (a) => ['<div class="inner callout ' + (["warn", "error", "success"].includes(a[0]) ? a[0] : "info") + '">' + (a.title ? "<strong>" + a.title + "</strong><br>" : ""), "</div>"],
  collapse: (a) => ['<details class="inner" style="background:' + hex(a.bg, "transparent") + ";border-color:" + hex(a.border, "var(--line)") + '"><summary>' + (a[0] || a.label || "More") + "</summary>", "</details>"],
  kbd: (a) => ["<code>" + a[0] + "</code>"],
  tag: (a) => DRAW.badge(a),
  badge: (a) => ['<span class="badge' + (a.variant === "outline" ? " outline" : "") + '" style="--k:' + col(a, "#818CF8") + '">' + a[0] + "</span>"],
  chip: (a) => ['<span class="badge outline" style="--k:' + col(a, "#818CF8") + '">' + a[0] + "</span>"],
  divider: (a) => ['<hr style="border-top:2px ' + (["dotted", "dashed", "double"].includes(a[0]) ? a[0] : "solid") + " " + col(a, "var(--line)") + '">'],
  stat: (a) => ['<div class="inner"><span class="label">' + a[0] + '</span><br><strong style="color:' + col(a, "inherit") + '">' + (a.value || "") + "</strong></div>"],
  progress: (a) => [(a.label ? '<div class="meterlabel"><b>' + a.label + "</b><span>" + num(a[0], 0, 1e9, 0) + " / " + num(a.max, 1, 1e9, 100) + "</span></div>" : "") + '<div class="meter"><div style="width:' + Math.min(100, (num(a[0], 0, 1e9, 0) / num(a.max, 1, 1e9, 100)) * 100) + "%;background:" + col(a, "var(--button)") + '"></div></div>'],
  rating: (a) => {
    const max = Math.round(num(a.max, 1, 10, 5)), n = Math.round(num(a[0], 0, max, 0));
    return ['<span style="color:' + col(a, "#FBBF24") + '">' + (a.filled || "★").repeat(n) + (a.empty || "☆").repeat(max - n) + "</span>"];
  },
};
function edge(a, color) {
  if (!hex(color)) return "";
  const line = num(a.width, 1, 20, 1) + "px ", how = a.style || "solid";
  if (["top", "bottom", "tb"].includes(how)) return "border:0;" + (how !== "bottom" ? "border-top:" + line + "solid " + color + ";" : "") + (how !== "top" ? "border-bottom:" + line + "solid " + color + ";" : "");
  return (how === "outline" ? "outline:" : "border:") + line + (["dashed", "dotted", "double"].includes(how) ? how : "solid") + " " + color + ";";
}
function gradient(a) {
  const [x, y] = (a[0] || "").split(",").map((v) => hex(v.trim()));
  return x && y ? "background:linear-gradient(" + num(a.angle, 0, 360, 180) + "deg," + x + "," + y + ");" : "";
}
function berry(c, source, isField = false) {
  const out = { page: "", pageImg: "", box: "", boxImg: "", html: "" };
  const fill = (a) => (hex(a[0]) ? "background:" + a[0] + ";" : "");
  const SET = {
    bg: (a) => { out.pageImg = img(c, a[0], a.fit === "contain" ? "contain" : a.fit === "stretch" ? "stretch" : ""); if (a.blur) out.page += "filter:blur(" + num(a.blur, 0, 40, 0) + "px);"; out.page += "opacity:" + (1 - num(a.dim, 0, 100, 0) / 100) + ";"; },
    "bg-color": (a) => (out.page += fill(a)), "bg-gradient": (a) => (out.page += gradient(a)),
    descbg: (a) => (out.boxImg = img(c, a[0], "boxbg")), "descbg-color": (a) => (out.box += fill(a)), "descbg-gradient": (a) => (out.box += gradient(a)),
    border: (a) => (out.box += edge(a, a[0])),
  };
  if (isField) {
    SET.bg = SET.descbg; SET["bg-color"] = SET["descbg-color"]; SET["bg-gradient"] = SET["descbg-gradient"];
  }
  const text = esc(source).replace(/\{([a-z-]+)(?::([^{}]*))?\}/g, (all, name, raw) => (Object.hasOwn(SET, name) ? (SET[name](args(raw)), "") : all));
  // Tags, links and code are set aside first so their contents aren't read as markdown.
  const inline = (v) => {
    const kept = [], keep = (x) => "\u0001" + (kept.push(x) - 1) + "\u0002";
    let out = v
      .replace(/`([^`]+)`/g, (_, x) => keep("<code>" + x + "</code>"))
      .replace(/\{[^{}]*\}/g, keep)
      .replace(/!\[([^\]]*)\]\(([^)#]+)(?:#(\d+)x(\d+))?[^)]*\)/g, (_, alt, src, w, h) => {
        const pic = img(c, src);
        return keep(pic ? pic.replace(' class=""', w ? ' style="width:' + num(w, 1, 2000, 300) + "px;aspect-ratio:" + w + "/" + Math.max(1, h) + ';object-fit:cover"' : "") : '<span class="stub">Image: ' + (alt || src) + "</span>");
      })
      .replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, (_, text, url) => keep(open2(url, text, "link", "")[0]))
      .replace(/@\[([^\]]+)\]/g, '<b class="mention">@$1</b>').replace(/\[\[([^\]]+)\]\]/g, '<span class="badge outline">$1</span>')
      .replace(/\*\*\*(.+?)\*\*\*/g, "<b><i>$1</i></b>").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>")
      .replace(/__(.+?)__/g, '<span class="ul">$1</span>').replace(/~~(.+?)~~/g, '<span class="strike">$1</span>');
    while (/\u0001\d+\u0002/.test(out)) out = out.replace(/\u0001(\d+)\u0002/g, (_, i) => kept[i]);
    return out;
  };
  const cells = (l) => l.trim().slice(1, -1).split("|").map((x) => inline(x.trim()));
  const rows = text.replace(/[\u0001\u0002]/g, "").trim().split("\n");
  const lines = rows.map((l, i) => {
    let m;
    if (/^\s*\{\/?[a-z-]+(:[^{}]*)?\}\s*$/.test(l)) return l.trim();
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const row = (x) => /^\s*\|.*\|\s*$/.test(x || "");
      if (/^[\s|:-]+$/.test(l)) return "";
      const head = /^[\s|:-]+$/.test(rows[i + 1] || "") && row(rows[i + 1]);
      return (row(rows[i - 1]) ? "" : "<table>") + "<tr>" + cells(l).map((x) => (head ? "<th>" + x + "</th>" : "<td>" + x + "</td>")).join("") + "</tr>" + (row(rows[i + 1]) ? "" : "</table>");
    }
    if ((m = l.match(/^(#{1,6}) (.+)/))) return "<h" + m[1].length + ">" + inline(m[2]) + "</h" + m[1].length + ">";
    if (l.startsWith("-# ")) return '<div class="caption">' + inline(l.slice(3)) + "</div>";
    if ((m = l.match(/^\s*(?:-|(\d+\.)) (.*)/))) return '<div class="li"><span>' + (m[1] || "•") + "</span><div>" + inline(m[2]) + "</div></div>";
    if ((m = l.match(/^(&gt;){1,2} (.*)/))) return '<div class="quote' + (l.startsWith("&gt;&gt;") ? " nested" : "") + '">' + inline(m[2]) + "</div>";
    return /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l) ? "<hr>" : inline(l) + "<br>";
  });
  const open = [];
  let uid = 0;
  const html = lines.join("")
    .replace(/\{tabs(?::[^{}]*)?\}([^]*?)\{\/tabs\}/g, (_, body) => {
      const id = "tabs" + hash(source).replace(/\W/g, "") + uid++;
      const parts = body.replaceAll("{/tab}", "").split(/\{tab:([^{}]*)\}/).slice(1), tabs = [];
      for (let i = 0; i < parts.length && tabs.length < 8; i += 2) tabs.push([parts[i], parts[i + 1]]);
      return '<div class="tabset">' + tabs.map((_, i) => '<input type="radio" name="' + id + '" id="' + id + "-" + i + '"' + (i ? "" : " checked") + ">").join("") + '<div class="tablabels">' + tabs.map((t, i) => '<label for="' + id + "-" + i + '">' + t[0] + "</label>").join("") + '</div><div class="panels">' + tabs.map((t) => "<div>" + t[1] + "</div>").join("") + "</div></div>";
    })
    .replace(/\{flip\}([^]*?)\{flip:back\}([^]*?)\{\/flip\}/g, '<label class="flip"><input type="checkbox" aria-label="Flip card"><span class="inner">$1</span><span class="inner">$2</span></label>');
  out.html = html.replace(/\{(\/?)([a-z-]+)(?::([^{}]*))?\}/g, (all, close, name, raw) => {
    const tag = Object.hasOwn(c.spec.tags, name) && c.spec.tags[name];
    if (!tag) return all;
    if (close) {
      const at = open.findLastIndex((o) => o[0] === name);
      return at < 0 ? "" : open.splice(at).reverse().map((o) => o[1]).join("");
    }
    if (tag.status === "ready" && Object.hasOwn(DRAW, name)) {
      let [start, end] = DRAW[name](args(raw), c, name === "drag" ? "tag-" + hash(source) + "-" + uid++ : "");
      if (name === "collapse" && open.some((o) => o[0] === "accordion")) start = start.replace("<details", '<details name="accordion"');
      if (end) open.push([name, end]);
      return start;
    }
    if (tag.kind === "widget" || name === "tab" || raw === "back") return '<span class="stub">' + name + "</span>";
    const el = tag.kind === "inline" ? "span" : "div";
    open.push([name, "</" + el + ">"]);
    return "<" + el + ' class="stub"><small>' + name + "</small> ";
  }) + open.reverse().map((o) => o[1]).join("");
  // Blocks bring their own spacing, so drop the line breaks touching them.
  out.html = out.html.replace(/(<\/(?:div|details|summary|table|h[1-6]|label)>|<hr[^>]*>|<(?:div|details)[^>]*>)(?:\s*<br>)+/g, "$1");
  return out;
}
