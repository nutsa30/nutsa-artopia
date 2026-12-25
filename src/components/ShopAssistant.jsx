import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronRight, List, ImagePlus, X } from "lucide-react";
import { API_BASE } from "../utils/apiBase";
import ChatContact from "./ChatContact";
import { preparePhoto, ChatPhoto } from "./ChatPhoto";
import { cld, IMG } from "../utils/cloudinary";
import s from "./ShopAssistant.module.css";

const labels = {
  ka: {
    hello: "გამარჯობა! რას ეძებ?",
    examples: ["აკვარელი დამწყებისთვის", "ფუნჯები 20 ₾-მდე", "რა ღირს მიტანა თბილისში?"],
    menu: "ხშირი კითხვები", newChat: "თავიდან", send: "გაგზავნა", pending: "პასუხს ვამზადებ…",
    hint: "მომწერე კითხვა…", count: "მარაგში", none: "ამოწურულია",
    attach: "ფოტოს დამატება", remove: "ფოტოს წაშლა", photo: "ფოტო",
    photoQuestion: "ეს ან მსგავსი გაქვთ?", invalid: "გამოიყენე JPG, PNG ან WebP ფოტო 12 მბ-მდე.",
    busy: "მოთხოვნების ლიმიტი ამოიწურა. სცადე მოგვიანებით.",
    error: "პასუხი ვერ მივიღე. სცადე ხელახლა ან გახსენი ხშირი კითხვები.",
  },
  en: {
    hello: "Hi! What are you looking for?",
    examples: ["Watercolours for beginners", "Brushes under 20 GEL", "Delivery in Tbilisi"],
    menu: "FAQ", newChat: "Start over", send: "Send", pending: "Thinking…",
    hint: "Ask a question…", count: "In stock", none: "Sold out",
    attach: "Attach photo", remove: "Remove photo", photo: "Photo",
    photoQuestion: "Do you have this or something similar?", invalid: "Choose a JPG, PNG or WebP photo up to 12 MB.",
    busy: "Message limit reached. Please try later.",
    error: "Unable to get a reply. Try again or open the FAQ.",
  },
};

