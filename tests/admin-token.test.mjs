// ადმინის ტოკენი ინახება localStorage-ში („დამიმახსოვრე") ან sessionStorage-ში (ჩვეულებრივი შესვლა).
// 2026-12-04: პრომოკოდების, შეკვეთების და ანალიტიკის გვერდები მხოლოდ localStorage-ს კითხულობდნენ →
// „დამიმახსოვრე"-ს გარეშე შესულ ადმინს უგზავნიდნენ "Bearer null"-ს და ბექი აბრუნებდა "unauthorized".
// წესი: ტოკენს storage-დან პირდაპირ კითხულობს მხოლოდ staffToken() (src/utils/adminToken.js) და სესიის მართვა (staffSession.js);
// დანარჩენი კოდი იყენებს staffToken()-ს ან authHeaders()-ს (src/admin/api.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const ALLOWED = new Set(["src/utils/adminToken.js", "src/utils/staffSession.js"]);
const DIRECT_READ = /(localStorage|sessionStorage)\s*\.\s*getItem\s*\(\s*["'`]ADMIN_TOKEN["'`]/;

async function* sourceFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(full);
    else if (/\.(jsx?|tsx?|mjs)$/.test(entry.name)) yield full;
  }
}

test("only adminToken.js / staffSession.js read ADMIN_TOKEN from storage directly", async () => {
  const offenders = [];
  for await (const file of sourceFiles(join(root, "src"))) {
    const rel = relative(root, file).split(sep).join("/");
    if (ALLOWED.has(rel)) continue;
    const lines = (await readFile(file, "utf8")).split("\n");
    lines.forEach((line, i) => { if (DIRECT_READ.test(line)) offenders.push(`${rel}:${i + 1}`); });
  }
  assert.deepEqual(offenders, [],
    "ADMIN_TOKEN-ს storage-დან პირდაპირ ნუ წაიკითხავ — გამოიყენე staffToken() ან authHeaders():\n" + offenders.join("\n"));
});

test("staffToken() finds the token in sessionStorage and in localStorage", async () => {
  const makeStorage = () => {
    const data = new Map();
    return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
  };
  globalThis.localStorage = makeStorage();
  globalThis.sessionStorage = makeStorage();
  try {
    const { staffToken } = await import("../src/utils/adminToken.js");
    assert.equal(staffToken(), "");
    sessionStorage.setItem("ADMIN_TOKEN", "session-token");   // „დამიმახსოვრე"-ს გარეშე
    assert.equal(staffToken(), "session-token");
    sessionStorage.removeItem("ADMIN_TOKEN");
    localStorage.setItem("ADMIN_TOKEN", "local-token");       // „დამიმახსოვრე"-თი
    assert.equal(staffToken(), "local-token");
  } finally {
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
  }
});

test("admin api.js and staffSession.js use the shared staffToken()", async () => {
  const api = await readFile(join(root, "src/admin/api.js"), "utf8");
  assert.match(api, /import \{ staffToken \} from "\.\.\/utils\/adminToken\.js"/);
  assert.match(api, /const getAdminToken = \(\) => \(typeof window !== "undefined" \? staffToken\(\) : ""\)/);
  const session = await readFile(join(root, "src/utils/staffSession.js"), "utf8");
  assert.match(session, /import \{ staffToken \} from "\.\/adminToken\.js"/);
});
