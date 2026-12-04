import { staffToken } from "../utils/adminToken.js";

const BASE = "https://artopia-backend-2024-54872c79acdd.herokuapp.com";

/* =========================================================
   Auth helpers
   ========================================================= */
// ტოკენი = შესვლისას სერვერის მიერ გაცემული JWT. build-ში ჩაშენებული „ტოკენი" არ არსებობს.
// ერთადერთი წყარო: staffToken() (src/utils/staffSession.js) კითხულობს sessionStorage-საც და localStorage-საც.
// გვერდებმა ტოკენი storage-დან პირდაპირ არ უნდა წაიკითხონ — იხ. tests/admin-token.test.mjs
const getAdminToken = () => (typeof window !== "undefined" ? staffToken() : "");

// ადმინის JWT ყველა ადმინისტრაციულ მოთხოვნაზე — სერვერი write მარშრუტებს მის გარეშე უარყოფს
export const authHeaders = (extra = {}) => {
  const token = (getAdminToken() || "").trim();
  return token
    ? { "Authorization": `Bearer ${token}`, ...extra }
    : { ...extra };
};

/* =========================================================
   Generic fetch helpers
   ========================================================= */
async function jfetch(url, init = {}) {
  const isFormData =
    typeof FormData !== "undefined" && init?.body instanceof FormData;

  const headers = isFormData
    ? authHeaders(init.headers || {})
    : {
        "Content-Type": "application/json",
        ...authHeaders(init.headers || {}),
      };

  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers,
  });

  if (!res.ok) {
    let detail = "";
    try {
      detail = await res.text();
    } catch {
      // ignore
    }
    throw new Error(
      `${res.status} ${res.statusText}${detail ? ` — ${detail}` : ""}`
    );
  }

  try {
    return await res.json();
  } catch {
    return {};
  }
}

async function ffetch(url, formData, method = "POST") {
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: authHeaders(),
    body: formData,
  });

  if (!res.ok) {
    let detail = "";
    try {
      detail = await res.text();
    } catch {
      // ignore
    }
    throw new Error(
      `${res.status} ${res.statusText}${detail ? ` — ${detail}` : ""}`
    );
  }

  try {
    return await res.json();
  } catch {
    return {};
  }
}

/* =========================================================
   ფოტოს ატვირთვა (Cloudinary — მხოლოდ backend-ის გავლით)
   ========================================================= */
// ადრე ადმინის გვერდები Cloudinary-ში პირდაპირ ტვირთავდნენ unsigned preset-ით, რომლის სახელიც
// საჯარო კოდში იყო — ანუ ატვირთვა ნებისმიერს შეეძლო. ახლა ფაილი backend-ზე მიდის ადმინის ტოკენით
// (POST /admin/uploads/image), backend ამოწმებს, რომ ის ნამდვილი სურათია, და თვითონ ტვირთავს.
// XMLHttpRequest (და არა fetch): ატვირთვის პროცენტი ღილაკზე ჩანს. kind: "product" | "blog" | "home".
//
// სერვერი (app/abuse_protection.py) ერთდროულად მხოლოდ 3 ფაილის ატვირთვას იღებს და მეტზე 429-ს
// („დაკავებულია") აბრუნებს. ამიტომ ატვირთვები რიგში დგას — ერთდროულად მაქსიმუმ 2 — და 429-ზე
// მოკლე პაუზის შემდეგ თავიდან იცდება. პროდუქტზე 6 ფოტოს ერთად არჩევაც უპრობლემოდ აიტვირთება.
const UPLOAD_CONCURRENCY = 2;
const UPLOAD_RETRIES = 3;
let activeUploads = 0;
const waitingUploads = [];

