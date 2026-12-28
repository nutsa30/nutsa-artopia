import test, { after } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { canonicalHtml } from "../src/utils/canonical.js";

const virtualConsole = new VirtualConsole();
virtualConsole.on("jsdomError", error => { if (!error.message.includes("navigation")) throw error; });
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { url: "https://artopia.ge/contacts", pretendToBeVisual: true, virtualConsole });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.localStorage = dom.window.localStorage;
globalThis.sessionStorage = dom.window.sessionStorage;
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
for (const name of ['Node','Element','HTMLElement','Text','MutationObserver','DOMParser']) globalThis[name]=dom.window[name];
globalThis.getComputedStyle=dom.window.getComputedStyle.bind(dom.window);
dom.window.Range.prototype.getBoundingClientRect=()=>({left:0,top:0,right:0,bottom:0,width:0,height:0});
dom.window.Range.prototype.getClientRects=()=>[];
window.scrollTo = () => {};
dom.window.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve() });
dom.window.HTMLElement.prototype.scrollTo = () => {};
globalThis.Audio = class { play() { return Promise.resolve(); } };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.fetch = async () => { throw Error("Unmocked network is forbidden"); };
const React = await import("react");
const { createRoot } = await import("react-dom/client");
const { Simulate } = await import("react-dom/test-utils");
const routerAlias = [
  { find: /^react-router-dom$/, replacement: fileURLToPath(new URL("../node_modules/react-router-dom/dist/index.mjs", import.meta.url)) },
  { find: /^react-router$/, replacement: fileURLToPath(new URL("../node_modules/react-router/dist/development/index.mjs", import.meta.url)) },
  { find: /^react-router\/dom$/, replacement: fileURLToPath(new URL("../node_modules/react-router/dist/development/dom-export.mjs", import.meta.url)) },
];
const server = await createServer({ configFile: false, plugins: [react()], resolve: { alias: routerAlias }, ssr: { noExternal: ["react-helmet-async", "react-router", "react-router-dom"] }, server: { middlewareMode: true, hmr: false }, appType: "custom" });
const { MemoryRouter, Routes, Route, useLocation, useNavigate } = await server.ssrLoadModule("react-router-dom");
const { HelmetProvider } = await server.ssrLoadModule("react-helmet-async");
const { default: SEO } = await server.ssrLoadModule("/src/components/SEO.jsx");
const { default: PaymentResult } = await server.ssrLoadModule("/src/components/Checkout/PaymentResult.jsx");
const { CartProvider } = await server.ssrLoadModule("/src/components/CartContext/CartContext.jsx");
const analytics = await server.ssrLoadModule("/src/utils/analytics.js");
const { default: ChatWidget } = await server.ssrLoadModule("/src/components/ChatWidget.jsx");
const { default: ContactsPage } = await server.ssrLoadModule("/src/pages/ContactsPage.jsx");
const { default: BlogPage } = await server.ssrLoadModule("/src/pages/BlogsDetailPage.jsx");
const { default: Checkout } = await server.ssrLoadModule("/src/components/Checkout/Checkout.jsx");
const { default: ProductsPage } = await server.ssrLoadModule("/src/pages/ProductsPage.jsx");
const { default: HomePage } = await server.ssrLoadModule("/src/pages/HomePage.jsx");
const { StorefrontDataProvider } = await server.ssrLoadModule("/src/context/StorefrontDataContext.jsx");
const { default: Navbar, CartUiProvider } = await server.ssrLoadModule("/src/components/Navbar/Navbar.jsx");
const { default: RouteMetadata } = await server.ssrLoadModule("/src/components/RouteMetadata.jsx");
let navigateFixture;
function NavigationProbe() { navigateFixture = useNavigate(); return null; }
after(async () => { await server.close(); dom.window.close(); });

async function render(component) {
  const root = createRoot(document.getElementById("root"));
  await React.act(async () => { root.render(component); await new Promise(resolve => setTimeout(resolve, 15)); });
  await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
  return async () => { await React.act(async () => root.unmount()); };
}

test("chat keeps the original FAQ when the assistant is disabled", async () => {
  globalThis.fetch = async () => Response.json({ enabled: false });
  const cleanup = await render(React.createElement(ChatWidget));
  try {
    await React.act(async () => Simulate.click(document.querySelector(".chat-button")));
    assert.equal(document.querySelector(".chat-box form"), null);
    assert.ok(document.querySelector(".chat-box summary"));
    assert.match(document.body.textContent, /593 20 40 98/);
    assert.match(document.body.textContent, /თბილისში კურიერული მიწოდება/);
  } finally { await cleanup(); }
});

test("chat uses store cards, short history, FAQ and recoverable error states", async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    if (url.endsWith("/chat/status")) return Response.json({ enabled: true });
    assert.ok(url.endsWith("/chat/message"));
    calls.push(JSON.parse(init.body));
    if (calls.length === 1) return Response.json({ reply: "<script>test</script>", total: 9.5, products: [
      { id: 7, name: "ფუნჯი", price: 9.5, quantity: 2, slug: "brush-7" },
    ] });
    if (calls.length === 2) return Response.json({ topic: "hours", products: [] });
    return Response.json({}, { status: 429 });
  };
  const cleanup = await render(React.createElement(ChatWidget));
  try {
    await React.act(async () => Simulate.click(document.querySelector(".chat-button")));
    assert.ok(document.querySelector(".chat-box input:not([type=file])"));
    assert.equal(calls.length, 0);
    assert.doesNotMatch(document.body.textContent, /აირჩიე ენა/);
    assert.doesNotMatch(document.body.textContent, /OpenAI/);
    const submit = async (value) => {
      await React.act(async () => Simulate.change(document.querySelector(".chat-box input:not([type=file])"), { target: { value } }));
      await React.act(async () => Simulate.submit(document.querySelector(".chat-box form")));
    };
    await submit("ფუნჯები");
    assert.deepEqual(calls[0], { message: "ფუნჯები", lang: "ka", history: [] });
    assert.equal(document.querySelector(".chat-box a").getAttribute("href"), "/products/brush-7");
    assert.match(document.body.textContent, /9.50 ₾/);
    assert.match(document.body.textContent, /ნაკრების ჯამი მიტანის გარეშე · 9.50 ₾/);
    assert.equal(document.querySelector(".chat-box script"), null);
    await submit("რომელ საათამდე?");
    assert.match(calls[1].history[0].reply, /ფუნჯი/);
    assert.match(document.body.textContent, /11:30/);
    await submit("ტილო");
    assert.match(document.querySelector('[role="alert"]').textContent, /ლიმიტი/);
    assert.equal(document.querySelector(".chat-box input:not([type=file])").value, "ტილო");
    await React.act(async () => Simulate.click(document.querySelector(".chat-box .close-btn")));
    assert.equal(document.querySelector(".chat-box").hidden, true);
    await React.act(async () => Simulate.click(document.querySelector(".chat-button")));
    assert.equal(document.querySelector(".chat-box input:not([type=file])").value, "ტილო");
    const menu = () => document.querySelector(".chat-box button:not(.chat-lang):not(.close-btn)");
    await React.act(async () => Simulate.click(menu()));
    assert.ok(document.querySelector(".chat-box summary"));
    await React.act(async () => Simulate.click(menu()));
    assert.equal(document.querySelector(".chat-box a").getAttribute("href"), "/products/brush-7");
    await React.act(async () => Simulate.click(document.querySelector(".chat-lang")));
    assert.match(document.querySelector(".chat-box input:not([type=file])").placeholder, /Ask/);
  } finally { await cleanup(); }
});

