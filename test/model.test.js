import { test } from "node:test";
import assert from "node:assert/strict";
import { sample, empty, visible, migrate, validate } from "../studio/model.js";
import {
  config,
  token,
  signedIn,
  hash,
  previewCode,
  originOK,
} from "../server/auth.js";
test("master and versions independent", () => {
  const w = sample(),
    e = w.master.entries.experience[0];
  w.versions[0].rules[e.id] = "hidden";
  assert.equal(visible(w, w.versions[0], "experience").length, 2);
  assert.equal(visible(w, w.versions[1], "experience").length, 3);
  assert.ok(validate(w));
});
test("legacy import retains content categories", () => {
  const w = migrate({
    sectionsData: {
      profile: { name: "Example", roles: ["Lead"] },
      experience: {
        experience: [
          {
            role: "Lead",
            company: "Example Co",
            dates: "2020",
            description: "Original text",
            tags: "AI",
          },
        ],
      },
      education: {
        education: [
          { degree: "Degree", school: "Example University", year: "2015" },
        ],
      },
      iniciatives: {
        initiatives: [
          { role: "Project", organization: "Example", description: "Details" },
        ],
      },
      "methods-tools": {
        skills: [{ category: "Digital", items: ["AI", "Data"] }],
      },
      "executive-highlights": {
        highlights: [{ label: "Impact", text: "Value" }],
      },
      languages: { languages: [{ name: "English", level: "C1" }] },
      references: { text: "Available" },
    },
  });
  assert.equal(w.master.entries.experience[0].details, "Original text");
  assert.equal(w.master.entries.skills[0].details, "AI, Data");
  assert.equal(w.master.entries.references[0].details, "Available");
});
test("invalid design rejected", () => {
  const w = empty();
  w.versions[0].accent = "red; background:url(...)";
  assert.throws(() => validate(w));
  assert.throws(() => migrate({}));
});
test("code auth only for exact preview branch/db, session signed", () => {
  const e = {
    CV_ALLOWED_EMAIL: "owner@example.test",
    CV_ORIGIN: "https://preview.example.test",
    CV_AUTH_SECRET: "x".repeat(48),
    CV_MONGODB_URI: "mongodb://invalid",
    CV_DB_NAME: "cvstudio_preview",
    CV_PREVIEW_KEY_HASH: hash("example"),
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "feature/cv-studio",
  };
  const c = config(e);
  assert.ok(c);
  assert.equal(config({ ...e, CV_DB_NAME: "toolhub_production" }), null);
  assert.equal(config({ ...e, VERCEL_ENV: "production" }), null);
  assert.equal(config({ ...e, VERCEL_GIT_COMMIT_REF: "other" }), null);
  assert.equal(previewCode(c, "example"), true);
  assert.equal(previewCode(c, "wrong"), false);
  const t = token(c, 1000);
  assert.ok(signedIn(c, { headers: { cookie: `__Host-cvstudio=${t}` } }, 2000));
  assert.equal(
    signedIn(c, { headers: { cookie: `__Host-cvstudio=${t}x` } }, 2000),
    false,
  );
  assert.equal(
    signedIn(
      c,
      { headers: { cookie: `__Host-cvstudio=${t}` } },
      1000 + 9 * 3600000,
    ),
    false,
  );
  assert.equal(
    originOK(c, { headers: { origin: "https://evil.example.test" } }),
    false,
  );
});
test("APIs fail closed without credentials", async () => {
  const { default: s } = await import("../api/session.js");
  const { default: w } = await import("../api/workspace.js");
  const res = () => ({
    code: null,
    data: null,
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
      return this;
    },
  });
  const a = res();
  await s({ method: "GET", headers: {} }, a);
  assert.equal(a.data.enabled, false);
  const b = res();
  await w({ method: "GET", headers: {} }, b);
  assert.equal(b.code, 503);
});
