export const recordReads = [
  "channels",
  "messages",
  "journalEntries",
  "profiles",
  "history",
  "pollDetails",
  "pollVotes",
  "folders",
  "headspaces",
  "fields",
  "fieldValues",
  "frontMessages",
  "relationships",
  "memberTemplate",
];
export const recordWrites = [
  "relationships.add",
  "relationships.update",
  "relationships.delete",
  "memberTemplate.update",
  "channels.add",
  "channels.update",
  "channels.delete",
  "messages.send",
  "messages.update",
  "messages.pin",
  "messages.react",
  "messages.delete",
  "journalEntries.add",
  "journalEntries.update",
  "journal.delete",
  "journal.hide",
  "profiles.add",
  "profiles.update",
  "members.archive",
  "front.start",
  "front.end",
  "history.add",
  "history.update",
  "history.delete",
  "polls.add",
  "polls.vote",
  "polls.voteUnknown",
  "polls.unvote",
  "polls.unknown",
  "polls.close",
  "polls.delete",
  "folders.add",
  "folders.update",
  "folders.assign",
  "folders.move",
  "folders.delete",
  "headspaces.add",
  "headspaces.update",
  "headspaces.delete",
  "fields.add",
  "fields.update",
  "fields.delete",
  "fieldValues.update",
  "frontMessages.send",
  "frontMessages.read",
  "frontMessages.delete",
];
export const submenuKeys = [
  "memberDetail",
  "memberTemplate",
  "memberNew",
  "memberEdit",
  "memberFields",
  "memberFolders",
  "headspaces",
  "headspaceDetail",
  "headspaceNew",
  "headspaceEdit",
  "journalNew",
  "journalEdit",
  "switchPast",
  "switchEdit",
  "switchHistory",
  "conversation",
  "chatSearch",
  "pollNew",
  "orbit",
  "extendedAnalytics",
  "totalDuration",
  "switchTimeline",
  "averageDurations",
  "circadianPatterns",
];
export const permissions = [
  ...recordReads,
  ...recordWrites,
  "members",
  "journal",
  "front",
  "members.add",
  "members.update",
  "journal.add",
  "journal.update",
  "switch",
  "storage",
  "script",
  "network",
  "compose",
  "addMember",
  "editMember",
  "editJournal",
  "link",
  "stats",
  "polls",
];
export function build(files) {
  const c = JSON.parse(files["config.json"]);
  const check = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  check(
    typeof c.name === "string" && c.name.trim() && c.name.length <= 48,
    "Choose a name up to 48 characters.",
  );
  check(
    ["background", "ink", "accent"].every((k) =>
      /^#[a-f0-9]{6}$/i.test(c.palette?.[k]),
    ),
    "Choose three hex colours.",
  );
  check(
    Array.isArray(c.permissions) &&
      c.permissions.every((p) => permissions.includes(p)),
    "Check your permission names.",
  );
  const overlays = c.submenus ?? {};
  check(
    c.pages && typeof c.pages === "object" && !Array.isArray(c.pages),
    "Choose pages.",
  );
  check(
    typeof overlays === "object" && !Array.isArray(overlays),
    "Check submenus.",
  );
  for (const [name, page] of Object.entries(overlays)) {
    check(
      submenuKeys.includes(name) &&
        typeof page === "string" &&
        Object.hasOwn(c.pages, page),
      "Invalid submenu " + name,
    );
  }
  check(
    c.pages.dashboard || Object.keys(overlays).length,
    "Choose a dashboard or submenu.",
  );
  for (const [key, name] of Object.entries(c.pages)) {
    check(
      /^[a-z][a-zA-Z0-9_-]{0,39}$/.test(key) &&
        key !== "settings" &&
        typeof name === "string" &&
        name.endsWith(".html") &&
        files[name]?.trim(),
      "Missing or invalid page " + key,
    );
  }
  if (c.permissions.includes("network"))
    check(
      /^https:\/\/[a-z0-9.-]+(\/[^\\\s]*)?$/i.test(c.endpoint),
      "Set a fixed HTTPS endpoint.",
    );
  check(
    Object.keys(files).every(
      (n) =>
        /^[\w.-]+\.(html|css|js|json|txt|md|csv|png|jpe?g|gif|webp)$/.test(n) &&
        typeof files[n] === "string",
    ),
    "Check file names.",
  );
  const pkg = { version: 2, files };
  check(
    new TextEncoder().encode(JSON.stringify(pkg)).length <= 2097152,
    "Project exceeds 2 MiB.",
  );
  return pkg;
}