function withUploadSlot(task) {
  return new Promise((resolve, reject) => {
    const run = () => {
      activeUploads += 1;
      task().then(resolve, reject).finally(() => {
        activeUploads -= 1;
        waitingUploads.shift()?.();
      });
    };
    if (activeUploads < UPLOAD_CONCURRENCY) run();
    else waitingUploads.push(run);
  });
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sendUpload(file, kind, onProgress) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", kind);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE}/admin/uploads/image`);
    const auth = authHeaders();
    if (auth.Authorization) xhr.setRequestHeader("Authorization", auth.Authorization);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(event.loaded, event.total);
    };
    xhr.onload = () => {
      let body = {};
      try { body = JSON.parse(xhr.responseText || "{}"); } catch { body = {}; }
      if (xhr.status === 401) {
        // ვადაგასული/არასწორი ტოკენი — იგივე ქცევა, რაც სხვა ადმინის გვერდებზე: ხელახალი შესვლა
        ["ADMIN_TOKEN", "ADMIN_ROLE"].forEach((key) => {
          try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch { /* ignore */ }
        });
        window.location.href = "/admin/login";
        return reject(new Error("სესიას ვადა გაუვიდა — შედით ხელახლა"));
      }
      if (xhr.status === 429) {
        const seconds = Number(xhr.getResponseHeader("Retry-After")) || 3;
        const busy = new Error("სერვერი დაკავებულია — სცადეთ ცოტა ხანში");
        busy.retryAfterMs = Math.min(Math.max(seconds, 1), 10) * 1000;
        return reject(busy);
      }
      if (xhr.status < 200 || xhr.status >= 300 || !body.secure_url) {
        return reject(new Error(body.message || "ფოტოს ატვირთვა ვერ მოხერხდა"));
      }
      resolve(body.secure_url);
    };
    xhr.onerror = () => reject(new Error("ფოტოს ატვირთვა ვერ მოხერხდა — შეამოწმეთ ინტერნეტი"));
    xhr.send(fd);
  });
}

export function uploadAdminImage(file, { kind = "product", onProgress } = {}) {
  if (!file) return Promise.resolve(null);
  return withUploadSlot(async () => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await sendUpload(file, kind, onProgress);
      } catch (error) {
        if (!error.retryAfterMs || attempt >= UPLOAD_RETRIES) throw error;
        await pause(error.retryAfterMs);
      }
    }
  });
}

/* =========================================================
   Generic JSON helper
   ========================================================= */
export const apiJson = (path, init) => {
  const url = /^https?:\/\//i.test(path)
    ? path
    : `${BASE}${path.startsWith("/") ? path : `/${path}`}`;
  return jfetch(url, init);
};

/* =========================================================
   Public API
   ========================================================= */

export const getProducts = ({ limit, offset } = {}) => {
  const qs = new URLSearchParams();

  if (limit != null) qs.set("limit", String(limit));
  if (offset != null) qs.set("offset", String(offset));

  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return jfetch(`${BASE}/products/admin${suffix}`);
};

export const getProduct = (id) => jfetch(`${BASE}/products/${id}`);

export const getCategories = () => jfetch(`${BASE}/categories`);

export const getCategoryManagement = () => jfetch(`${BASE}/categories/admin`);
export const createMainCategory = (payload) =>
  jfetch(`${BASE}/categories/main`, { method: "POST", body: JSON.stringify(payload) });
export const updateMainCategory = (id, payload) => {
  if (payload instanceof FormData) return ffetch(`${BASE}/categories/main/${id}`, payload, "PUT");
  return jfetch(`${BASE}/categories/main/${id}`, { method: "PUT", body: JSON.stringify(payload) });
};
export const updateSubcategory = (id, payload) =>
  jfetch(`${BASE}/categories/${id}`, { method: "PUT", body: JSON.stringify(payload) });

/* თუ ეს endpoint შენთან ნამდვილად public-ად ასე მუშაობს, დატოვე ეს ვერსია */
export const getHomepageImages = () => jfetch(`${BASE}/home-images/public`);

/* =========================================================
   Admin: Products CRUD
   ========================================================= */

export const createProduct = (formData) =>
  ffetch(`${BASE}/products`, formData, "POST");

export const updateProduct = (id, formData) =>
  ffetch(`${BASE}/products/${id}`, formData, "PUT");

/* ძველი სახელებიც დავტოვე რომ import-ები არ გაგიტყდეს */
export const createProductForm = createProduct;
export const updateProductForm = updateProduct;

/* =========================================================
   Delete single product image
   ========================================================= */