test("chat attaches a photo only once, displays the catalog image and separates the callback", async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    if (url.endsWith("/chat/status")) return Response.json({ enabled: true });
    calls.push([url, init.body]);
    if (url.endsWith("/chat/callback")) return Response.json({ sent:true });
    return Response.json({ reply: "გადავამოწმოთ", needs_staff: true, products: [
      { id:1, name:"აკვარელი", quantity:2, price:6.50, slug:"paint",
        image:"https://res.cloudinary.com/shop/image/upload/v1/paint.jpg" },
    ] });
  };
  const cleanup = await render(React.createElement(ChatWidget));
  const change = async (el, value) => React.act(async () => Simulate.change(el, { target: { value } }));
  const click = async el => React.act(async () => Simulate.click(el));
  const submit = async form => React.act(async () => Simulate.submit(form));
  try {
    await click(document.querySelector(".chat-button"));
    const picker = document.querySelector(".chat-box input[type=file]");
    const file = new Blob(["fixture"], {type:"image/jpeg"});
    await React.act(async () => Simulate.change(picker, {target:{files:[file]}}));
    assert.equal(calls.length, 0);
    assert.ok(document.querySelector('.chat-box img[alt="ფოტო"]'));
    await submit(picker.form);
    assert.ok(calls[0][1] instanceof FormData);
    assert.equal(calls[0][1].get("image").size, file.size);
    assert.match(document.querySelector(".chat-box a img").src, /w_240.*paint.jpg/);
    assert.ok(document.querySelector('.chat-box a[href="tel:+995593204098"]'));
    const button = [...document.querySelectorAll(".chat-box button")].find(b => b.textContent === "დამირეკეთ");
    await click(button);
    const phone = document.querySelector(".chat-box input[type=tel]");
    assert.match(document.querySelector(".chat-box textarea").value, /აკვარელი/);
    await change(phone,"599000000");
    await change(document.querySelector(".chat-box textarea"),"აკვარელის ზომა");
    await submit(phone.form);
    assert.match(calls[1][0], /chat\/callback$/);
    assert.deepEqual(JSON.parse(calls[1][1]), {phone:"599000000",topic:"აკვარელის ზომა",consent:true});
    assert.match(document.querySelector(".chat-box [role=status]").textContent,/გაიგზავნა/);
    await change(document.querySelector(".chat-box input[placeholder]"),"და ფუნჯი?");
    await submit(picker.form);
    assert.equal(typeof calls[2][1],"string");
    assert.doesNotMatch(calls[2][1],/599000000|აკვარელის ზომა|base64/);
  } finally { await cleanup(); }
});

test("actual contact component preserves the /contacts canonical", async () => {
  document.head.innerHTML = canonicalHtml("<head></head>", "/contacts").replace(/<\/?head>/g, "");
  globalThis.fetch = async () => Response.json([{ phone: "000", email: "fixture@example.invalid", address: "Fixture" }]);
  const cleanup = await render(React.createElement(HelmetProvider, null, React.createElement(ContactsPage)));
  try {
    assert.equal(document.querySelectorAll('link[rel="canonical"]').length, 1);
    assert.equal(document.querySelector('link[rel="canonical"]').href, "https://artopia.ge/contacts");
  } finally { await cleanup(); }
});

test("staff sessions default to tab storage; explicit remember persists and refresh preserves it",async()=>{
  const session=await server.ssrLoadModule('/src/utils/staffSession.js');
  const token=(exp)=>`a.${btoa(JSON.stringify({exp}))}.z`;
  localStorage.clear();sessionStorage.clear();
  session.storeStaffSession(token(Date.now()/1000+600),'admin');
  assert.ok(sessionStorage.getItem('ADMIN_TOKEN'));assert.equal(localStorage.getItem('ADMIN_TOKEN'),null);
  const remembered=token(Date.now()/1000+601);session.storeStaffSession(remembered,'admin',true);
  const refreshed=token(Date.now()/1000+36000);let calls=0;
  globalThis.fetch=async()=>{calls++;return Response.json({token:refreshed});};
  await Promise.all([session.refreshStaffSession(),session.refreshStaffSession()]);
  assert.equal(calls,1);assert.equal(localStorage.getItem('ADMIN_TOKEN'),refreshed);assert.equal(sessionStorage.getItem('ADMIN_TOKEN'),null);
  await session.endStaffSession();assert.equal(session.staffToken(),'');
});

test("slow refresh never overwrites a newer login and logout clears credentials on network failure",async()=>{
  const session=await server.ssrLoadModule('/src/utils/staffSession.js');
  const near=`a.${btoa(JSON.stringify({exp:Date.now()/1000+100}))}.z`;
  session.storeStaffSession(near,'admin');let release;
  globalThis.fetch=()=>new Promise(resolve=>{release=resolve;});
  const pending=session.refreshStaffSession();session.storeStaffSession('new-login','admin');
  release(Response.json({token:'stale-refresh'}));await pending;assert.equal(session.staffToken(),'new-login');
  globalThis.fetch=async()=>{throw Error('offline');};
  await assert.rejects(session.endStaffSession());assert.equal(session.staffToken(),'');
});

test("empty also-buy renders no overlay and does not lock body scroll",async()=>{
  const {default:AlsoBuyModal}=await server.ssrLoadModule('/src/components/Alsobuy/AlsoBuyModal.jsx');
  globalThis.fetch=async()=>Response.json([]);
  const cleanup=await render(React.createElement(MemoryRouter,null,React.createElement(AlsoBuyModal,{alsoBuyIds:[2,3],isOpen:true,onClose:()=>{}})));
  try{assert.doesNotMatch(document.body.textContent,/ასევე შეიძლება მოგეწონოს/);assert.equal(document.body.style.overflow,'');}
  finally{await cleanup();}
});

test("financial review requires confirmation and has no stock reservation or handoff actions",async()=>{
  const {default:Reconciliation}=await server.ssrLoadModule('/src/admin/pages/Reconciliation.jsx');
  sessionStorage.setItem('ADMIN_TOKEN','fixture-token');const calls=[];
  globalThis.fetch=async(url,init)=>{calls.push({url,method:init?.method||'GET',body:init?.body});return Response.json({issues:[{ref:'fixture',order_id:1,reason:'paid_amount_mismatch'}]});};
  const prior=window.confirm;window.confirm=()=>false;
  const cleanup=await render(React.createElement(Reconciliation));
  try{
    assert.match(document.body.textContent,/ბანკისა და შეკვეთის თანხა/);
    assert.doesNotMatch(document.body.textContent,/ხელახლა დაჯავშნა|Optimo-ში ასახვა დადასტურებულია|გადაცემის მოლოდინში/);
    const button=[...document.querySelectorAll('button')].find(node=>node.textContent.includes('ფინანსური საკითხი'));
    await React.act(async()=>button.click());assert.equal(calls.filter(call=>call.method==='POST').length,0);
    window.confirm=()=>true;
    await React.act(async()=>button.click());
    assert.deepEqual(JSON.parse(calls.find(call=>call.method==='POST').body),{action:'payment_reconciled',confirm_payment_reconciled:true});
  }finally{window.confirm=prior;await cleanup();sessionStorage.clear();}
});

test("actual Quill2 editor round-trip preserves six article texts, links, lists and safe images/tables",async()=>{
  const {readFile}=await import('node:fs/promises');
  const {default:ReactQuill}=await import('react-quill-new');
  const {sanitizeBlogHtml}=await server.ssrLoadModule('/src/utils/blogHtml.js');
  const articles=JSON.parse(await readFile(new URL('./fixtures/blog_articles.json',import.meta.url),'utf8'));
  const sources=articles.flatMap(article=>article.sections).concat(['<p>სურათი</p><p><img src="https://res.cloudinary.com/example/image/upload/test.jpg" alt="ფოტო"></p><table><tbody><tr><td>A</td><td>B</td></tr></tbody></table>']);
  const text=html=>{const host=document.createElement('div');host.innerHTML=html;return host.textContent.replace(/\s+/g,'');};
  for(const source of sources){
    let editor;
    const safe=sanitizeBlogHtml(source);
    const cleanup=await render(React.createElement(ReactQuill,{ref:value=>{editor=value;},value:safe,modules:{toolbar:false,table:true},formats:['header','bold','italic','underline','strike','color','background','size','list','link','align','indent','blockquote','script','table','image']}));
    try{
      const output=sanitizeBlogHtml(editor.getEditor().getSemanticHTML());
      assert.equal(text(output),text(safe));
      const host=document.createElement('div');host.innerHTML=safe;
      const after=document.createElement('div');after.innerHTML=output;
      assert.equal(after.querySelectorAll('a').length,host.querySelectorAll('a').length);
      assert.equal(after.querySelectorAll('li').length,host.querySelectorAll('li').length);
      assert.equal(after.querySelectorAll('img').length,host.querySelectorAll('img').length);
      assert.equal(after.querySelectorAll('td').length,host.querySelectorAll('td').length);
      assert.doesNotMatch(output,/<script|onerror=|javascript:/i);
    }finally{await cleanup();}
  }
});
test("actual blog component ignores an old incorrect database canonical", async () => {
  document.head.innerHTML = canonicalHtml("<head></head>", "/blog/fixture").replace(/<\/?head>/g, "");
  globalThis.fetch = async url => Response.json(url.includes("/similar/") ? [] : { title: "Fixture", slug: "fixture", description: "Fixture", canonical_url: "https://artopia.ge/blogs/fixture", sections: [] });
  const cleanup = await render(React.createElement(HelmetProvider, null, React.createElement(MemoryRouter, { initialEntries: ["/blog/fixture"], future: { v7_startTransition: true, v7_relativeSplatPath: true } },
    React.createElement(Routes, null, React.createElement(Route, { path: "/blog/:slug", element: React.createElement(BlogPage) })))));
  try {
    assert.equal(document.querySelectorAll('link[rel="canonical"]').length, 1);
    assert.equal(document.querySelector('link[rel="canonical"]').href, "https://artopia.ge/blog/fixture");
  } finally { await cleanup(); }
});

