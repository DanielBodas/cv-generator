export const sections = [
  ["experience", "Experiencia profesional", "Puesto", "Empresa", "Periodo"],
  ["highlights", "Logros destacados", "Logro", "Contexto", "Fecha"],
  [
    "initiatives",
    "Proyectos e iniciativas",
    "Proyecto",
    "Organización",
    "Periodo",
  ],
  ["education", "Formación", "Titulación", "Centro", "Año"],
  ["skills", "Competencias", "Área", "", ""],
  ["languages", "Idiomas", "Idioma", "Nivel", ""],
  ["references", "Información adicional", "Concepto", "", ""],
].map(([id, label, title, subtitle, date]) => ({
  id,
  label,
  title,
  subtitle,
  date,
}));
const str = (x) => (typeof x === "string" ? x : "");
const arr = (x) => (Array.isArray(x) ? x : []);
export const uid = () => crypto.randomUUID();
export const item = (
  title = "",
  subtitle = "",
  date = "",
  details = "",
  tags = "",
  short = "",
) => ({
  id: uid(),
  title: str(title),
  subtitle: str(subtitle),
  date: str(date),
  details: str(details),
  tags: str(tags),
  short: str(short),
});
export const version = (name = "CV visual", template = "visual") => ({
  id: uid(),
  name,
  template,
  accent: "#244b70",
  density: "normal",
  language: "es",
  summary: true,
  order: sections.map((s) => s.id),
  rules: {},
  headline: "",
  summaryOverride: "",
});
export function empty() {
  const versions = [version(), version("CV ATS", "ats")];
  return {
    schema: 1,
    master: {
      name: "",
      headline: "",
      location: "",
      email: "",
      phone: "",
      linkedin: "",
      summary: "",
      entries: Object.fromEntries(sections.map((s) => [s.id, []])),
    },
    versions,
    selected: versions[0].id,
  };
}
export function sample() {
  const w = empty();
  Object.assign(w.master, {
    name: "Alex Martín",
    headline: "Product Manager · Digital Transformation",
    email: "alex@example.test",
    location: "Madrid, España",
    summary:
      "Profesional de producto con experiencia en transformación digital, coordinación de equipos y entrega de soluciones basadas en datos.",
  });
  w.master.entries.experience = [
    item(
      "Senior Product Manager",
      "Empresa de ejemplo",
      "2022 – Actualidad",
      "Liderazgo de la estrategia de producto y priorización de una hoja de ruta transversal.\nCoordinación de equipos técnicos y de negocio para entregar soluciones de valor.",
      "Producto, estrategia, datos",
      "Liderazgo de producto y coordinación de equipos multidisciplinares.",
    ),
    item(
      "Project Lead",
      "Empresa de ejemplo",
      "2018 – 2022",
      "Gestión de proyectos de digitalización, seguimiento de indicadores y mejora de procesos.",
      "Gestión de proyectos, innovación",
      "Gestión de proyectos de digitalización y mejora continua.",
    ),
    item(
      "Business Analyst",
      "Empresa de ejemplo",
      "2015 – 2018",
      "Análisis de necesidades y definición de requisitos.",
      "",
      "Análisis de procesos y requisitos.",
    ),
  ];
  w.master.entries.highlights = [
    item(
      "Transformación de procesos",
      "Proyecto transversal",
      "",
      "Implantación de nuevos procesos y métricas de seguimiento.",
    ),
  ];
  w.master.entries.education = [
    item("Grado en Ingeniería", "Universidad de ejemplo", "2015"),
  ];
  w.master.entries.skills = [
    item(
      "Liderazgo y producto",
      "",
      "",
      "Product ownership, estrategia, roadmap, gestión transversal",
    ),
    item(
      "Digital y datos",
      "",
      "",
      "Analítica, automatización, visualización de datos",
    ),
  ];
  w.master.entries.languages = [
    item("Español", "Nativo"),
    item("Inglés", "Profesional"),
  ];
  return w;
}
export const current = (w) =>
  w.versions.find((v) => v.id === w.selected) || w.versions[0];
