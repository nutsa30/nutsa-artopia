import React, { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./PromoCodes.module.css";
import { Plus, Trash2, Ticket, RefreshCw, Info } from "lucide-react";
import { authHeaders } from "../../api";

const API_BASE = "https://artopia-backend-2024-54872c79acdd.herokuapp.com";
// ტოკენი localStorage-შიც შეიძლება იყოს („დამიმახსოვრე") და sessionStorage-შიც — authHeaders ორივეს კითხულობს
const getAuthHeaders = (extra = {}) => authHeaders(extra);

// 401 = შესვლის ვადა გავიდა ან ტოკენი არასწორია → ვასუფთავებთ და შესვლის გვერდზე ვაბრუნებთ
const SESSION_EXPIRED = "სესიას ვადა გაუვიდა — გთხოვთ, თავიდან შეხვიდეთ";
const handleUnauthorized = (res) => {
  if (res.status !== 401) return false;
  ["ADMIN_TOKEN", "ADMIN_ROLE"].forEach((k) => { localStorage.removeItem(k); sessionStorage.removeItem(k); });
  setTimeout(() => { window.location.href = "/admin/login"; }, 1500);
  return true;
};
const CREATE_ERRORS = {
  "coupon exists": "ასეთი კოდი უკვე არსებობს",
  "percent must be 1-100": "ფასდაკლება უნდა იყოს 1-დან 100-მდე",
  "code and percent required": "შეავსეთ კოდი და ფასდაკლება",
};
const normalizeCoupon = (row = {}) => ({ id: row.id, code: String(row.code || "").toUpperCase(),
  percent: Number(row.percent ?? 0), is_active: !!row.is_active, usage_count: Number(row.usage_count ?? 0) });

const PromoCodes = () => {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [code, setCode] = useState("");
  const [percent, setPercent] = useState("");
  const [isActive, setIsActive] = useState(true);

  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch(`${API_BASE}/promo-codes?per_page=100`, {
        method: "GET",
        headers: getAuthHeaders(),
      });
      if (handleUnauthorized(res)) throw new Error(SESSION_EXPIRED);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error("კოდების წამოღება ვერ მოხერხდა");
      setList(Array.isArray(data.items) ? data.items.map(normalizeCoupon) : []);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCoupons();
  }, [fetchCoupons]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setMsg(""); setErr("");
    try {
      const res = await fetch(`${API_BASE}/promo-codes`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          percent: Number(percent),
          is_active: isActive,
          // ბექს ვაწვდით დეფოლტ მნიშვნელობებს, რომ ვალიდაციამ არ გაჭედოს
          min_subtotal: 0,
          usage_limit: null, 
        }),
      });
      if (handleUnauthorized(res)) throw new Error(SESSION_EXPIRED);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(CREATE_ERRORS[data?.message] || "შექმნა ვერ მოხერხდა");
      }
      setMsg("პრომოკოდი წარმატებით დაემატა");
      setCode(""); setPercent("");
      fetchCoupons();
    } catch (e) {
      setErr(e.message);
    }
  };

  const remove = async (id) => {
    if (!window.confirm("ნამდვილად გსურთ წაშლა?")) return;
    try {
      const res = await fetch(`${API_BASE}/promo-codes/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      if (handleUnauthorized(res)) throw new Error(SESSION_EXPIRED);
      if (!res.ok) throw new Error("წაშლა ვერ მოხერხდა");
      setList(prev => prev.filter(item => item.id !== id));
      setMsg("წაიშალა");
    } catch (e) {
      setErr(e.message);
    }
  };

  const sorted = useMemo(() => [...list].sort((a, b) => b.id - a.id), [list]);

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <div className={styles.titleArea}>
          <Ticket size={28} className={styles.titleIcon} />
          <h2>პრომოკოდების მართვა</h2>
        </div>
        <button onClick={fetchCoupons} className={styles.refreshBtn}>
          <RefreshCw size={18} className={loading ? styles.spin : ""} />
        </button>
      </div>

      {msg && <div className={styles.alertSuccess}>{msg}</div>}
      {err && <div className={styles.alertError}>{err}</div>}

      <div className={styles.ruleNote}>
        <Info size={18} />
        <span>
          <strong>წესი:</strong> პრომო კოდი <u>არ ვრცელდება</u> იმ პროდუქტებზე,
          რომლებსაც უკვე აქვთ ფასდაკლება — მათზე მოქმედებს მხოლოდ საკუთარი
          ფასდაკლება. კოდი მუშაობს მხოლოდ სრულფასიან პროდუქტებზე, და პროცენტიც
          სწორედ მათ ჯამს აკლდება.
        </span>
      </div>

      <div className={styles.createCard}>
        <h3>ახალი კოდის დამატება</h3>
        <form onSubmit={handleCreate} className={styles.createForm}>
          <input 
            placeholder="კოდი (მაგ: SALE20)" 
            value={code} 
            onChange={e => setCode(e.target.value)} 
            required 
          />
          <input 
            type="number" 
            placeholder="ფასდაკლება %" 
            value={percent} 
            onChange={e => setPercent(e.target.value)} 
            required 
          />
          <label className={styles.checkboxLabel}>
            <input 
              type="checkbox" 
              checked={isActive} 
              onChange={e => setIsActive(e.target.checked)} 
            />
            აქტიური
          </label>
          <button type="submit" className={styles.addBtn}><Plus size={18} /> დამატება</button>
        </form>
      </div>

      <div className={styles.tableCard}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>ID</th>
              <th>კოდი</th>
              <th>ფასდაკლება</th>
              <th>სტატუსი</th>
              <th>გამოყენებულია</th>
              <th>ქმედება</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" className={styles.empty}>იტვირთება...</td></tr>
            ) : sorted.length === 0 ? (
              <tr><td colSpan="6" className={styles.empty}>კოდები არ მოიძებნა</td></tr>
            ) : sorted.map(row => (
              <tr key={row.id}>
                <td>#{row.id}</td>
                <td className={styles.codeCell}>{row.code}</td>
                <td>{row.percent}%</td>
                <td>
                  <span className={row.is_active ? styles.badgeActive : styles.badgeInactive}>
                    {row.is_active ? "აქტიური" : "პასიური"}
                  </span>
                </td>
                <td>{row.usage_count}-ჯერ</td>
                <td className={styles.actions}>
                  <button onClick={() => remove(row.id)} className={styles.deleteBtn}>
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PromoCodes;