for (const path of ["/", "/products", "/products/fixture", "/products/category/აკვარელი", "/blog/fixture", "/contacts", "/engraving"]) {
  test(`React keeps exactly one initial canonical: ${path}`, async () => {
    document.head.innerHTML = canonicalHtml("<head><title>Fixture</title></head>", path).replace(/<\/?head>/g, "");
    const initial = document.querySelector('link[rel="canonical"]').href;
    const cleanup = await render(React.createElement(HelmetProvider, null, React.createElement(SEO, { title: "Fixture", description: "Fixture", url: initial })));
    try {
      assert.equal(document.querySelectorAll('link[rel="canonical"]').length, 1);
      assert.equal(document.querySelector('link[rel="canonical"]').href, initial);
    } finally { await cleanup(); }
  });
}

const reference = { state: "fixture-state", order_id: "fixture-order" };
const cart = [{ id: 101, name: "Focus 2", price: 41, quantity: 1 }];
function setupPayment(status) {
  sessionStorage.clear(); localStorage.clear();
  sessionStorage.setItem("payment_reference", JSON.stringify(reference));
  localStorage.setItem("artopia.cart.v1", JSON.stringify(cart));
  const events = []; window.gtag = (...args) => events.push(args);
  globalThis.fetch = async () => Response.json({ ok: true, ...reference, status });
  return events;
}
const paymentTree = () => React.createElement(MemoryRouter, { initialEntries: ["/payment/result?status=success&state=fixture-state"], future: { v7_startTransition: true, v7_relativeSplatPath: true } },
  React.createElement(CartProvider, null, React.createElement(PaymentResult)));

test("fake success URL with a pending bank preserves cart and emits no purchase", async () => {
  const events = setupPayment("pending"); const cleanup = await render(paymentTree());
  try {
    assert.match(document.body.textContent, /გადახდა მოწმდება/);
    assert.deepEqual(JSON.parse(localStorage.getItem("artopia.cart.v1")), cart);
    assert.equal(events.filter(x => x[1] === "purchase").length, 0);
  } finally { await cleanup(); }
});
test("failed payment preserves cart and emits no purchase", async () => {
  const events = setupPayment("fail"); const cleanup = await render(paymentTree());
  try {
    assert.match(document.body.textContent, /გადახდა ვერ შესრულდა/);
    assert.deepEqual(JSON.parse(localStorage.getItem("artopia.cart.v1")), cart);
    assert.equal(events.length, 0);
  } finally { await cleanup(); }
});
test("confirmed payment clears cart once; refreshing an old result keeps a new cart", async () => {
  const events = setupPayment("success"); let cleanup = await render(paymentTree());
  assert.match(document.body.textContent, /გადახდა წარმატებულია/);
  assert.deepEqual(JSON.parse(localStorage.getItem("artopia.cart.v1")), []);
  await cleanup();
  localStorage.setItem("artopia.cart.v1", JSON.stringify(cart));
  cleanup = await render(paymentTree());
  try {
    assert.deepEqual(JSON.parse(localStorage.getItem("artopia.cart.v1")), cart);
    assert.equal(events.filter(x => x[1] === "purchase").length, 0);
  } finally { await cleanup(); }
});
test("existing ecommerce funnel still sends sale-adjusted amounts", () => {
  const events = []; window.gtag = (...args) => events.push(args);
  const item = { id: 101, name: "Fixture", price: 50, sale: 20, quantity: 2 };
  analytics.trackViewItem(item); analytics.trackAddToCart(item, 2); analytics.trackBeginCheckout([item]);
  assert.deepEqual(events.map(x => x[1]), ["view_item", "add_to_cart", "begin_checkout"]);
  assert.deepEqual(events.map(x => x[2].value), [40, 80, 80]);
  assert.ok(events.every(x => x[2].currency === "GEL"));
});
test("GA context preserves client and session with a bounded fallback", async () => {
  document.cookie = "_ga=GA1.1.123.456; path=/";
  window.gtag = (_op, _id, key, receive) => receive(key === "client_id" ? "789.123" : "123456");
  assert.deepEqual(await analytics.getGaContext(), { client_id: "789.123", session_id: "123456" });
  window.gtag = () => {};
  assert.deepEqual(await analytics.getGaContext(5), { client_id: "123.456", session_id: null });
});

test("pickup only until Jan 4 in Tbilisi, including a checkout kept open at midnight", async t => {
  let now = Date.parse("2027-01-03T19:59:59Z");
  t.mock.method(Date, "now", () => now);
  setupPayment("pending");
  globalThis.fetch = async () => Response.json({ quantity: 10 });
  const cleanup = await render(React.createElement(MemoryRouter, { initialEntries: ["/checkout"] },
    React.createElement(CartProvider, null, React.createElement(Checkout))));
  try {
    const select = document.querySelector('[name="deliveryOption"]');
    assert.equal(select.value, "storePickup");
    assert.equal(select.disabled, true);
    assert.equal(select.options.length, 1);
    assert.match(document.body.textContent, /საკურიერო მომსახურება განახლდება 4 იანვარს/);
    now = Date.parse("2027-01-03T20:00:00Z");
    await React.act(async () => window.dispatchEvent(new window.Event("pageshow")));
    assert.equal(select.disabled, false);
    assert.ok(select.querySelector('option[value="courierDelivery"]'));
    assert.equal(select.value, "storePickup");
    assert.doesNotMatch(document.body.textContent, /საკურიერო მომსახურება განახლდება/);
  } finally { await cleanup(); }
});

test("checkout still starts one bank payment for two rapid submits", async t => {
  t.mock.method(Date, "now", () => Date.parse("2027-01-02T12:00:00Z"));
  setupPayment("pending");
  const calls = [];
  window.gtag = (_op, _id, key, receive) => { if (receive) receive(key === "client_id" ? "123.456" : "123456"); };
  globalThis.fetch = async (url, init) => {
    if (url.includes("/payments/bog/create")) {
      calls.push(JSON.parse(init.body));
      return Response.json({ state: "fixture-state", order_id: "fixture-order", redirect_url: "https://bank.example.invalid/pay", purchase_source: "server" });
    }
    if (url.includes("/products/101")) return Response.json({ quantity: 10 });
    throw Error(`Unexpected fixture request: ${url}`);
  };
  const cleanup = await render(React.createElement(MemoryRouter, { initialEntries: ["/checkout"], future: { v7_startTransition: true, v7_relativeSplatPath: true } },
    React.createElement(CartProvider, null, React.createElement(Checkout))));
  try {
    for (const [name, value] of Object.entries({ first_name: "Test", last_name: "Fixture", email: "fixture@example.invalid", phone: "000" })) {
      await React.act(async () => { Simulate.change(document.querySelector(`[name="${name}"]`), { target: { name, value } }); });
    }
    await React.act(async () => {
      Simulate.submit(document.querySelector("form"));
      Simulate.submit(document.querySelector("form"));
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].ga4_mode, "server");
    assert.equal(calls[0].formData.deliveryOption, "storePickup");
    assert.equal(calls[0].totals.delivery_fee, 0);
    assert.equal(calls[0].totals.total, 41);
    assert.equal(calls[0].ga_session_id, "123456");
    assert.equal(JSON.parse(sessionStorage.getItem("payment_reference")).state, "fixture-state");
  } finally { await cleanup(); }
});