export default function ShopAssistant({ lang, answers, topics, available, open }) {
  const t = labels[lang];
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [faq, setFaq] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const picker = useRef(null);
  const input = useRef(null);
  const menu = faq || available === false;
  const log = useRef(null);
  const active = useRef(null);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!open || !log.current) return;
    const list = log.current;
    const scroll = () => { list.scrollTop = menu ? 0 : list.scrollHeight; };
    scroll();
    const frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [turns, pending, error, open, menu]);
  useEffect(() => {
    if (open && !menu && window.matchMedia?.("(pointer:fine)").matches) input.current?.focus();
  }, [open, menu]);

  async function choose(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || active.current) return;
    setPreparing(true);
    setError("");
    try { setPhoto(await preparePhoto(file)); }
    catch { setError(t.invalid); }
    finally { setPreparing(false); }
  }

  async function ask(text) {
    const message = text.trim() || (photo ? t.photoQuestion : "");
    if (!message || preparing || !available || active.current) return;
    const history = turns.slice(-3).map(({ question, reply, products }) => ({
      question, reply: [...products.map((p) => p.name), reply].join(" ").slice(0, 600),
    }));
    const controller = new AbortController();
    active.current = controller;
    const timer = setTimeout(() => controller.abort(), 25000);
    setPending(message);
    setDraft("");
    setError("");
    try {
      const dataJson = JSON.stringify({ message, lang, history });
      const options = { method: "POST", signal: controller.signal };
      if (photo) {
        options.body = new FormData();
        options.body.append("data", dataJson);
        options.body.append("image", photo, "attachment");
      } else {
        options.headers = { "Content-Type": "application/json" };
        options.body = dataJson;
      }
      const response = await fetch(`${API_BASE}/chat/message`, options);
      if (!response.ok) throw Error(String(response.status));
      const data = await response.json();
      const reply = data.reply || answers[data.topic]?.[lang] || "";
      if (!Array.isArray(data.products) || (!reply && !data.products.length)) throw Error("invalid");
      setTurns((prev) => [...prev.slice(-19), { question: message, reply, products: data.products,
        total: data.total, photo, help: data.needs_staff || data.topic === "contact" }]);
      setPhoto(null);
    } catch (err) {
      setError(err.message === "429" ? t.busy : photo && ["400","413"].includes(err.message) ? t.invalid : t.error);
      setDraft(text);
    } finally {
      clearTimeout(timer);
      active.current = null;
      setPending("");
    }
  }

  return (
    <div className={s.panel} lang={lang}>
      <div className={s.nav}>
        {available === false ? <span>{t.menu}</span> : (
          <button type="button" onClick={() => setFaq(!faq)}><List size={15} />
            {faq ? (lang === "ka" ? "ჩატში დაბრუნება" : "Back to chat") : t.menu}
          </button>
        )}
        {turns.length > 0 && (
          <button type="button" disabled={!!pending || preparing} onClick={() => {
            setTurns([]); setError(""); setDraft(""); setFaq(false); setPhoto(null);
          }}>{t.newChat}</button>
        )}
      </div>
      {menu ? (
        <div className={s.log} ref={log}>
          {available === false && <p className={s.reply}>{lang === "ka" ? "ჩატი დროებით მიუწვდომელია. დაგვირეკე ნომერზე 593 20 40 98." : "Chat is unavailable. Call +995 593 20 40 98."}</p>}
          {available && <ChatContact lang={lang} />}
          {topics.map(({ id, label }) => (
            <details key={id} className={s.topic}>
              <summary>{label}</summary>
              <p>{answers[id][lang]}</p>
            </details>
          ))}
        </div>
      ) : <>
      <div className={s.log} role="log" aria-live="polite" ref={log}>
        <p className={s.reply}>{t.hello}</p>
        {!turns.length && !photo && !preparing && !pending && !error && t.examples.map((q) => (
          <button type="button" className={s.example} key={q} disabled={!available} onClick={() => ask(q)}>
            {q}<ChevronRight size={15} />
          </button>
        ))}
        {turns.map(({ question, reply, products, total, photo: attached, help }, i) => (
          <div key={i} className={s.turn}>
            <p className={s.sent}>{attached && <ChatPhoto file={attached} alt={t.photo} />}{question}</p>
            {reply && <p className={s.reply}>{reply}</p>}
            {Number.isFinite(total) && (
              <strong className={s.summary}>
                {lang === "ka" ? "ნაკრების ჯამი მიტანის გარეშე" : "Set total before delivery"} · {total.toFixed(2)} ₾
              </strong>
            )}
            {products.map((p) => (
              <a key={p.id} className={s.product} href={`/products/${encodeURIComponent(p.slug)}`}
                target="_blank" rel="noopener noreferrer">
                {p.image && <img src={cld(p.image, { w: IMG.THUMB })} loading="lazy" width="72" height="72" alt=""
                  onError={e => { e.currentTarget.hidden = true; }} />}
                <strong>{p.name}</strong>
                <span>{p.price.toFixed(2)} ₾</span>
                <small>{p.quantity > 0 ? `${t.count} · ${p.quantity}` : t.none}</small>
              </a>
            ))}
            {help && <ChatContact lang={lang} photo={!!attached} initialTopic={[
              question.replace(/(?:\+?995[ ()-]*)?5(?:[ ()-]*[0-9]){8}/g, "").trim(),
              ...products.slice(0, 2).map(p => p.name),
            ].filter(Boolean).join(" — ")} />}
          </div>
        ))}
        {pending && <><p className={s.sent}>{pending}</p><p className={s.reply}>{t.pending}</p></>}
        {error && <p role="alert" className={s.reply}>{error}</p>}
        {error && error !== t.invalid && <ChatContact lang={lang} initialTopic={draft} photo={!!photo} />}
      </div>
      {(preparing || photo) && <div className={s.attachment}>
        {photo && <ChatPhoto file={photo} alt={t.photo} />}
        <span>{preparing ? "…" : t.photo}</span>
        {!pending && !preparing && <button type="button" aria-label={t.remove} onClick={() => { setPhoto(null); setError(""); }}><X size={17} /></button>}
      </div>}
      <form className={s.form} onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
        <button type="button" className={s.attach} title={t.attach} aria-label={t.attach}
          disabled={!!pending || preparing} onClick={() => picker.current?.click()}><ImagePlus size={22}/></button>
        <input ref={input} aria-label={t.hint} placeholder={t.hint} maxLength={600} autoComplete="off"
          value={draft} readOnly={!!pending} onChange={(e) => setDraft(e.target.value)} />
        <input type="file" accept="image/jpeg,image/png,image/webp" ref={picker} hidden onChange={choose} />
        <button type="submit" aria-label={t.send} disabled={!available || !!pending || preparing || (!photo && !draft.trim())}>
          <ArrowUp size={20} />
        </button>
      </form>
      </>}
    </div>
  );
}
