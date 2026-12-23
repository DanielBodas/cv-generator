import {
  sections,
  item,
  version,
  empty,
  sample,
  current,
  mode,
  visible,
  migrate,
  validate,
} from "./model.js";
import "./style.css";
const $ = (q) => document.querySelector(q),
  esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const key = "cv-studio-demo-v1";
let w;
try {
  w = validate(JSON.parse(localStorage.getItem(key)));
} catch {
  w = sample();
}
let v = current(w),
  tab = "master",
  mobile = false,
  open = new Set(["experience"]),
  cloud = false,
  rev = null,
  auth = null,
  busy = false,
  pending = false,
  conflict = false,
  issue = "",
  timer;
const isDemo = () => !cloud && w.master.email === "alex@example.test";
const btn = (text, action, cls = "", attrs = "") =>
  `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${text}</button>`;
const opt = (x, label, selected) =>
  `<option value="${esc(x)}" ${x === selected ? "selected" : ""}>${esc(label)}</option>`;
function tell(msg) {
  let n = document.createElement("div");
  n.className = "toast";
  n.textContent = msg;
  document.querySelector(".toast")?.remove();
  document.body.append(n);
  setTimeout(() => n.remove(), 4500);
}
function status() {
  const el = $("#status");
  if (el)
    el.textContent = conflict
      ? "Conflicto"
      : issue ||
        (!cloud
          ? "Borrador local"
          : busy || pending
            ? "Guardando…"
            : "Guardado en la nube");
}
function save() {
  try {
    validate(w);
  } catch (e) {
    tell(e.message);
    return;
  }
  if (!cloud) {
    try {
      localStorage.setItem(key, JSON.stringify(w));
    } catch {
      issue = "No guardado";
      tell("Exporta una copia para conservar los cambios.");
    }
    status();
    return;
  }
  pending = true;
  status();
  clearTimeout(timer);
  timer = setTimeout(sync, 350);
}
async function sync() {
  if (!cloud || busy || !pending || conflict) return;
  busy = true;
  pending = false;
  status();
  const snapshot = structuredClone(w);
  try {
    const r = await fetch("/api/workspace", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revision: rev, workspace: snapshot }),
    });
    if (r.status === 409) {
      pending = true;
      conflict = true;
      render();
      tell(
        "Otra sesión guardó cambios. Exporta tu borrador antes de recargar.",
      );
      return;
    }
    if (!r.ok) throw Error();
    rev = (await r.json()).revision;
    issue = "";
  } catch {
    pending = true;
    issue = "Sin sincronizar";
    tell("No se pudo guardar en la nube. Puedes exportar una copia.");
  } finally {
    busy = false;
    status();
    if (pending && !issue && !conflict) sync();
  }
}
function change() {
  v = current(w);
  save();
  render();
}
const en = {
  experience: "Professional experience",
  highlights: "Selected achievements",
  initiatives: "Projects and initiatives",
  education: "Education",
  skills: "Skills",
  languages: "Languages",
  references: "Additional information",
};
function resume() {
  const m = w.master,
    summary = v.summaryOverride || m.summary;
  return `<header class="cv-head"><h1>${esc(m.name || "Tu nombre")}</h1><p>${esc(v.headline || m.headline)}</p><div class="contact">${[
    m.location,
    m.email,
    m.phone,
    m.linkedin,
  ]
    .filter(Boolean)
    .map((x) => `<span>${esc(x)}</span>`)
    .join(
      "",
    )}</div></header>${v.summary && summary ? `<section class="cv-sec"><h2>${v.language === "en" ? "Professional summary" : "Perfil profesional"}</h2><p>${esc(summary)}</p></section>` : ""}${v.order
    .map((sid) => {
      const s = sections.find((x) => x.id === sid),
        entries = visible(w, v, sid);
      return entries.length
        ? `<section class="cv-sec"><h2>${esc(v.language === "en" ? en[sid] : s.label)}</h2>${entries
            .map((e) => {
              const md = mode(v, e),
                text =
                  md === "full"
                    ? e.details
                    : md === "short"
                      ? e.short ||
                        e.details.split("\n").filter(Boolean)[0] ||
                        ""
                      : "",
                lines = text.split("\n").filter((x) => x.trim());
              return `<article class="cv-entry"><div class="entry-title"><strong>${esc(e.title || "Sin título")}${md === "line" && e.subtitle ? " · " + esc(e.subtitle) : ""}</strong>${e.date ? `<span>${esc(e.date)}</span>` : ""}</div>${md !== "line" && e.subtitle ? `<div class="sub">${esc(e.subtitle)}</div>` : ""}${lines.length > 1 ? `<ul>${lines.map((l) => `<li>${esc(l.replace(/^\s*[-•]\s*/, ""))}</li>`).join("")}</ul>` : text ? `<p>${esc(text)}</p>` : ""}${md === "full" && e.tags ? `<div class="tags">${esc(e.tags)}</div>` : ""}</article>`;
            })
            .join("")}</section>`
        : "";
    })
    .join("")}`;
}
function group(s, list, inner, num = list.length) {
  return `<button class="group" data-action="toggle" data-sid="${s.id}" aria-expanded="${open.has(s.id)}"><strong>${esc(s.label)}</strong><small>${num}</small><span>${open.has(s.id) ? "⌃" : "⌄"}</span></button>${open.has(s.id) ? `<div class="collapse">${inner}</div>` : ""}`;
}
function master() {
  const m = w.master;
  return `<div class="title"><div><h2>Tu trayectoria</h2><small>Un solo lugar para todo lo que has hecho.</small></div>${btn("Editar", "profile", "primary")}</div><div class="card soft"><div class="row"><strong class="grow">${esc(m.name || "Sin nombre")}</strong><span class="badge">CV maestro</span></div><div class="small">${esc(m.headline)}</div><p class="small">${esc(m.summary || "Añade un perfil profesional breve.")}</p></div><div class="title"><h2>Biblioteca</h2><span class="badge">${sections.reduce((n, s) => n + m.entries[s.id].length, 0)} elementos</span></div>${sections
    .map((s) => {
      const a = m.entries[s.id];
      return group(
        s,
        a,
        a
          .map(
            (e, i) =>
              `<div class="card"><div class="row"><div class="grow"><strong>${esc(e.title || "Sin título")}</strong><div class="small">${esc([e.subtitle, e.date].filter(Boolean).join(" · "))}</div></div>${btn("✎", "edit", "icon", `data-sid="${s.id}" data-id="${e.id}" aria-label="Editar ${esc(e.title)}"`)}</div>${e.short ? `<p class="small">Breve: ${esc(e.short)}</p>` : ""}<div class="row end">${btn("↑", "move-item", "icon quiet", `data-sid="${s.id}" data-id="${e.id}" data-dir="-1" ${i === 0 ? "disabled" : ""}`)}${btn("↓", "move-item", "icon quiet", `data-sid="${s.id}" data-id="${e.id}" data-dir="1" ${i === a.length - 1 ? "disabled" : ""}`)}</div></div>`,
          )
          .join("") + btn("+ Añadir", "add", "wide", `data-sid="${s.id}"`),
      );
    })
    .join("")}`;
}
function content() {
  const total = sections.reduce((n, s) => n + w.master.entries[s.id].length, 0),
    shown = sections.reduce((n, s) => n + visible(w, v, s.id).length, 0);
  return `<div class="title"><div><h2>Contenido del CV</h2><small>${esc(v.name)} · ${shown}/${total} elementos</small></div>${btn("⋯", "version-menu", "icon", 'aria-label="Opciones de versión"')}</div><div class="notice">Ocultar o resumir aquí no modifica tu trayectoria maestra.</div><div class="card"><div class="row"><strong class="grow">Titular y perfil</strong>${btn("Editar", "version-profile", "quiet")}</div><label class="row small"><input type="checkbox" data-change="summary" ${v.summary ? "checked" : ""}> Incluir perfil profesional</label></div>${v.order
    .map((sid, i) => {
      const s = sections.find((x) => x.id === sid),
        a = w.master.entries[sid];
      return group(
        s,
        a,
        `<div class="card"><div class="row end">${btn("↑", "move-section", "quiet icon", `data-sid="${sid}" data-dir="-1" ${i === 0 ? "disabled" : ""}`)}${btn("↓", "move-section", "quiet icon", `data-sid="${sid}" data-dir="1" ${i === v.order.length - 1 ? "disabled" : ""}`)}</div>${
          a
            .map(
              (e) =>
                `<div class="rule"><strong>${esc(e.title)}</strong><div class="seg">${[
                  ["full", "Completo"],
                  ["short", "Breve"],
                  ["line", "Una línea"],
                  ["hidden", "Oculto"],
                ]
                  .map(([x, label]) =>
                    btn(
                      label,
                      "rule",
                      mode(v, e) === x ? "active" : "",
                      `data-id="${e.id}" data-value="${x}" aria-pressed="${mode(v, e) === x}"`,
                    ),
                  )
                  .join(
                    "",
                  )}</div>${mode(v, e) === "short" && !e.short ? "<small>Se usa el primer párrafo hasta que edites una versión breve.</small>" : ""}</div>`,
            )
            .join("") || '<p class="small">Añade contenido en Trayectoria.</p>'
        }</div>`,
        `${visible(w, v, sid).length}/${a.length}`,
      );
    })
    .join("")}`;
}
function design() {
  return `<div class="title"><div><h2>Diseño</h2><small>El contenido permanece intacto.</small></div><span class="badge">A4</span></div><div class="templates">${[
    ["visual", "Visual"],
    ["executive", "Ejecutivo"],
    ["ats", "ATS"],
  ]
    .map(([x, l]) =>
      btn(
        `<span class="mini ${x}"><b></b><i></i><i></i><i></i></span>${l}`,
        "template",
        v.template === x ? "selected" : "",
        `data-value="${x}"`,
      ),
    )
    .join(
      "",
    )}</div><div class="card"><label>Densidad</label><div class="seg">${[
    ["compact", "Compacta"],
    ["normal", "Normal"],
    ["airy", "Aireada"],
  ]
    .map(([x, l]) =>
      btn(l, "density", v.density === x ? "active" : "", `data-value="${x}"`),
    )
    .join(
      "",
    )}</div><div class="grid2"><label>Color de acento<input type="color" data-change="accent" value="${v.accent}" ${v.template === "ats" ? "disabled" : ""}></label><label>Encabezados<select data-change="language">${opt("es", "Español", v.language)}${opt("en", "English", v.language)}</select></label></div><p class="small">Los encabezados cambian de idioma; el texto no se traduce.</p></div><div class="card soft"><strong>${v.template === "ats" ? "Lectura ATS" : "Presentación humana"}</strong><p class="small">${v.template === "ats" ? "Texto seleccionable, una columna y encabezados claros. No garantiza superar un filtro." : "Prioriza logros recientes y resume etapas anteriores sin eliminarlas."}</p></div><div class="card"><strong>Exportación PDF</strong><p class="small">Impresión A4 con varias páginas si hace falta. No se recorta contenido.</p>${btn("Exportar PDF", "print", "primary wide")}</div>`;
}
function render() {
  v = current(w);
  const scroll = $(".editor")?.scrollTop || 0;
  $("#app").innerHTML =
    `<div class="shell ${mobile ? "show-preview" : ""}"><header class="top"><div class="brand"><div class="mark">CV</div><div>CV Studio<small>Tu trayectoria, a tu manera</small></div></div><div class="row"><small id="status"></small>${btn("Archivo", "file", "quiet")}${btn("PDF", "print", "primary")}</div></header><nav class="toolbar"><div class="tabs">${[
      ["master", "Trayectoria"],
      ["content", "Contenido"],
      ["design", "Diseño"],
    ]
      .map(([x, l]) =>
        btn(l, "tab", tab === x ? "active" : "", `data-value="${x}"`),
      )
      .join(
        "",
      )}</div><select data-change="version" aria-label="Versión actual">${w.versions.map((a) => opt(a.id, a.name, v.id)).join("")}</select>${btn("+", "new-version", "add-version", 'aria-label="Nueva versión"')}${btn(mobile ? "Editar" : "Ver CV", "mobile", "mobile-btn")}<small class="hint">${cloud ? "Espacio privado" : isDemo() ? "Datos de demostración" : "Datos de este navegador"}</small></nav><main class="body"><aside class="editor">${conflict ? '<div class="notice warn">Otra sesión ha guardado cambios. Exporta tu borrador antes de recargar.</div>' : ""}${auth?.enabled && !cloud ? `<div class="notice row"><span class="grow">Accede a tu espacio privado y guarda en la nube.</span>${btn("Entrar", "login", "primary")}</div>` : ""}${isDemo() ? `<div class="notice row"><span class="grow">Estás viendo una trayectoria de ejemplo.</span>${btn("Empezar", "start", "quiet")}</div>` : ""}${tab === "master" ? master() : tab === "content" ? content() : design()}</aside><section class="preview"><div class="preview-head"><b>VISTA PREVIA · A4</b><span>${esc(v.name)} · ${esc(v.template.toUpperCase())}</span></div><article class="paper ${v.template} ${v.density}" style="--accent:${v.accent}">${resume()}</article></section></main></div><dialog></dialog>`;
  status();
  $(".editor").scrollTop = scroll;
}
const field = (k, l, value = "", area = false) =>
  `<label>${esc(l)}${area ? `<textarea name="${k}" rows="4">${esc(value)}</textarea>` : `<input name="${k}" value="${esc(value)}">`}</label>`;