for (const price of [0.01, 1, 19.99]) {
  for (const deliveryOption of ["storePickup", "courierDelivery"]) {
    test(`checkout accepts ${price} GEL with ${deliveryOption}`, async t => {
      t.mock.method(Date, "now", () => Date.parse("2027-01-04T00:00:00+04:00"));
      setupPayment("pending");
      localStorage.setItem("artopia.cart.v1", JSON.stringify([{ ...cart[0], price }]));
      const calls = [];
      window.gtag = (_op, _id, key, receive) => { if (receive) receive(key === "client_id" ? "123.456" : "123456"); };
      globalThis.fetch = async (url, init) => {
        if (url.includes("/payments/bog/create")) {
          calls.push(JSON.parse(init.body));
          return Response.json({ state: "fixture-state", order_id: "fixture-order", redirect_url: "https://bank.example.invalid/pay", purchase_source: "server" });
        }
        if (url.includes("/products/101")) return Response.json({ quantity: 100 });
        throw Error(`Unexpected fixture request: ${url}`);
      };
      const cleanup = await render(React.createElement(MemoryRouter, { initialEntries: ["/checkout"], future: { v7_startTransition: true, v7_relativeSplatPath: true } }, React.createElement(CartProvider, null, React.createElement(Checkout))));
      try {
        for (const [name, value] of Object.entries({ first_name: "Test", last_name: "Fixture", email: "fixture@example.invalid", phone: "000", deliveryOption })) {
          await React.act(async () => { Simulate.change(document.querySelector(`[name="${name}"]`), { target: { name, value } }); });
        }
        if (deliveryOption === "courierDelivery") {
          await React.act(async () => { Simulate.change(document.querySelector('input[placeholder="მისამართი (ქუჩა, ნომერი)"]'), { target: { value: "Fixture address" } }); });
          assert.equal(document.querySelector('form > button[type="submit"]').disabled, true, "Tbilisi needs a district first");
          assert.match(document.body.textContent, /კურიერი შეკვეთას მოიტანს სადარბაზომდე/);
          await chooseDistrict("ვაკე");
        }
        assert.equal(document.querySelector('button[type="submit"]').disabled, false);
        await React.act(async () => { Simulate.submit(document.querySelector("form")); await new Promise(resolve => setTimeout(resolve, 20)); });
        assert.equal(calls.length, 1);
        assert.equal(calls[0].totals.subtotal, price);
        assert.equal(calls[0].totals.total, +(price + (deliveryOption === "courierDelivery" ? 6 : 0)).toFixed(2));
        if (deliveryOption === "courierDelivery") assert.equal(calls[0].delivery.district, "ვაკე");
      } finally { await cleanup(); }
    });
  }
}

async function chooseDistrict(name, search = "") {
  await React.act(async () => { Simulate.click(document.querySelector('[data-testid="district-trigger"]')); });
  if (search) {
    await React.act(async () => { Simulate.change(document.querySelector('input[aria-label="რაიონის ძიება"]'), { target: { value: search } }); });
  }
  const option = Array.from(document.querySelectorAll('[role="option"]')).find(el => el.querySelector("span span").textContent === name);
  assert.ok(option, `district ${name} is offered`);
  await React.act(async () => { Simulate.click(option); });
  assert.equal(document.querySelector('[role="listbox"]'), null, "the list closes after a choice");
}

test("checkout: a searched suburb costs the suburb tariff, a village the village tariff", async t => {
  t.mock.method(Date, "now", () => Date.parse("2027-01-04T00:00:00+04:00"));
  setupPayment("pending");
  localStorage.setItem("artopia.cart.v1", JSON.stringify([{ ...cart[0], price: 10 }]));
  const calls = [];
  window.gtag = (_op, _id, key, receive) => { if (receive) receive(key === "client_id" ? "123.456" : "123456"); };
  globalThis.fetch = async (url, init) => {
    if (url.includes("/payments/bog/create")) { calls.push(JSON.parse(init.body)); return Response.json({ error: "fixture", message: "fixture stop" }, { status: 400 }); }
    if (url.includes("/products/101")) return Response.json({ quantity: 100 });
    throw Error(`Unexpected fixture request: ${url}`);
  };
  const cleanup = await render(React.createElement(MemoryRouter, { initialEntries: ["/checkout"], future: { v7_startTransition: true, v7_relativeSplatPath: true } }, React.createElement(CartProvider, null, React.createElement(Checkout))));
  const change = async (selector, value) => {
    const el = document.querySelector(selector);
    await React.act(async () => { Simulate.change(el, { target: { name: el.name, value } }); });
  };
  const submit = async () => { await React.act(async () => { Simulate.submit(document.querySelector("form")); await new Promise(resolve => setTimeout(resolve, 20)); }); };
  try {
    for (const [name, value] of Object.entries({ first_name: "Test", last_name: "Fixture", email: "fixture@example.invalid", phone: "000", deliveryOption: "courierDelivery" })) {
      await change(`[name="${name}"]`, value);
    }
    await change('input[aria-label="მისამართი (ქუჩა, ნომერი)"]', "Fixture address");
    assert.match(document.body.textContent, /მიტანის საფასური: აირჩიეთ რაიონი/);
    await submit();
    assert.equal(calls.length, 0, "nothing is sent without a district");

    assert.equal(document.querySelector("#delivery-floor, #delivery-apartment"), null);
    await change("#delivery-hallway", " 2ა ");
    await chooseDistrict("წყნეთი", "წყნ");
    await submit();
    assert.equal(calls[0].delivery.district, "წყნეთი");
    assert.equal(calls[0].delivery.hallway, "2ა");
    assert.equal(calls[0].delivery.addressComment, "სადარბაზო 2ა");
    assert.ok(!("floor" in calls[0].delivery) && !("apartment" in calls[0].delivery));
    assert.equal(calls[0].totals.delivery_fee, 8);

    await change("#delivery-hallway", " ");
    await chooseDistrict("სამგორი", "ვარკეთ");
    await submit();
    assert.equal(calls[1].delivery.addressComment, "");
    assert.equal(calls[1].totals.delivery_fee, 6);

    await change('select[aria-label="მიწოდების ქალაქი"]', "ქუთაისი");
    assert.equal(document.querySelector('[data-testid="district-trigger"]'), null);
    await React.act(async () => { Simulate.click(Array.from(document.querySelectorAll('[role="radio"]')).find(el => el.textContent.includes("სოფელი"))); });
    await submit();
    assert.equal(calls[2].delivery.district, null);
    assert.equal(calls[2].totals.delivery_fee, 13);
  } finally { await cleanup(); }
});

test("checkout still blocks an empty cart", async () => {
  setupPayment("pending"); localStorage.setItem("artopia.cart.v1", "[]");
  let bankCalls = 0;
  globalThis.fetch = async url => { if (url.includes("/payments/bog/create")) bankCalls++; throw Error(`Unexpected fixture request: ${url}`); };
  const cleanup = await render(React.createElement(MemoryRouter, { initialEntries: ["/checkout"], future: { v7_startTransition: true, v7_relativeSplatPath: true } }, React.createElement(CartProvider, null, React.createElement(Checkout))));
  try {
    assert.equal(document.querySelector('button[type="submit"]').disabled, true);
    await React.act(async () => { Simulate.submit(document.querySelector("form")); });
    assert.equal(bankCalls, 0);
  } finally { await cleanup(); }
});

