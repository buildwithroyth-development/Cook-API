import assert from "node:assert/strict";
import { test } from "node:test";
import { applyCoupon, packPrice, priceCart } from "../src/services/pricing.js";

const product = (over = {}) => ({
  id: "CWS-0001", name: "Idli Podi", visible: true,
  sizes: [{ w: "Standard pack", price: 100, mrp: 120, stock: 5 }, { w: "Family pack (2×)", price: 190, mrp: null, stock: 0 }],
  ...over,
});
const today = "2026-12-20";
const cart = (items, products = [product()], opts = {}) => priceCart(items, new Map(products.map((p) => [p.id, p])), { today, ...opts });

test("bills lines at the current price and adds delivery below the free limit", () => {
  const bill = cart([{ id: "CWS-0001", w: "Standard pack", q: 2 }]);
  assert.deepEqual(bill.lines[0], { pid: "CWS-0001", product: "Idli Podi", w: "Standard pack", name: "Idli Podi (Standard pack)", q: 2, price: 100 });
  assert.equal(bill.sub, 200);
  assert.equal(bill.ship, 50);
  assert.equal(bill.total, 250);
});

test("delivery is free from 499, express always costs extra", () => {
  const big = product({ sizes: [{ w: "Standard pack", price: 500, mrp: null, stock: 9 }] });
  assert.equal(cart([{ id: "CWS-0001", w: "Standard pack", q: 1 }], [big]).ship, 0);
  assert.equal(cart([{ id: "CWS-0001", w: "Standard pack", q: 1 }], [big], { express: true }).ship, 60);
});

test("refuses sold-out, too many, hidden and unknown items", () => {
  assert.throws(() => cart([{ id: "CWS-0001", w: "Family pack (2×)", q: 1 }]), /sold out/);
  assert.throws(() => cart([{ id: "CWS-0001", w: "Standard pack", q: 6 }]), /Only 5/);
  assert.throws(() => cart([{ id: "CWS-0001", w: "Standard pack", q: 1 }], [product({ visible: false })]), /no longer sold/);
  assert.throws(() => cart([{ id: "CWS-9999", w: "Standard pack", q: 1 }]), /no longer sold/);
  assert.throws(() => cart([{ id: "CWS-0001", w: "Huge pack", q: 1 }]), /no longer sold/);
});

test("an active offer lowers the price and shows the old price struck out", () => {
  const offer = { pct: 10, start: "2026-12-01", end: "2026-12-31" };
  assert.deepEqual(packPrice({ price: 100, mrp: 120 }, offer, today), { price: 90, mrp: 120 });
  assert.deepEqual(packPrice({ price: 100, mrp: null }, offer, today), { price: 90, mrp: 100 });
  assert.deepEqual(packPrice({ price: 100, mrp: 120 }, { ...offer, end: "2026-12-19" }, today), { price: 100, mrp: 120 });
  assert.deepEqual(packPrice({ price: 100, mrp: 90 }, null, today), { price: 100, mrp: null });
});

test("coupons: percent with a cap, flat, free delivery, minimum and first order", () => {
  const pct = { code: "WELCOME10", type: "percent", value: 10, min: 299, max: 150, active: true, firstOrderOnly: true };
  assert.equal(applyCoupon(pct, 400, { firstOrder: true }).disc, 40);
  assert.equal(applyCoupon(pct, 5000, { firstOrder: true }).disc, 150);
  assert.throws(() => applyCoupon(pct, 400, { firstOrder: false }), /first order/);
  assert.throws(() => applyCoupon(pct, 200, { firstOrder: true }), /Add ₹99 more/);
  assert.equal(applyCoupon({ code: "F", type: "flat", value: 50, min: 0, active: true }, 30, {}).disc, 30);
  assert.deepEqual(applyCoupon({ code: "S", type: "ship", value: 0, min: 0, active: true }, 100, {}), { disc: 0, freeShip: true });
  assert.throws(() => applyCoupon({ code: "OLD", active: false }, 999, {}), /Invalid or expired/);
});

test("free-delivery coupon removes the delivery charge", () => {
  const ship = { code: "FREESHIP", type: "ship", value: 0, min: 100, active: true };
  const bill = cart([{ id: "CWS-0001", w: "Standard pack", q: 2 }], undefined, { coupon: ship });
  assert.equal(bill.ship, 0);
  assert.equal(bill.total, 200);
  assert.equal(bill.coupon, "FREESHIP");
});

const mix = (id, price, over = {}) => product({ id, name: id, sizes: [{ w: "Standard pack", price, mrp: null, stock: 20 }, { w: "Family pack (2×)", price: price * 2, mrp: null, stock: 20 }], ...over });
const shelf = [mix("A", 100), mix("B", 150), mix("C", 200)];
const combo = (id, items, price, over = {}) => ({ id, name: `Combo ${id}`, items, price, active: true, ...over });
const line = (id, q = 1, w = "Standard pack") => ({ id, w, q });

test("a cart holding every combo product pays the combo price, once per complete set", () => {
  const combos = [combo("x", ["A", "B"], 200)];
  const one = cart([line("A"), line("B")], shelf, { combos });
  assert.deepEqual([one.sub, one.comboDisc, one.total], [250, 50, 250]); // 200 + 50 delivery
  assert.deepEqual(one.combos, [{ id: "x", name: "Combo x", q: 1, saving: 50 }]);
  const two = cart([line("A", 3), line("B", 2)], shelf, { combos });
  assert.deepEqual([two.sub, two.comboDisc, two.combos[0].q], [600, 100, 2]);
});

test("no combo saving for part of a combo, another pack size, a switched-off combo or a dearer one", () => {
  const combos = [combo("x", ["A", "B"], 200)];
  assert.equal(cart([line("A", 2)], shelf, { combos }).comboDisc, 0);
  assert.equal(cart([line("A"), line("B", 1, "Family pack (2×)")], shelf, { combos }).comboDisc, 0);
  assert.equal(cart([line("A"), line("B")], shelf, { combos: [combo("x", ["A", "B"], 200, { active: false })] }).comboDisc, 0);
  assert.equal(cart([line("A"), line("B")], shelf, { combos: [combo("x", ["A", "B"], 300)] }).comboDisc, 0);
});

test("a pack counts towards one combo only, biggest saving first", () => {
  const combos = [combo("small", ["A", "B"], 230), combo("big", ["B", "C"], 280)];
  const bill = cart([line("A"), line("B"), line("C")], shelf, { combos });
  assert.deepEqual(bill.combos.map((c) => c.id), ["big"]);
  assert.equal(bill.comboDisc, 70);
});

test("combo saving uses today's offer price, and coupons and free delivery count what is left", () => {
  const offered = [mix("A", 300, { offer: { pct: 10 } }), mix("B", 250)];
  const combos = [combo("x", ["A", "B"], 450)];
  const coupon = { code: "TEN", type: "percent", value: 10, min: 0, active: true };
  const bill = cart([line("A"), line("B")], offered, { combos, coupon });
  assert.deepEqual([bill.sub, bill.comboDisc, bill.disc, bill.ship, bill.total], [520, 70, 45, 50, 455]);
  assert.throws(() => cart([line("A"), line("B")], offered, { combos, coupon: { ...coupon, min: 500 } }), /Add ₹50 more/);
});
