import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const server = await createServer({ configFile: false, root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "silent" });
const { courierDeliveryInfo } = await server.ssrLoadModule("/src/utils/pricing.js");
const districts = await server.ssrLoadModule("/src/utils/tbilisiDistricts.js");
test.after(() => server.close());

const price = (...args) => { const i = courierDeliveryInfo(...args); return [i.fee, i.freeThreshold]; };

test("courier tariffs: district, suburb, town and village", () => {
  assert.deepEqual(price("თბილისი", 10, false, false, "ვაკე"), [6, 50]);
  assert.deepEqual(price("თბილისი", 10, false, false, "კოჯორი"), [8, 70]);
  assert.deepEqual(price("ბათუმი", 10, false, false, ""), [8, 70]);
  assert.deepEqual(price("ბათუმი", 10, false, true, ""), [13, 70]);
  assert.deepEqual(price("თბილისი", 50, false, false, "ვაკე"), [0, 50]);
  assert.deepEqual(price("თბილისი", 69.99, false, false, "კოჯორი"), [8, 70]);
  assert.deepEqual(price("თბილისი", 70, false, false, "კოჯორი"), [0, 70]);
  // a district left over from Tbilisi never changes another city
  assert.deepEqual(price("ქუთაისი", 10, false, false, "კოჯორი"), [8, 70]);
});

test("Tbilisi has ten districts and no suburb hides inside a district", () => {
  const { TBILISI_DISTRICTS, TBILISI_SUBURBS, isTbilisiDistrict } = districts;
  assert.equal(TBILISI_DISTRICTS.length, 10);
  const places = TBILISI_DISTRICTS.flatMap((d) => [d.name, ...d.places]);
  for (const suburb of TBILISI_SUBURBS) {
    assert.ok(!places.includes(suburb), suburb);
    assert.ok(isTbilisiDistrict(suburb), suburb);
  }
  assert.equal(new Set(TBILISI_SUBURBS).size, TBILISI_SUBURBS.length);
  assert.equal(isTbilisiDistrict(""), false);
  assert.equal(isTbilisiDistrict("ბათუმი"), false);
});

test("district search finds districts by neighbourhood, suburbs by name, in either alphabet", () => {
  const names = (q) => { const f = districts.searchTbilisi(q); return [...f.districts.map((d) => d.name), ...f.suburbs]; };
  assert.equal(names("").length, 10 + districts.TBILISI_SUBURBS.length);
  assert.deepEqual(names("ვარკეთ"), ["სამგორი"]);
  assert.deepEqual(names("  წყნ "), ["წყნეთი"]);
  assert.deepEqual(names("vake"), ["ვაკე"]);
  assert.deepEqual(names("Kojori"), ["კოჯორი"]);
  assert.deepEqual(names("saburtalo"), ["საბურთალო"]);
  assert.ok(names("lilo").includes("დიდი ლილო"));
  assert.deepEqual(names("zzz"), []);
});