test("stale checkout refreshes prices, keeps the cart and form, and sends a fresh reviewed quote", async () => {
  setupPayment("pending");
  window.gtag = (_op, _id, key, receive) => { if (receive) receive(key === "client_id" ? "123.456" : "123456"); };
  const calls = [];
  globalThis.fetch = async (url, init) => {
    if (url.includes("/products/101")) return Response.json({ quantity: 10 });
    if (url.includes("/payments/bog/create")) {
      calls.push({ body: JSON.parse(init.body), key: init.headers["Idempotency-Key"] });
      return Response.json({ error: "price_changed", message: "ფასი შეიცვალა",
        current_items: [{ id: 101, price: 42, sale: 0 }], totals: { subtotal: 42, total: 42 },
        coupon: { code: "", percent: 0, discount: 0 } }, { status: 409 });
    }
    throw Error("Unexpected fixture request");
  };
  const cleanup = await render(React.createElement(MemoryRouter, { initialEntries: ["/checkout"], future: { v7_startTransition: true, v7_relativeSplatPath: true } },
    React.createElement(CartProvider, null, React.createElement(Checkout))));
  try {
    for (const [name, value] of Object.entries({ first_name: "Test", last_name: "Fixture", email: "fixture@example.invalid", phone: "000", deliveryOption: "storePickup" })) {
      await React.act(async () => { Simulate.change(document.querySelector(`[name="${name}"]`), { target: { name, value } }); });
    }
    await React.act(async () => { Simulate.submit(document.querySelector("form")); await new Promise(resolve => setTimeout(resolve, 40)); });
    assert.match(document.body.textContent, /ფასი შეიცვალა/);
    assert.equal(JSON.parse(localStorage.getItem("artopia.cart.v1"))[0].price, 42);
    assert.equal(document.querySelector('[name="first_name"]').value, "Test");
    await React.act(async () => { Simulate.submit(document.querySelector("form")); await new Promise(resolve => setTimeout(resolve, 40)); });
    assert.equal(calls.length, 2);
    assert.deepEqual(calls.map(call => call.body.totals.total), [41, 42]);
    assert.notEqual(calls[0].key, calls[1].key);
  } finally { await cleanup(); }
});

test("consultant product/restock panel no longer exposes photo uploads", async () => {
  const { default: SupportPanel } = await server.ssrLoadModule("/src/admin/pages/supportPanel/SupportPanel.jsx");
  globalThis.fetch = async url => {
    if (url.includes("/support/products")) return Response.json({ items: [], pages: 1 });
    if (url.includes("/support/restock")) return Response.json({ items: [] });
    if (url.includes("/products/categories")) return Response.json([]);
    throw Error("Unexpected fixture request");
  };
  const cleanup = await render(React.createElement(SupportPanel));
  try {
    assert.match(document.body.textContent, /კონსულტანტის პანელი/);
    assert.match(document.body.textContent, /მოსატანი სია/);
    assert.doesNotMatch(document.body.textContent, /ფოტოების გარეშე|ფოტოების ატვირთვა/);
    assert.equal(document.querySelectorAll('input[type="file"]').length, 0);
  } finally { await cleanup(); }
});

test("catalog browsing, search and add-to-cart still work with fixture products", async () => {
  sessionStorage.clear(); localStorage.clear();
  const events = []; window.gtag = (...args) => events.push(args);
  const calls = [];
  const product = { id: 101, slug: "focus-2", name: "Focus 2", price: 41, sale: 0, quantity: 10, category_name: "Fixture", image_url1: "/noimage.jpeg" };
  globalThis.fetch = async url => {
    calls.push(url);
    if (url.includes("/products/list?")) return Response.json({ items: [product], total: 1 });
    if (url.includes("/products/categories")) return Response.json(["Fixture"]);
    if (url.includes("/products/101")) return Response.json(product);
    throw Error(`Unexpected fixture request: ${url}`);
  };
  const cleanup = await render(React.createElement(HelmetProvider, null, React.createElement(MemoryRouter, { initialEntries: ["/products"], future: { v7_startTransition: true, v7_relativeSplatPath: true } },
    React.createElement(CartProvider, null, React.createElement(CartUiProvider, null, React.createElement(ProductsPage))))));
  try {
    assert.match(document.body.textContent, /Focus 2/);
    const search = document.querySelector('input[placeholder="საძიებო სიტყვა..."]');
    await React.act(async () => { Simulate.change(search, { target: { value: "Focus" } }); });
    await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    assert.ok(!calls.some(url => url.includes("search=Focus")), "no API call per keystroke");
    await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 350)); });
    assert.ok(calls.some(url => url.includes("search=Focus")));
    const add = Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("კალათაში დამატება") || button.getAttribute("aria-label") === "კალათაში დამატება");
    assert.ok(add);
    await React.act(async () => { Simulate.click(add); });
    assert.equal(JSON.parse(localStorage.getItem("artopia.cart.v1"))[0].quantity, 1);
    assert.equal(events.filter(x => x[1] === "add_to_cart").length, 1);
  } finally { await cleanup(); }
});

/* ===================== crawlable links, pagination, product visibility ===================== */
const { default: SingleProductPage } = await server.ssrLoadModule("/src/pages/SingleProductPage.jsx");
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));   // jsdom has none
const settle = async (ms = 30) => { await React.act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); }); };
const future = { v7_startTransition: true, v7_relativeSplatPath: true };
const fixtureProduct = (extra = {}) => ({ id: 101, slug: "focus-2", name: "Focus 2", price: 41, sale: 0, quantity: 10, category_name: "Fixture",
  image_url1: "https://res.cloudinary.com/x/image/upload/a.png", description: "Fixture description", brand: "Deli", gtin: "4006381333931", also_buy: [], ...extra });
const storefront = (entry) => React.createElement(HelmetProvider, null, React.createElement(MemoryRouter, { initialEntries: [entry], future },
  React.createElement(RouteMetadata), React.createElement(NavigationProbe),
  React.createElement(CartProvider, null, React.createElement(CartUiProvider, null, React.createElement(Routes, null,
    React.createElement(Route, { path: "/products", element: React.createElement(ProductsPage) }),
    React.createElement(Route, { path: "/products/page/:page", element: React.createElement(ProductsPage) }),
    React.createElement(Route, { path: "/products/group/:mainSlug", element: React.createElement(ProductsPage) }),
    React.createElement(Route, { path: "/products/group/:mainSlug/page/:page", element: React.createElement(ProductsPage) }),
    React.createElement(Route, { path: "/products/category/:slug", element: React.createElement(ProductsPage) }),
    React.createElement(Route, { path: "/products/category/:slug/page/:page", element: React.createElement(ProductsPage) }),
    React.createElement(Route, { path: "/products/:slug", element: React.createElement(SingleProductPage) }))))));
const hrefs = () => Array.from(document.querySelectorAll("a[href]")).map(a => a.getAttribute("href"));
const robotsMeta = () => document.querySelector('meta[name="robots"]')?.content;
const canonicalHref = () => document.querySelector('link[rel="canonical"]')?.getAttribute("href");
const LocationProbe = () => {
  const location = useLocation();
  return React.createElement("output", { "data-location": true }, `${location.pathname}${location.search}`);
};
const clickLink = async (href) => {
  const link = Array.from(document.querySelectorAll("a[href]")).find(a => a.getAttribute("href") === href);
  assert.ok(link, `link ${href} not found`);
  await React.act(async () => { Simulate.click(link, { button: 0 }); });
  await settle();
};
function catalogApi({ total = 45, exists = true, items } = {}) {
  const calls = [];
  globalThis.fetch = async url => {
    calls.push(decodeURIComponent(url));
    if (url.includes("/products/list?")) {
      const page = Number(new URL(url).searchParams.get("page"));
      const list = items ? items(page) : [fixtureProduct({ id: 100 + page, slug: `focus-p${page}`, name: `Focus page ${page}` })];
      return Response.json({ items: list, total, category_exists: exists });
    }
    if (url.includes("/products/categories")) return Response.json(["Fixture", "სხვა"]);
    if (/\/products\/\d+$/.test(url)) return Response.json(fixtureProduct());
    throw Error(`Unexpected fixture request: ${url}`);
  };
  return calls;
}

