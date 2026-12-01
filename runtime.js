"use strict";
const host = document.querySelector("main");
const sheet = document.createElement("style");
document.head.append(sheet);
let packet, page, worker, timer, state, tab;
function send(op, fields = {}) {
  if (!packet.permissions.includes(op) && op !== "native")
    return statusText("Permission needed");
  PluralLog.postMessage(packet.revision + ":" + JSON.stringify({ op, fields }));
}
function statusText(value) {
  document.querySelector("output").textContent = value;
}
function clean(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const allowed =
    "main nav section div span header footer article aside h1 h2 h3 h4 h5 h6 p a b strong small i em ul ol li br hr img form label input textarea select option button fieldset legend details summary table tbody thead tr td th pre code progress canvas figure figcaption time".split(
      " ",
    );
  for (const n of template.content.querySelectorAll("*")) {
    if (
      !allowed.includes(n.localName) ||
      n.namespaceURI !== "http://www.w3.org/1999/xhtml"
    ) {
      n.remove();
      continue;
    }
    if (n.localName === "img") {
      const name = n.getAttribute("src");
      if (name && Object.hasOwn(packet.resources || {}, name))
        n.setAttribute("src", packet.resources[name]);
    }
    for (const a of [...n.attributes]) {
      if (
        !/^(id|class|style|type|name|value|placeholder|for|title|role|alt|required|disabled|checked|selected|multiple|min|max|step|rows|cols|width|height|aria-[\w-]+|data-[\w-]+)$/.test(
          a.name,
        ) &&
        !(
          a.name === "src" &&
          n.localName === "img" &&
          /^data:image\/(png|jpeg|webp|gif);base64,/i.test(a.value)
        )
      )
        n.removeAttribute(a.name);
    }
    if (
      n.localName === "input" &&
      ["file", "image", "password"].includes(n.type)
    )
      n.remove();
  }
  return template.content;
}
function stop() {
  clearTimeout(timer);
  worker?.terminate();
  worker = null;
}
function render(update) {
  const node = update.target
    ? host.querySelector("#" + CSS.escape(update.target))
    : host;
  if (!node) return;
  if (typeof update.html === "string") node.replaceChildren(clean(update.html));
  if (typeof update.text === "string") node.textContent = update.text;
  if (typeof update.value === "string" && node.matches("input,textarea,select"))
    node.value = update.value;
}
function run(event, fields = {}, interactive = false) {
  if (!packet.code) return;
  stop();
  const url = URL.createObjectURL(
    new Blob(
      [
        "\"use strict\";\n// Remove ambient APIs as well as enforcing the inherited document CSP.\nfor(const key of ['fetch','XMLHttpRequest','WebSocket','WebTransport','EventSource','Worker','SharedWorker','importScripts','BroadcastChannel','indexedDB','caches','RTCPeerConnection','WebAssembly','navigator','OffscreenCanvas']){\n  for(let p=self;p;p=Object.getPrototypeOf(p)){\n    if(Object.hasOwn(p,key))try{Object.defineProperty(p,key,{value:undefined,configurable:false})}catch(_){}\n  }\n}\nself.onmessage=async e=>self.postMessage(JSON.stringify(await handle(e.data)??null));",
        packet.code,
      ],
      { type: "text/javascript" },
    ),
  );
  const w = (worker = new Worker(url));
  URL.revokeObjectURL(url);
  const fail = () => {
    if (worker === w) {
      stop();
      statusText("Script stopped");
    }
  };
  timer = setTimeout(fail, 1500);
  w.onerror = fail;
  w.onmessage = (e) => {
    if (worker !== w) return;
    try {
      if (typeof e.data !== "string" || e.data.length > 131072) throw Error();
      const r = JSON.parse(e.data);
      stop();
      if (!r) return;
      state = r.state ?? state;
      render(r);
      if (Array.isArray(r.updates))
        for (const update of r.updates) render(update);
      if (interactive && r.refresh === true && !r.page && !r.op) run("refresh");
      if (interactive && r.page) openPage(r.page);
      if (interactive && r.op) send(r.op, r.fields);
    } catch {
      fail();
    }
  };
  w.postMessage({
    page,
    event,
    fields,
    state,
    data: packet.data,
    resources: packet.resources,
  });
}
function openPage(key) {
  if (!Object.hasOwn(packet.pages, key)) return;
  page = key;
  host.replaceChildren(clean(packet.pages[key]));
  statusText("");
  run("load");
}
host.addEventListener("click", (e) => {
  if (!e.isTrusted) return;
  const b = e.target.closest("[data-page],[data-event],[data-native]");
  if (!b || b.localName === "form") return;
  e.preventDefault();
  if (b.dataset.page) openPage(b.dataset.page);
  else if (b.dataset.native) send("native", { tab: b.dataset.native });
  else run(b.dataset.event, {}, true);
});
host.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!e.isTrusted) return;
  const fields = Object.fromEntries(new FormData(e.target));
  if (e.target.dataset.event) run(e.target.dataset.event, fields, true);
  else send(e.target.dataset.action, fields);
});
window.updateShell = (p) => {
  packet = p;
  stop();
  sheet.textContent =
    ":root{--accent:" +
    p.palette.accent +
    ";--ink:" +
    p.palette.ink +
    ";--background:" +
    p.palette.background +
    "}body{background:var(--background);color:var(--ink);font:16px system-ui;margin:0}*{box-sizing:border-box}" +
    p.css;
  if (tab !== p.tab) {
    tab = p.tab;
    openPage(tab);
  } else run("refresh");
  statusText(p.data.result || "");
};
