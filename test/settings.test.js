// Website content and Settings checks.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

process.env.FIREBASE_PROJECT_ID ||= "demo-cook";
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;
delete process.env.AUTH_DISABLED;
delete process.env.RAZORPAY_KEY_ID;

const { parseContent, parseSettings } = await import("../src/validators/settings.js");
const { DEFAULT_CONTENT } = await import("../src/config/content.js");
const settings = { storeName: "Cook with Sangeetha Masala", gstin: "29BQRPS5424E1ZC", fssai: "11226333000163", alertEmail: "Shop@Example.com", cod: true };
const copy = () => structuredClone(DEFAULT_CONTENT);

describe("content and settings checks", () => {
  test("the published text passes as it is", () => assert.deepEqual(parseContent(copy()), DEFAULT_CONTENT));

  test("unsafe or incomplete content is refused", () => {
    const bad = [
      (c) => (c.slides[0].link = "javascript:alert(1)"),
      (c) => (c.slides[0].link = "https://elsewhere.example"),
      (c) => c.slides.forEach((s) => (s.on = false)),
      (c) => (c.slides = []),
      (c) => (c.faq[0].a = " "),
      (c) => (c.pages.terms = ""),
      (c) => (c.contact.email = "nope"),
      (c) => (c.contact.whatsapp = "12ab"),
      (c) => delete c.about,
    ];
    for (const change of bad) {
      const content = copy();
      change(content);
      assert.throws(() => parseContent(content), undefined, change.toString());
    }
  });

  test("settings are checked and cleaned", () => {
    assert.equal(parseSettings(settings).alertEmail, "shop@example.com");
    for (const change of [{ storeName: "" }, { gstin: "123" }, { fssai: "1" }, { alertEmail: "x" }, { cod: "On" }]) {
      assert.throws(() => parseSettings({ ...settings, ...change }), undefined, JSON.stringify(change));
    }
  });
});