test("navbar search opens the catalogue with a trimmed query", async () => {
  document.head.innerHTML = ""; sessionStorage.clear(); localStorage.clear();
  globalThis.fetch = async () => Response.json([]);
  const routes = React.createElement(Routes, null,
    React.createElement(Route, { path: "/", element: React.createElement(HomePage) }),
    React.createElement(Route, { path: "/products", element: React.createElement(LocationProbe) }));
  globalThis.ResizeObserver = window.ResizeObserver = class { observe() {} disconnect() {} };
  const cleanup = await render(React.createElement(HelmetProvider, null,
    React.createElement(MemoryRouter, { initialEntries: ["/"], future },
      React.createElement(StorefrontDataProvider, null,
        React.createElement(CartProvider, null,
          React.createElement(CartUiProvider, null, React.createElement(Navbar), routes))))));
  try {
    assert.equal(document.querySelectorAll('form[role="search"]').length, 1, "one search, in the navbar");
    const form = document.querySelector('#site-navbar form[role="search"]');
    const input = document.querySelector('input[aria-label="პროდუქტის დასახელება"]');
    const button = form.querySelector('button[type="submit"]');
    assert.equal(button.disabled, true);

    await React.act(async () => { Simulate.change(input, { target: { value: "  აკვარელი  " } }); });
    assert.equal(button.disabled, false);
    await React.act(async () => { Simulate.submit(form); });
    await settle();

    const location = new URL(document.querySelector("[data-location]").textContent, "https://artopia.ge");
    assert.equal(location.pathname, "/products");
    assert.equal(location.searchParams.get("search"), "აკვარელი");
    assert.equal(document.querySelector('#site-navbar input[type="search"]').value, "აკვარელი", "the results keep the word");
  } finally { await cleanup(); }
});

test("catalogue restores a homepage search query and keeps it in pagination", async () => {
  document.head.innerHTML = ""; sessionStorage.clear(); localStorage.clear();
  const calls = catalogApi();
  const cleanup = await render(storefront("/products?search=აკვარელი"));
  try {
    const search = document.querySelector('input[placeholder="საძიებო სიტყვა..."]');
    assert.equal(search.value, "აკვარელი");
    assert.ok(calls.some(url => url.includes("search=აკვარელი") && url.includes("page=1")));
    assert.equal(calls.filter(url => url.includes("/products/list?")).length, 1, "the list is requested once, not again when the category tree arrives");
    assert.ok(hrefs().includes("/products/page/2?search=%E1%83%90%E1%83%99%E1%83%95%E1%83%90%E1%83%A0%E1%83%94%E1%83%9A%E1%83%98"));
    assert.equal(robotsMeta(), "noindex,follow");
  } finally { await cleanup(); }
});

test("catalog: product and pagination are real <a href> links and pages are crawlable", async () => {
  document.head.innerHTML = ""; sessionStorage.clear(); localStorage.clear();
  const calls = catalogApi();
  const cleanup = await render(storefront("/products/category/Fixture"));
  try {
    const links = hrefs();
    assert.ok(links.includes("/products/focus-p1"), "product card title is a link");
    assert.ok(links.includes("/products/category/Fixture/page/2") && links.includes("/products/category/Fixture/page/3"), "pagination links");
    assert.equal(document.querySelector('a[rel="next"]').getAttribute("href"), "/products/category/Fixture/page/2");
    assert.equal(document.querySelectorAll("a a, a button, button a").length, 0, "no nested interactive elements");
    assert.equal(canonicalHref(), "https://artopia.ge/products/category/Fixture");
    assert.equal(robotsMeta(), "index,follow");

    await clickLink("/products/category/Fixture/page/2");
    assert.ok(calls.some(url => url.includes("page=2") && url.includes("category=Fixture")));
    assert.match(document.body.textContent, /Focus page 2/);                       // page 2 shows its own products
    assert.equal(canonicalHref(), "https://artopia.ge/products/category/Fixture/page/2");
    assert.match(document.querySelector("h1").textContent, /Fixture — გვერდი 2/);
    assert.match(document.title, /გვერდი 2/);
    assert.equal(document.querySelector('nav[aria-label="გვერდების ნავიგაცია"] [aria-current="page"]').textContent, "2");
    assert.equal(document.querySelector('a[rel="prev"]').getAttribute("href"), "/products/category/Fixture");

    // search keeps working across pages and always restarts from page 1
    const search = document.querySelector('input[placeholder="საძიებო სიტყვა..."]');
    await React.act(async () => { Simulate.change(search, { target: { value: "Foc" } }); });
    await settle(350);
    assert.ok(calls.some(url => url.includes("search=Foc") && url.includes("page=1") && url.includes("category=Fixture")));
    await clickLink("/products/category/Fixture/page/3?search=Foc");
    assert.ok(calls.some(url => url.includes("search=Foc") && url.includes("page=3")), "search term survives pagination");

  } finally { await cleanup(); }
});

test("catalog: old ?page / ?category links land on the clean page; bad pages and categories are not-found", async () => {
  document.head.innerHTML = "";
  let calls = catalogApi();
  let cleanup = await render(storefront("/products?category=Fixture&page=2"));
  try {
    assert.equal(canonicalHref(), "https://artopia.ge/products/category/Fixture/page/2");
    assert.ok(calls.some(url => url.includes("page=2") && url.includes("category=Fixture")));
  } finally { await cleanup(); }

  for (const [entry, api] of [["/products/category/Nope", { exists: false, total: 0, items: () => [] }],
                              ["/products/category/Fixture/page/9", { items: () => [] }],
                              ["/products/page/abc", {}]]) {
    document.head.innerHTML = canonicalHtml("<head></head>", entry).replace(/<\/?head>/g, "");
    catalogApi(api);
    cleanup = await render(storefront(entry));
    try {
      assert.ok(document.querySelector('[data-not-found="404"]'), entry);
      assert.equal(robotsMeta(), "noindex,nofollow", entry);
      assert.equal(document.querySelectorAll('link[rel="canonical"]').length, 0, entry);
    } finally { await cleanup(); }
  }

  // an API outage is not "not found": no noindex, the page stays indexable
  document.head.innerHTML = "";
  globalThis.fetch = async url => { if (url.includes("/products/categories")) return Response.json([]); throw new TypeError("fetch failed"); };
  cleanup = await render(storefront("/products/category/Fixture/page/2"));
  try {
    assert.equal(document.querySelector("[data-not-found]"), null);
    assert.equal(robotsMeta(), "index,follow");
  } finally { await cleanup(); }
});

test("product page: out of stock opens but cannot be bought; 404/410/outage are told apart; one Product schema", async () => {
  const productApi = (status, body) => { globalThis.fetch = async url => {
    if (url.includes("/products/full/")) return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.includes("/products/also-buy")) return Response.json([]);
    throw Error(`Unexpected fixture request: ${url}`);
  }; };
  const schemas = () => Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(s => JSON.parse(s.textContent))
    .flatMap(x => x["@graph"] || [x]).filter(x => x["@type"] === "Product");
  const buttons = () => Array.from(document.querySelectorAll("button")).map(b => b.textContent);

  // in stock, opened inside the SPA (no edge JSON-LD) → the page writes its own, single Product
  document.head.innerHTML = ""; localStorage.clear();
  productApi(200, { product: fixtureProduct({ sale: 10 }), related: [fixtureProduct({ id: 102, slug: "related-1", name: "Related one" })] });
  let cleanup = await render(storefront("/products/focus-2"));
  try {
    assert.ok(buttons().some(t => t.includes("კალათაში დამატება")));
    assert.ok(hrefs().includes("/products/related-1"), "related products are links");
    assert.ok(hrefs().includes("/products/category/Fixture"), "category link");
    assert.equal(document.querySelectorAll("a a, a button, button a").length, 0);
    const [schema] = schemas();
    assert.equal(schemas().length, 1);
    assert.deepEqual(schema.brand, { "@type": "Brand", name: "Deli" });
    assert.equal(schema.gtin, "4006381333931");
    assert.equal(schema.offers.price, "36.90");
    assert.equal(schema.offers.availability, "https://schema.org/InStock");
  } finally { await cleanup(); }

  // out of stock, first load (edge already wrote the schema) → no second copy, purchase disabled
  document.head.innerHTML = '<script type="application/ld+json" data-ld-edge="/products/focus-2">{"@type":"Product","name":"edge"}</script>';
  productApi(200, { product: fixtureProduct({ quantity: 0, brand: null, gtin: null }), related: [] });
  cleanup = await render(storefront("/products/focus-2"));
  try {
    assert.match(document.body.textContent, /არ არის მარაგში/);
    assert.equal(buttons().some(t => t.includes("კალათაში დამატება") || t.includes("ყიდვა")), false);
    assert.deepEqual(schemas().map(s => s.name), ["edge"]);
    assert.equal(robotsMeta(), "index,follow");
    assert.equal(canonicalHref(), "https://artopia.ge/products/focus-2");
    assert.equal(localStorage.getItem("artopia.cart.v1") || "[]", "[]");
  } finally { await cleanup(); }

  for (const [status, marker, noindex] of [[404, "404", true], [410, "410", true]]) {
    document.head.innerHTML = ""; productApi(status, { message: "x" });
    cleanup = await render(storefront("/products/focus-2"));
    try {
      assert.ok(document.querySelector(`[data-not-found="${marker}"]`), String(status));
      assert.equal(robotsMeta() === "noindex,nofollow", noindex);
    } finally { await cleanup(); }
  }
  document.head.innerHTML = ""; productApi(500, { message: "boom" });
  cleanup = await render(storefront("/products/focus-2"));
  try {
    assert.equal(document.querySelector("[data-not-found]"), null);
    assert.notEqual(robotsMeta(), "noindex,nofollow");            // an outage must not deindex a live product
    assert.match(document.body.textContent, /ჩატვირთვა ვერ მოხერხდა/);
  } finally { await cleanup(); }
});