export async function deleteProductImage(productId, imageFieldOrOptions) {
  const options =
    typeof imageFieldOrOptions === "string"
      ? { field: imageFieldOrOptions }
      : imageFieldOrOptions || {};

  const { field, url } = options;

  const res = await fetch(`${BASE}/products/${productId}/delete_image`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify({
      image_field: field,
      url,
    }),
  });

  if (!res.ok) {
    let detail = "";
    try {
      detail = await res.text();
    } catch {
      // ignore
    }
    throw new Error(
      `deleteProductImage ${res.status} ${res.statusText}${
        detail ? ` — ${detail}` : ""
      }`
    );
  }

  try {
    return await res.json();
  } catch {
    return {};
  }
}
/* =========================================================
   Sync Helper
   ========================================================= */
// dryRun returns a complete preview; sync never physically deletes Product rows.
export const syncOptimo = (options = {}) => {
  return jfetch(`${BASE}/api/optimo/sync`, {
    method: "POST",
    body: JSON.stringify({ dry_run: options.dryRun === true }),
  });
};
export const getOptimoStatus = () => jfetch(`${BASE}/api/optimo/status`);

/* =========================================================
   Bearer auth helper (support + admin endpoints that need Bearer)
   ========================================================= */
const bearerHeaders = (extra = {}) => {
  const token = (getAdminToken() || "").trim();
  return token
    ? { "Authorization": `Bearer ${token}`, ...extra }
    : { ...extra };
};

/* =========================================================
   Support — products search
   ========================================================= */
export const getSupportProducts = ({ search, category, page, limit } = {}) => {
  const qs = new URLSearchParams();
  if (search) qs.set("search", search);
  if (category && category !== "ყველა") qs.set("category", category);
  if (page) qs.set("page", String(page));
  if (limit) qs.set("limit", String(limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return fetch(`${BASE}/support/products${suffix}`, {
    headers: bearerHeaders(),
  }).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || `${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  });
};

export const getSupportCategories = () => jfetch(`${BASE}/products/categories`);

/* =========================================================
   Support — restock list
   ========================================================= */
export const getSupportRestock = () =>
  fetch(`${BASE}/support/restock`, { headers: bearerHeaders() })
    .then(r => r.json().catch(() => ({ items: [] })));

export const addToRestock = (product_id) =>
  fetch(`${BASE}/support/restock`, {
    method: "POST",
    headers: bearerHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ product_id }),
  }).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || `${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  });

export const removeFromRestock = (restock_item_id) =>
  fetch(`${BASE}/support/restock/${restock_item_id}`, {
    method: "DELETE",
    headers: bearerHeaders(),
  }).then(r => r.json().catch(() => ({})));

/* =========================================================
   Admin — restock list (grouped) + mark-brought
   ========================================================= */
export const getAdminRestock = () =>
  fetch(`${BASE}/admin/restock`, { headers: bearerHeaders() })
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.message || `${res.status}`);
        err.status = res.status;
        throw err;
      }
      return data;
    });

export const markRestockBrought = (ids) =>
  fetch(`${BASE}/admin/restock/mark-brought`, {
    method: "POST",
    headers: bearerHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ ids }),
  }).then(r => r.json().catch(() => ({})));

export const exportRestockBySupplier = async (supplier) => {
  const token = (getAdminToken() || "").trim();
  const url = `${BASE}/admin/restock/export?supplier=${encodeURIComponent(supplier)}`;
  const res = await fetch(url, {
    headers: { "Authorization": `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`${res.status}`);
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `mosatanebi_${supplier}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
};

/* =========================================================
   Excel upload
   ========================================================= */
export const uploadStockExcel = (file) => {
  const token = getAdminToken();
  const fd = new FormData();
  fd.append("file", file);
  return fetch(`${BASE}/admin/upload-stock-excel`, {
    method: "POST",
    credentials: "include",
    headers: { "Authorization": `Bearer ${token}` },
    body: fd,
  }).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || `${res.status}`);
      err.data = data;
      err.status = res.status;
      throw err;
    }
    return data;
  });
};

export const exportFilteredProducts = async (productIds, filterLabel = "") => {
  const token = (getAdminToken() || "").trim();
  const res = await fetch(`${BASE}/admin/products/export`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "Authorization": `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ product_ids: productIds, filter_label: filterLabel }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || data.error || `${res.status}`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const utf8Name = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plainName = disposition.match(/filename="?([^";]+)"?/i)?.[1];
  const filename = utf8Name ? decodeURIComponent(utf8Name) : (plainName || "products.xlsx");
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};