function modal(title, body, saveFn, extra = "") {
  const d = $("dialog");
  if (d.open) d.close();
  d.innerHTML = `<h2>${esc(title)}</h2><form>${body}<div class="row end footer">${extra}${btn("Cancelar", "close")}${saveFn ? '<button class="primary" type="submit">Guardar</button>' : ""}</div></form>`;
  if (saveFn)
    d.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      try {
        saveFn(new FormData(e.target));
        d.close();
        change();
      } catch (e) {
        tell(e.message);
      }
    };
  d.showModal();
}
function profile() {
  const m = w.master;
  modal(
    "Perfil profesional",
    field("name", "Nombre", m.name) +
      field("headline", "Titular", m.headline) +
      `<div class="grid2">${field("location", "Ubicación", m.location)}${field("phone", "Teléfono", m.phone)}</div>` +
      field("email", "Correo", m.email) +
      field("linkedin", "LinkedIn o portfolio", m.linkedin) +
      field("summary", "Resumen profesional", m.summary, true),
    (f) => {
      for (const k of [
        "name",
        "headline",
        "location",
        "phone",
        "email",
        "linkedin",
        "summary",
      ])
        m[k] = String(f.get(k) || "");
    },
  );
}
function edit(sid, id) {
  const s = sections.find((x) => x.id === sid),
    a = w.master.entries[sid],
    e = a.find((x) => x.id === id),
    d = e ? { ...e } : item();
  modal(
    e ? "Editar elemento" : "Nuevo elemento",
    field("title", s.title, d.title) +
      (s.subtitle ? field("subtitle", s.subtitle, d.subtitle) : "") +
      (s.date ? field("date", s.date, d.date) : "") +
      field(
        "details",
        "Descripción completa (un logro por línea)",
        d.details,
        true,
      ) +
      field("short", "Versión breve (opcional)", d.short, true) +
      field("tags", "Competencias / palabras clave", d.tags),
    (f) => {
      for (const k of ["title", "subtitle", "date", "details", "short", "tags"])
        if (f.has(k)) d[k] = String(f.get(k));
      if (!d.title.trim()) throw Error("Añade un título.");
      if (e) Object.assign(e, d);
      else a.push(d);
    },
    e
      ? btn("Eliminar", "delete", "danger", `data-sid="${sid}" data-id="${id}"`)
      : "",
  );
}
function newVersion(copy = false) {
  modal(
    copy ? "Duplicar versión" : "Nueva versión",
    field("name", "Nombre", copy ? v.name + " · copia" : "") +
      `<label>Plantilla<select name="template">${opt("visual", "Visual", v.template)}${opt("executive", "Ejecutiva", v.template)}${opt("ats", "ATS", v.template)}</select></label>`,
    (f) => {
      const n = String(f.get("name")).trim();
      if (!n) throw Error("Escribe un nombre");
      const next = version(n, String(f.get("template")));
      if (copy)
        Object.assign(next, {
          ...structuredClone(v),
          id: next.id,
          name: n,
          template: String(f.get("template")),
        });
      w.versions.push(next);
      w.selected = next.id;
      tab = "content";
    },
  );
}
function confirmAction(title, text, fn) {
  modal(title, `<p>${esc(text)}</p>`, fn);
}
function reorder(a, i, dir) {
  const j = i + dir;
  if (i >= 0 && j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]];
}
function download() {
  const a = document.createElement("a"),
    u = URL.createObjectURL(
      new Blob([JSON.stringify(w, null, 2)], { type: "application/json" }),
    );
  a.href = u;
  a.download = "cv-studio-backup.json";
  a.click();
  URL.revokeObjectURL(u);
}
function importFile() {
  const i = document.createElement("input");
  i.type = "file";
  i.accept = ".json,application/json";
  i.onchange = async () => {
    try {
      if (!i.files[0]) return;
      if (i.files[0].size > 2e6) throw Error("Archivo demasiado grande");
      const obj = JSON.parse(await i.files[0].text()),
        next = obj.schema === 1 ? validate(obj) : migrate(obj);
      confirmAction(
        "Importar CV",
        "Sustituirá el borrador actual. Descarga una copia primero si quieres conservarlo.",
        () => {
          w = next;
          tab = "master";
        },
      );
    } catch (e) {
      tell(e.message);
    }
  };
  i.click();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-action]");
  if (!b || b.disabled) return;
  const { action, value, sid, id, dir } = b.dataset;
  switch (action) {
    case "tab":
      tab = value;
      mobile = false;
      render();
      break;
    case "mobile":
      mobile = !mobile;
      render();
      break;
    case "toggle":
      open.has(sid) ? open.delete(sid) : open.add(sid);
      render();
      break;
    case "profile":
      profile();
      break;
    case "edit":
      edit(sid, id);
      break;
    case "add":
      edit(sid);
      break;
    case "delete":
      confirmAction(
        "Eliminar del CV maestro",
        "Se quitará de todas las versiones. Para quitarlo solo de una versión, usa Oculto.",
        () => {
          w.master.entries[sid] = w.master.entries[sid].filter(
            (x) => x.id !== id,
          );
          w.versions.forEach((x) => delete x.rules[id]);
        },
      );
      break;
    case "move-item":
      reorder(
        w.master.entries[sid],
        w.master.entries[sid].findIndex((x) => x.id === id),
        Number(dir),
      );
      change();
      break;
    case "move-section":
      reorder(v.order, v.order.indexOf(sid), Number(dir));
      change();
      break;
    case "rule":
      v.rules[id] = value;
      change();
      break;
    case "template":
      v.template = value;
      change();
      break;
    case "density":
      v.density = value;
      change();
      break;
    case "version-profile":
      modal(
        "Titular y resumen de esta versión",
        field("headline", "Titular (vacío usa el maestro)", v.headline) +
          field(
            "summary",
            "Resumen (vacío usa el maestro)",
            v.summaryOverride,
            true,
          ),
        (f) => {
          v.headline = String(f.get("headline"));
          v.summaryOverride = String(f.get("summary"));
        },
      );
      break;
    case "new-version":
      newVersion();
      break;
    case "version-menu":
      modal(
        "Gestionar versión",
        `<div class="row">${btn("Renombrar", "rename")}${btn("Duplicar", "duplicate")}${w.versions.length > 1 ? btn("Eliminar", "delete-version", "danger") : ""}</div>`,
      );
      break;
    case "rename":
      modal("Renombrar versión", field("name", "Nombre", v.name), (f) => {
        const n = String(f.get("name")).trim();
        if (!n) throw Error("Escribe un nombre");
        v.name = n;
      });
      break;
    case "duplicate":
      newVersion(true);
      break;
    case "delete-version":
      confirmAction(
        "Eliminar versión",
        "Solo se eliminarán sus ajustes. Tu trayectoria se conserva.",
        () => {
          w.versions = w.versions.filter((x) => x.id !== v.id);
          w.selected = w.versions[0].id;
        },
      );
      break;
    case "close":
      $("dialog").close();
      break;
    case "print":
      window.print();
      break;
    case "file":
      modal(
        "Archivo",
        `<div class="card soft"><strong>${cloud ? "Datos en la nube" : "Datos locales"}</strong><p class="small">${cloud ? "Espacio privado de prueba, separado de producción." : "Se guardan solo en este navegador."}</p></div><div class="actions">${btn("Descargar copia JSON", "backup")}${btn("Importar CV anterior", "import")}${btn("Empezar vacío", "start")}${cloud ? btn("Cerrar sesión", "logout", "danger") : ""}${cloud && issue ? btn("Reintentar guardado", "retry") : ""}</div>`,
      );
      break;
    case "backup":
      download();
      break;
    case "import":
      $("dialog").close();
      importFile();
      break;
    case "start":
      confirmAction(
        "Empezar con tu CV",
        "Esto sustituye el borrador por un CV vacío. Puedes importar el anterior desde Archivo.",
        () => {
          w = empty();
          tab = "master";
        },
      );
      break;
    case "login":
      login();
      break;
    case "logout":
      logout();
      break;
    case "retry":
      issue = "";
      sync();
      break;
  }
});
document.addEventListener("change", (e) => {
  const k = e.target.dataset.change;
  if (!k) return;
  if (k === "version") w.selected = e.target.value;
  else if (k === "summary") v.summary = e.target.checked;
  else if (["accent", "language"].includes(k)) v[k] = e.target.value;
  change();
});
async function loadCloud() {
  const r = await fetch("/api/workspace", { cache: "no-store" });
  if (!r.ok) throw Error("No se pudo cargar el espacio privado");
  const d = await r.json();
  w = d.workspace ? validate(d.workspace) : empty();
  rev = d.revision;
  cloud = true;
  render();
}
async function initiateLogin(payload) {
  const r = await fetch("/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw Error("Acceso no autorizado");
  await loadCloud();
  tell("Espacio privado cargado");
}
function login() {
  if (auth.method === "code") {
    modal(
      "Acceso privado de prueba",
      '<p class="small">Introduce el código de acceso. Tu borrador local no se subirá automáticamente.</p><label>Código<input type="password" name="code" autocomplete="one-time-code" required></label>',
    );
    const f = $("dialog form");
    f.querySelector(".footer").insertAdjacentHTML(
      "beforeend",
      '<button class="primary" type="submit">Entrar</button>',
    );
    f.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await initiateLogin({ code: String(new FormData(f).get("code")) });
      } catch (e) {
        tell(e.message);
      }
    };
    return;
  }
  modal(
    "Acceso privado",
    '<p>Entra con tu cuenta de Google autorizada.</p><div id="google-login"></div>',
  );
  const setup = () => {
    google.accounts.id.initialize({
      client_id: auth.clientId,
      callback: async ({ credential }) => {
        try {
          await initiateLogin({ credential });
        } catch (e) {
          tell(e.message);
        }
      },
    });
    google.accounts.id.renderButton($("#google-login"), {
      theme: "outline",
      size: "large",
      locale: "es",
    });
  };
  if (window.google?.accounts?.id) setup();
  else {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.onload = setup;
    s.onerror = () => tell("No se pudo cargar Google");
    document.head.append(s);
  }
}
async function logout() {
  if (pending || busy) {
    tell("Espera al guardado o descarga una copia");
    return;
  }
  const r = await fetch("/api/session", { method: "DELETE" });
  if (r.ok) location.reload();
  else tell("No se pudo cerrar sesión");
}
async function session() {
  try {
    const r = await fetch("/api/session", { cache: "no-store" });
    if (!r.ok) return;
    auth = await r.json();
    if (auth.authenticated) await loadCloud();
    else render();
  } catch {}
}
render();
session();