/* ===================== loading priority, fewer requests, related links ===================== */
const { default: BlogsPage } = await server.ssrLoadModule("/src/pages/BlogsPage.jsx");

test("catalog cards: no request per card, first screen eager with srcset, the rest lazy", async () => {
  document.head.innerHTML = ""; sessionStorage.clear(); localStorage.clear();
  const photo = (i) => `https://res.cloudinary.com/x/image/upload/v1/p${i}.png`;
  const calls = catalogApi({ total: 8, items: () => Array.from({ length: 8 }, (_, i) =>
    fixtureProduct({ id: 200 + i, slug: `p-${i}`, name: `Product ${i}`, image_url1: photo(i), quantity: i === 7 ? 0 : 5 })) });
  const cleanup = await render(storefront("/products"));
  try {
    assert.equal(calls.filter(url => /\/products\/\d+$/.test(url)).length, 0, "cards must not fetch /products/<id>");
    assert.equal(calls.filter(url => url.includes("/products/list?")).length, 1);
    const imgs = Array.from(document.querySelectorAll(".product-card img"));
    assert.equal(imgs.length, 8);
    assert.deepEqual(imgs.map(i => i.getAttribute("loading")), ["eager", "eager", "eager", "eager", "lazy", "lazy", "lazy", "lazy"]);
    assert.deepEqual(imgs.map(i => i.getAttribute("fetchpriority")), ["high", null, null, null, null, null, null, null]);
    assert.ok(imgs.every(i => i.getAttribute("srcset").split(", ").length === 3 && i.getAttribute("sizes")));
    assert.ok(imgs.every(i => i.getAttribute("alt")));
    // stock comes from the list: the sold-out card cannot be bought
    const cards = Array.from(document.querySelectorAll(".product-card"));
    assert.match(cards[7].textContent, /ამოწურულია/);
    assert.equal(cards[7].querySelectorAll("button").length, 0);
    assert.equal(cards[0].querySelectorAll("button").length, 2);
  } finally { await cleanup(); }
});

test("product page: every related product is a link in the DOM; main photo is responsive and prioritised", async () => {
  document.head.innerHTML = ""; localStorage.clear();
  const related = Array.from({ length: 7 }, (_, i) => fixtureProduct({ id: 300 + i, slug: `rel-${i}`, name: `Related ${i}` }));
  globalThis.fetch = async url => {
    if (url.includes("/products/full/")) return Response.json({ product: fixtureProduct(), related });
    if (url.includes("/products/also-buy")) return Response.json([]);
    throw Error(`Unexpected fixture request: ${url}`);
  };
  const cleanup = await render(storefront("/products/focus-2"));
  try {
    const links = hrefs().filter(h => h.startsWith("/products/rel-"));
    assert.equal(links.length, 7);
    const shown = Array.from(document.querySelectorAll('a[href^="/products/rel-"]')).filter(a => a.style.display !== "none");
    assert.ok(shown.length >= 1 && shown.length < 7, "the carousel still shows only a window of them");
    const main = Array.from(document.querySelectorAll("img")).find(i => i.getAttribute("fetchpriority") === "high");
    assert.ok(main && main.getAttribute("loading") === "eager" && main.getAttribute("srcset").includes("1200w"));
    assert.equal(document.querySelectorAll("a a, a button, button a").length, 0);
  } finally { await cleanup(); }
});

test("one robots meta after React takes over; blog index keeps the server title", async () => {
  document.head.innerHTML = '<meta name="robots" content="index,follow" data-rh="true">';
  globalThis.fetch = async () => Response.json([]);
  const cleanup = await render(React.createElement(HelmetProvider, null, React.createElement(MemoryRouter, { initialEntries: ["/blogs"], future },
    React.createElement(BlogsPage))));
  try {
    assert.equal(document.querySelectorAll('meta[name="robots"]').length, 1);
    assert.match(document.title, /^არტ ბლოგი — Artopia/);
  } finally { await cleanup(); }
});


test("catalog schema survives edge hydration, SPA group/subcategory, history, filters and pagination without duplicates", async () => {
  const { default: edge } = await import("../netlify/edge-functions/meta.js");
  const { readFile } = await import("node:fs/promises");
  const shell = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const tree = { main_categories: [{ id: 1, slug: "art", name: "Art", subcategories: [
    { id: 10, slug: "paint", name: "Paint", main_category_slug: "art", main_category_name: "Art" },
  ] }], featured_sections: [] };
  globalThis.fetch = async url => {
    if (url.includes("/categories/catalog")) return Response.json(tree);
    if (url.includes("/products/list")) return Response.json({ total: 45, items: [fixtureProduct()], category_exists: true, main_category_exists: true,
      category_context: { name: "Art", slug: "art" } });
    throw Error(`Unexpected request ${url}`);
  };
  const response = await edge(new Request("https://artopia.ge/products/group/art"), {
    next: async () => new Response(shell, { headers: { "content-type": "text/html" } }),
  });
  document.head.innerHTML = (await response.text()).match(/<head>([\s\S]*?)<\/head>/)[1];
  assert.equal(document.querySelectorAll("#artopia-catalog-schema").length, 1, "initial edge graph");
  const cleanup = await render(storefront("/products/group/art"));
  const assertGraph = path => {
    const graphs = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
      .flatMap(el => { const json = JSON.parse(el.textContent); return json["@graph"] || [json]; });
    assert.equal(graphs.filter(s => s["@type"] === "CollectionPage").length, 1, path);
    assert.equal(graphs.filter(s => s["@type"] === "BreadcrumbList").length, 1, path);
    const collection = graphs.find(s => s["@type"] === "CollectionPage");
    assert.equal(collection.url, "https://artopia.ge" + path);
    assert.equal(collection.breadcrumb["@id"], graphs.find(s => s["@type"] === "BreadcrumbList")["@id"]);
    const filtered = path.includes("?");
    assert.equal(robotsMeta(), filtered ? "noindex,follow" : "index,follow");
    assert.equal(canonicalHref(), filtered ? undefined : "https://artopia.ge" + path);
  };
  try {
    assertGraph("/products/group/art");
    for (const path of ["/products/category/paint", "/products/category/paint/page/2", "/products/group/art?categories=paint", "/products/group/art?search=Focus"]) {
      await React.act(async () => navigateFixture(path)); await settle(380); await settle(); assertGraph(path);
    }
    await React.act(async () => navigateFixture(-1)); await settle(380); await settle(); assertGraph("/products/group/art?categories=paint");
    await React.act(async () => navigateFixture(1)); await settle(380); await settle(); assertGraph("/products/group/art?search=Focus");
  } finally { await cleanup(); document.head.innerHTML = ""; }
});

for (const entry of ["/checkout", "/admin/categories", "/login", "/payment/result?state=fixture"]) {
  test(`React utility route adopts initial noindex and removes canonical: ${entry}`, async () => {
    document.head.innerHTML = canonicalHtml('<head><meta name="robots" content="index,follow" data-rh="true"></head>', entry).replace(/<\/?head>/g, "");
    const cleanup = await render(React.createElement(HelmetProvider, null, React.createElement(MemoryRouter, { initialEntries: [entry], future }, React.createElement(RouteMetadata))));
    try { assert.equal(robotsMeta(), "noindex,nofollow"); assert.equal(canonicalHref(), undefined); }
    finally { await cleanup(); }
  });
}
test("legacy out-of-stock flag remains noindex after React rendering", async () => {
  document.head.innerHTML = ""; catalogApi();
  const cleanup = await render(storefront("/products/category/Fixture?include_out_of_stock=1"));
  try { assert.equal(robotsMeta(), "noindex,follow"); assert.equal(canonicalHref(), undefined); }
  finally { await cleanup(); }
});

