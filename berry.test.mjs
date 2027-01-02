import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { build } from "./contract.mjs";
const files = Object.fromEntries(readdirSync("src-berry").filter((n) => /\.(html|css|js|json|txt)$/.test(n)).map((n) => [n, readFileSync("src-berry/" + n, "utf8")]));
const config = JSON.parse(files["config.json"]);
const { handle, berry, context, DRAW } = Function(files["main.js"] + "\nreturn {handle, berry, context, DRAW}")();
const run = (page, event = "load", data = {}, fields = {}, state = { id: "s1" }) => handle({ page, event, data, fields, state, resources: files });
const real = { members: [{ id: "a", name: "<b>Ash" }], storage: { other: 1 } };
test("package builds and every page renders", () => {
  build(files);
  for (const page of Object.keys(config.pages))
    for (const data of [{}, real]) assert.doesNotMatch(run(page, "load", data).updates[1].html, /undefined|NaN|\[object|<b>Ash/, page);
});
test("every tag is drawn and markup is escaped", () => {
  const c = context({}, files);
  for (const [name, t] of Object.entries(c.spec.tags)) if (t.kind !== "setting" && !["tabs", "tab", "flip"].includes(name)) assert.ok(DRAW[name], name);
  assert.doesNotMatch(Object.entries(c.spec.tags).map(([n]) => berry(c, "{" + n + ":1}x{/" + n + "}").html).join(""), /undefined|NaN/);
  assert.doesNotMatch(berry(c, '{c:red;x}<img>{/c}{titlebox:"><i>}{/titlebox}').html, /<img|<i>|red;x/);
});
test("operations have permission and storage keeps other keys", () => {
  for (const [, op] of files["main.js"].matchAll(/op: "([\w.]+)"|op\("([\w.]+)"/g)) if (op) assert.ok(config.permissions.includes(op), op);
  const r = run("theme", "theme", real, { ...JSON.parse(files["berrytree.json"]).theme, bg: "#000000" });
  assert.equal(r.op, "storage"); assert.equal(r.fields.other, 1); assert.equal(r.fields.berry.theme.bg, "#000000");
});
test("dashboard panels render, and the image loader only accepts embedded images", () => {
  for (const title of [...files["main.js"].matchAll(/^  \["([^"]+)"|, \["([^"]+)", "/gm)].map((m) => m[1] || m[2]))
    for (const data of [{}, { ...real, fields: [{ id: "q", name: "Likes" }] }]) assert.doesNotMatch(run("stub", "load", data, {}, { title }).updates[1].html, /undefined|NaN|\[object/, title);
  const add = (src) => run("stub", "addImage", real, { name: "x", src }, { title: "Image Library" });
  assert.equal(add("data:image/png;base64,YQ==").op, "storage");
  assert.ok(!add("https://example.org/a.png").op);
  assert.match(add("data:image/png;base64," + "A".repeat(33000)).updates[0].text, /space/);
});
test("renaming uses members.update and profile saves leave name out", () => {
  assert.equal(run("edit", "save", real, { id: "a", name: "Ash", only: "name" }).op, "members.update");
  assert.ok(!("name" in run("edit", "save", real, { id: "a", name: "Ash", role: "Host" }).fields));
});
test("Berry dashboard destinations and native settings controls", () => {
  const data = {...real,profiles:[{id:"a",name:"Ash",parentMemberId:"b"}],memberTemplate:[{role:"Gardener"}]};
  for (const title of ["Companion","User Report","Subsystems","Templates","Friends","Privacy Buckets","Import","Security"]) {
    const html = run("stub","load",data,{}, {title}).updates[1].html;
    assert.doesNotMatch(html,/isn’t built|undefined/);
    if (["Friends","Privacy Buckets","Import","Security"].includes(title)) assert.match(html,/data-native="settings"/);
  }
  assert.match(run("stub","load",data,{}, {title:"Templates"}).updates[1].html,/value="Gardener"/);
  assert.match(run("edit","load",data,{},{}).updates[1].html,/value="Gardener"/);
  assert.equal(run("stub","petName",real,{name:"Fern"}).fields.berry.companion.name,"Fern");
});

test("preview handles the host packet, scoped storage, media and profile edits", () => {
  const source = files["main.js"] + "\n" + readFileSync("private-preview/extension.js","utf8");
  const {handle,berry,context} = Function(source+"\nreturn {handle,berry,context}")();
  const data = {...real,assets:["moon"],profiles:[{id:"a",name:"Ash",avatarAsset:"profile:a:avatar"}],
    "storage.keys":{pins:["a"]},reminders:[]};
  const resources = {...files,"clip.ogg":"data:audio/ogg;base64,YQ=="};
  const call = (page,event,fields={},state={id:"a"}) => handle({page,event,fields,state,data,resources});
  assert.equal(call("edit","save",{id:"a",name:"River",role:"Host"}).op,"profiles.save");
  assert.match(call("member","load").updates[1].html,/src="profile:a:avatar"/);
  assert.deepEqual(call("member","pin",{id:"a"}).fields,{key:"pins",value:[]});
  assert.match(call("stub","load",{},{title:"Image Library"}).updates[1].html,/data-action="assets.pick"/);
  assert.equal(call("stub","schedule",{title:"Tea",when:""}).op,undefined);
  assert.equal(call("stub","schedule",{title:"Tea",when:new Date(Date.now()+60000).toISOString()}).op,"reminders.add");
  const c=context(data,resources);
  assert.match(berry(c,"{audio:clip.ogg}").html,/<audio controls/);
  assert.match(berry(c,"{drag:x:2|y:3}hi{/drag}").html,/data-movable="tag-/);
  assert.match(berry(c,"{countdown:2030-01-01}").html,/data-countdown=/);
});
test("large rosters keep member and folder pages inside the host response budget", () => {
  const members = Array.from({length:220},(_,i)=>({id:String(i),name:"Member "+i}));
  const data = {members,profiles:members.slice(0,50),folders:Array.from({length:12},(_,i)=>({id:"f"+i,name:"Folder "+i,memberIds:[]}))};
  for (const page of ["members","folders","stub"]) {
    const result = run(page,"load",data,{}, {title:"Subsystems",manageFolder:"f0"});
    assert.ok(JSON.stringify(result).length < 131072,page);
  }
  const next = run("members","memberPage",data,{offset:36});
  assert.match(next.updates[1].html,/Member 36</);
  assert.doesNotMatch(next.updates[1].html,/Member 0</);
});

test("copied template markup renders in full", () => {
  const c = context({}, files);
  const html = berry(c, "{collapse:FACTS}\n{a:center}__one__ and **two**{/a}\n***\n- **a:** b\n{progress:0|max:5|color:#hex|label:battery}\n{/collapse}").html;
  assert.match(html, /<summary>FACTS</); assert.match(html, /class="ul">one</); assert.match(html, /<hr>/); assert.match(html, /battery<.*0 \/ 5/);
  assert.doesNotMatch(html, /__|\*\*|#hex|<\/div><br>/);
  assert.match(berry(c, "[a](https://x.test/__b__*c*)").html, /value="https:\/\/x\.test\/__b__\*c\*"/);
  assert.match(berry(c, "{border:#FF0000}{bg-color:#00FF00}hi", true).box, /FF0000.*00FF00/);
  const showcase = berry(c, files["profile.txt"]).html;
  assert.doesNotMatch(showcase, /\{\/?[a-z-]+[:}]|undefined|NaN|class="stub"/);
});