export const mode = (v, e) =>
  Object.hasOwn(v.rules, e.id) ? v.rules[e.id] : "full";
export const visible = (w, v, s) =>
  w.master.entries[s].filter((e) => mode(v, e) !== "hidden");
export function migrate(b) {
  if (!b?.sectionsData)
    throw Error("Selecciona el JSON de copia del editor anterior.");
  const d = b.sectionsData,
    p = d.profile || {},
    w = empty();
  Object.assign(w.master, {
    name: str(p.name),
    headline: arr(p.roles)
      .filter((x) => typeof x === "string")
      .join(" · "),
    email: str(p.email),
    phone: str(p.phone),
    location: str(p.location),
    linkedin: str(p.linkedin),
    summary: str(d.about?.description),
  });
  w.master.entries.experience = arr(d.experience?.experience).map((x) =>
    item(x.role, x.company, x.dates, x.description, x.tags),
  );
  w.master.entries.education = arr(d.education?.education).map((x) =>
    item(x.degree, x.school, x.year, "", x.tags),
  );
  w.master.entries.highlights = arr(d["executive-highlights"]?.highlights).map(
    (x) => item(x.label, "", "", x.text),
  );
  w.master.entries.initiatives = arr(d.iniciatives?.initiatives).map((x) =>
    item(x.role, x.organization, "", x.description),
  );
  w.master.entries.skills = arr(d["methods-tools"]?.skills).map((x) =>
    item(x.category, "", "", arr(x.items).join(", ")),
  );
  w.master.entries.languages = arr(d.languages?.languages).map((x) =>
    item(x.name, x.level),
  );
  if (d.references?.text)
    w.master.entries.references = [
      item("Referencias", "", "", d.references.text),
    ];
  return validate(w);
}
export function validate(w) {
  const bad = () => {
    throw Error("Formato de CV no válido.");
  };
  const text = (x) => {
    if (typeof x !== "string" || x.length > 15000) bad();
  };
  const keys = [
    "name",
    "headline",
    "email",
    "phone",
    "location",
    "linkedin",
    "summary",
  ];
  if (
    !w ||
    w.schema !== 1 ||
    !w.master ||
    !w.master.entries ||
    !Array.isArray(w.versions) ||
    !w.versions.length ||
    w.versions.length > 50
  )
    bad();
  keys.forEach((k) => text(w.master[k]));
  const ids = new Set();
  for (const s of sections) {
    const a = w.master.entries[s.id];
    if (!Array.isArray(a) || a.length > 200) bad();
    for (const e of a) {
      for (const k of [
        "id",
        "title",
        "subtitle",
        "date",
        "details",
        "tags",
        "short",
      ])
        text(e[k]);
      if (!/^[a-zA-Z0-9-]{1,100}$/.test(e.id) || ids.has(e.id)) bad();
      ids.add(e.id);
    }
  }
  const vs = new Set();
  for (const v of w.versions) {
    for (const k of ["id", "name", "headline", "summaryOverride"]) text(v[k]);
    if (vs.has(v.id) || !v.id) bad();
    vs.add(v.id);
    if (
      !["visual", "ats", "executive"].includes(v.template) ||
      !["compact", "normal", "airy"].includes(v.density) ||
      !["es", "en"].includes(v.language) ||
      !/^#[0-9a-f]{6}$/i.test(v.accent) ||
      typeof v.summary !== "boolean" ||
      !Array.isArray(v.order) ||
      v.order.length !== sections.length ||
      new Set(v.order).size !== sections.length ||
      v.order.some((x) => !sections.some((s) => s.id === x)) ||
      !v.rules ||
      typeof v.rules !== "object" ||
      Array.isArray(v.rules) ||
      Object.keys(v.rules).some((x) => !ids.has(x)) ||
      Object.values(v.rules).some(
        (x) => !["full", "short", "line", "hidden"].includes(x),
      )
    )
      bad();
  }
  if (!vs.has(w.selected)) bad();
  return w;
}