test("main-category subcategories are persistent multi-select toggles", async () => {
  document.head.innerHTML = ""; localStorage.clear(); sessionStorage.clear();
  const calls = [];
  globalThis.fetch = async url => {
    const parsed = new URL(url); calls.push(parsed);
    if (parsed.pathname === "/categories/catalog") return Response.json({ featured_sections: [], main_categories: [{
      id: 1, slug: "art", name: "სამხატვრო მასალები", product_count: 3,
      subcategories: [
        { id: 10, slug: "paint", name: "საღებავები", product_count: 2 },
        { id: 11, slug: "brushes", name: "ფუნჯები", product_count: 1 },
      ],
    }] });
    if (parsed.pathname === "/products/list") {
      const selected = parsed.searchParams.get("categories") || "all";
      return Response.json({ total: 3, category_exists: true, main_category_exists: true,
        items: [fixtureProduct({ id: 100, slug: `focus-${selected}`, quantity: 2 })] });
    }
    throw Error(`Unexpected network: ${url}`);
  };
  const cleanup = await render(storefront("/products/group/art"));
  try {
    const toggles = () => Array.from(document.querySelectorAll('nav[aria-label*="ქვეკატეგორიები"] button'));
    assert.equal(toggles().length, 2);
    assert.ok(toggles().every(button => button.getAttribute("aria-pressed") === "false"));
    assert.equal(document.body.textContent.includes("მთავარი კატეგორია"), false, "only the category name is shown");
    assert.equal(document.body.textContent.includes("ამოწურული პროდუქტების ჩვენება"), false);
    assert.equal(document.querySelector('[class*="catTrigger"]'), null);

    await React.act(async () => { Simulate.click(toggles()[0]); });
    await settle();
    const lastList = () => calls.filter(u => u.pathname === "/products/list").at(-1);
    assert.equal(lastList().searchParams.get("main_category"), "art");
    assert.equal(lastList().searchParams.get("categories"), "paint");
    assert.equal(toggles()[0].getAttribute("aria-pressed"), "true");
    assert.equal(robotsMeta(), "noindex,follow");

    await React.act(async () => { Simulate.click(toggles()[1]); });
    await settle();
    assert.equal(lastList().searchParams.get("categories"), "paint,brushes");
    assert.ok(toggles().every(button => button.getAttribute("aria-pressed") === "true"));

    await React.act(async () => { Simulate.click(toggles()[0]); });
    await settle();
    await React.act(async () => { Simulate.click(toggles()[1]); });
    await settle();
    assert.equal(lastList().searchParams.has("categories"), false);
    assert.ok(toggles().every(button => button.getAttribute("aria-pressed") === "false"));
    assert.equal(robotsMeta(), "index,follow");
    assert.equal(canonicalHref(), "https://artopia.ge/products/group/art");
  } finally { await cleanup(); }
});

test("unverified direct page stays indexable and alternatives cannot include unavailable rows", async () => {
  document.head.innerHTML = "";
  globalThis.fetch = async url => {
    if (url.includes("/products/full/")) return Response.json({ product: fixtureProduct({ quantity: 0, optimo_state: "unverified" }),
      related: [fixtureProduct({ id: 201, slug: "available", quantity: 2 }), fixtureProduct({ id: 202, slug: "empty", quantity: 0 }),
                fixtureProduct({ id: 203, slug: "inactive", quantity: 9, optimo_state: "inactive" }),
                fixtureProduct({ id: 204, slug: "hidden", quantity: 9, manually_hidden: true })] });
    throw Error(`Unexpected request ${url}`);
  };
  const cleanup = await render(storefront("/products/focus-2"));
  try {
    assert.equal(robotsMeta(), "index,follow");
    assert.equal(canonicalHref(), "https://artopia.ge/products/focus-2");
    assert.match(document.body.textContent, /ხელმისაწვდომობა მოწმდება/);
    assert.ok(hrefs().includes("/products/available"));
    assert.ok(!hrefs().includes("/products/empty"));
    assert.ok(!hrefs().includes("/products/inactive"));
    assert.ok(!hrefs().includes("/products/hidden"));
  } finally { await cleanup(); }
});

test("a decorated VITE_API_BASE (e.g. an emoji before the URL) still yields the real backend URL", async () => {
  const { cleanApiBase, DEFAULT_API_BASE } = await server.ssrLoadModule("/src/utils/apiBase.js");
  assert.equal(cleanApiBase("✅ https://api.example.test/"), "https://api.example.test");
  assert.equal(cleanApiBase("  https://api.example.test//  "), "https://api.example.test");
  assert.equal(cleanApiBase(""), DEFAULT_API_BASE);
  assert.equal(cleanApiBase(undefined), DEFAULT_API_BASE);
  assert.equal(cleanApiBase("✅"), DEFAULT_API_BASE);
});

test("catalogue landing leaves the all-category search to the navbar", async () => {
  document.head.innerHTML = ""; sessionStorage.clear(); localStorage.clear();
  globalThis.fetch = async url => {
    const parsed = new URL(url);
    if (parsed.pathname === "/categories/catalog") return Response.json({ featured_sections: [], main_categories: [{
      id: 1, slug: "art", name: "Art", image_url: null, product_count: 2, subcategories: [] }] });
    if (parsed.pathname === "/products/list") return Response.json({ items: [], total: 0 });
    throw Error(`Unexpected fixture request: ${url}`);
  };
  const cleanup = await render(storefront("/products"));
  try {
    await settle();
    assert.equal(document.querySelector('form[role="search"]'), null, "no second search under the navbar one");
    assert.ok(document.querySelector('a[href="/products/group/art"]'), "category cards still render");
  } finally { await cleanup(); }
});

test("admin product save: the button locks and shows progress until the server answers", async () => {
  const { default: AddProducts } = await server.ssrLoadModule("/src/admin/pages/addProduct/AddProducts.jsx");
  localStorage.setItem("ADMIN_TOKEN", "fixture");
  let release;
  const saves = [];
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || "GET";
    if (String(url).endsWith("/categories")) return Response.json([{ id: 1, name: "Fixture" }]);
    if (method === "GET" && String(url).endsWith("/products/9")) {
      return Response.json({ id: 9, name: "Focus", price: 41, quantity: 2, category_id: 1, image_url1: "https://res.cloudinary.com/x/image/upload/v1/a.png" });
    }
    if (method === "PUT" && String(url).endsWith("/products/9")) {
      saves.push(url);
      await new Promise(resolve => { release = resolve; });   // the server is still working
      return Response.json({ id: 9 });
    }
    return Response.json({});
  };
  const alerts = []; const oldAlert = window.alert; window.alert = (m) => alerts.push(m); globalThis.alert = window.alert;
  const cleanup = await render(React.createElement(MemoryRouter, { initialEntries: ["/admin/addProducts/9"], future },
    React.createElement(Routes, null,
      React.createElement(Route, { path: "/admin/addProducts/:id", element: React.createElement(AddProducts) }),
      React.createElement(Route, { path: "/admin/menu", element: React.createElement(LocationProbe) }))));
  try {
    await settle(60);
    const form = document.querySelector("form");
    const button = () => document.querySelector('form button[type="submit"]');
    assert.equal(button().disabled, false);
    await React.act(async () => { Simulate.submit(form); });
    await settle(30);
    assert.equal(button().disabled, true, "locked while saving");
    assert.match(button().textContent, /ინახება/);
    await React.act(async () => { Simulate.submit(form); });            // a second click does nothing
    await settle(30);
    assert.equal(saves.length, 1);
    await React.act(async () => { release(); });
    await settle(60);
    assert.ok(alerts.some(m => m.includes("განახლდა")));
    assert.equal(document.querySelector("[data-location]")?.textContent, "/admin/menu");
  } finally { window.alert = oldAlert; release?.(); await cleanup(); localStorage.clear(); }
});
