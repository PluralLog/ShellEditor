// Appended only to the package for the staging client.
const originalLibrary = PANELS["Image Library"];
// The picker replaces the paste form, and each image shows its own Remove button.
PANELS["Image Library"] = c => !c.data.assets ? originalLibrary(c) : (
  '<form class="card" data-action="assets.pick">' + field("Image name", "name", "", "my-avatar", "required") +
  '<button class="primary">Choose device image</button></form>' +
  '<div class="grid">' + images(c).map(n => {
    const name = n.startsWith("asset:") ? n.slice(6) : n;
    return '<div class="card center">' + img(c,n,"thumb") + "<p>" + esc(name) + "</p>" +
      (n !== name ? op("assets.remove", {name}, "Remove", "dark danger") :
        c.saved.images?.[n] ? go("dropImage", {name:n}, "Remove", "dark danger") : "") + "</div>";
  }).join("") + "</div>");

DRAW.drag = (a,c,key) => {
  const [start, end] = DRAW.pos({...a,...c.saved.positions?.[key]});
  return [start.replace('<div style="', '<div data-movable="' + esc(key) + '" style="touch-action:none;'), end];
};
const staticCountdown = DRAW.countdown;
DRAW.countdown = a => {
  const [html] = staticCountdown(a);
  const target = new Date(a[0] + "T00:00").getTime();
  return [html.replace("<strong ", '<strong data-countdown="' + target + '" data-hours="' + Boolean(a.show) + '" ')];
};

PAGES.edit = (c,s) => edit(c,s,true);
const saveProfile = ACTIONS.save;
ACTIONS.save = (f,c) => {
  const result = saveProfile(f,c);
  if (result?.op !== "profiles.update") return result;
  return {op:"profiles.save",fields:{...result.fields,name:f.name.trim()}};
};

const legacyContext = context;
context = (data, resources) => {
  const c = legacyContext(data,resources);
  c.saved = {...c.saved,...data["storage.keys"]};
  c.theme = {...c.spec.theme,...c.saved.theme};
  c.pins = c.saved.pins || [];
  for (const p of c.people) p.art = c.saved.art?.[p.id] || {};
  return c;
};
const legacyStore = store;
store = (c, change) => {
  if (!c.data["storage.keys"]) return legacyStore(c,change);
  const [[key,value]] = Object.entries(change);
  const fields = {key,value};
  if (JSON.stringify(fields).length > 62000) return "This preference is too large to save.";
  return {op:"storage.keys",fields};
};
const externalAudio = DRAW.audio;
DRAW.audio = (a,c) => /\.(mp3|ogg|wav)$/i.test(a[0]) && Object.hasOwn(c.resources,a[0])
  ? ['<audio controls src="' + esc(a[0]) + '"></audio>'] : externalAudio(a);

const baseImage = img;
img = (c,name,cls = "") => {
  if (typeof name === "string" && name.startsWith("profile:") && c.people.some(p => p.avatarAsset === name || p.bannerAsset === name))
    return '<img src="' + esc(name) + '" alt="" class="' + cls + '">';
  if (c.data.assets?.includes(name) && !Object.hasOwn(c.saved.images || {},name) && !Object.hasOwn(c.resources,name))
    return baseImage(c,"asset:"+name,cls);
  return baseImage(c,name,cls);
};
const imageContext = context;
context = (data,resources) => {
  const c = imageContext(data,resources);
  for (const p of c.people) p.art = {...p.art,avatar:p.art.avatar || p.avatarAsset,banner:p.art.banner || p.bannerAsset};
  return c;
};

PANELS.Reminders = c => {
  const notes = list(c,"Reminders");
  if (!Array.isArray(c.data.reminders)) return notes;
  return '<form class="card" data-event="schedule">' + field("Reminder","title","","","required maxlength=120") +
    field("When","when","","",'type="datetime-local" required') + '<button class="primary">Schedule</button></form>' +
    c.data.reminders.map(r => '<section class="card">' + label(esc(r.title)) + '<p>' + stamp(r.due) + '</p>' +
      op("reminders.remove",{id:r.id},"Cancel reminder","dark") + '</section>').join("") + notes;
};
ACTIONS.schedule = f => {
  const due = new Date(f.when).getTime();
  if (!f.title?.trim() || !(due > Date.now())) return "Enter a title and a future time.";
  return {op:"reminders.add",fields:{title:f.title.trim(),due}};
};

PANELS["System Map"] = c => map(c,true);
ACTIONS.move = (f,c) => {
  if (!f.id || !Number.isFinite(f.x) || !Number.isFinite(f.y)) return;
  return store(c,{positions:{...c.saved.positions,[f.id]:{x:Math.round(f.x),y:Math.round(f.y)}}});
};
