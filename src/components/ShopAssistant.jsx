import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronRight, List } from "lucide-react";
import { API_BASE } from "../utils/apiBase";
import s from "./ShopAssistant.module.css";

const labels = {
  ka: {
    hello: "გამარჯობა! რას ეძებ?",
    examples: ["აკვარელი დამწყებისთვის", "ფუნჯები 20 ₾-მდე", "რა ღირს მიტანა თბილისში?"],
    menu: "ხშირი კითხვები", newChat: "თავიდან", send: "გაგზავნა", pending: "პასუხს ვამზადებ…",
    hint: "მომწერე კითხვა…", count: "მარაგში", none: "ამოწურულია",
    privacy: "ჩატს ამუშავებს OpenAI. პირად მონაცემებს ნუ გააზიარებ.",
    busy: "მოთხოვნების ლიმიტი ამოიწურა. სცადე მოგვიანებით.",
    error: "პასუხი ვერ მივიღე. სცადე ხელახლა ან გახსენი ხშირი კითხვები.",
  },
  en: {
    hello: "Hi! What are you looking for?",
    examples: ["Watercolours for beginners", "Brushes under 20 GEL", "Delivery in Tbilisi"],
    menu: "FAQ", newChat: "Start over", send: "Send", pending: "Thinking…",
    hint: "Ask a question…", count: "In stock", none: "Sold out",
    privacy: "OpenAI processes messages. Please leave out personal details.",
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
  const input = useRef(null);
  const menu = faq || available === false;
  const log = useRef(null);
  const active = useRef(null);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (open && log.current) log.current.scrollTop = menu ? 0 : log.current.scrollHeight;
  }, [turns, pending, error, open, menu]);
  useEffect(() => {
    if (open && !menu && window.matchMedia?.("(pointer:fine)").matches) input.current?.focus();
  }, [open, menu]);

  async function ask(text) {
    const message = text.trim();
    if (!message || !available || active.current) return;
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
      const response = await fetch(`${API_BASE}/chat/message`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, lang, history }), signal: controller.signal,
      });
      if (!response.ok) throw Error(String(response.status));
      const data = await response.json();
      const reply = data.reply || answers[data.topic]?.[lang] || "";
      if (!Array.isArray(data.products) || (!reply && !data.products.length)) throw Error("invalid");
      setTurns((prev) => [...prev.slice(-19), { question: message, reply, products: data.products, total: data.total }]);
    } catch (err) {
      setError(err.message === "429" ? t.busy : t.error);
      setDraft(message);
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
          <button type="button" disabled={!!pending} onClick={() => {
            setTurns([]); setError(""); setDraft(""); setFaq(false);
          }}>{t.newChat}</button>
        )}
      </div>
      {menu ? (
        <div className={s.log} ref={log}>
          {available === false && <p className={s.reply}>{lang === "ka" ? "ჩატი დროებით მიუწვდომელია. შეგიძლია აქ ნახო პასუხები ან მოგვწერო info@artopia.ge-ზე." : "Chat is unavailable. Browse the answers below or email info@artopia.ge."}</p>}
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
        {!turns.length && !pending && !error && t.examples.map((q) => (
          <button type="button" className={s.example} key={q} disabled={!available} onClick={() => ask(q)}>
            {q}<ChevronRight size={15} />
          </button>
        ))}
        {turns.map(({ question, reply, products, total }, i) => (
          <div key={i} className={s.turn}>
            <p className={s.sent}>{question}</p>
            {reply && <p className={s.reply}>{reply}</p>}
            {Number.isFinite(total) && (
              <strong className={s.summary}>
                {lang === "ka" ? "ნაკრების ჯამი მიტანის გარეშე" : "Set total before delivery"} · {total.toFixed(2)} ₾
              </strong>
            )}
            {products.map((p) => (
              <a key={p.id} className={s.product} href={`/products/${encodeURIComponent(p.slug)}`}
                target="_blank" rel="noopener noreferrer">
                <strong>{p.name}</strong>
                <span>{p.price.toFixed(2)} ₾</span>
                <small>{p.quantity > 0 ? `${t.count} · ${p.quantity}` : t.none}</small>
              </a>
            ))}
          </div>
        ))}
        {pending && <><p className={s.sent}>{pending}</p><p className={s.reply}>{t.pending}</p></>}
        {error && <p role="alert" className={s.reply}>{error}</p>}
      </div>
      <form className={s.form} onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
        <input ref={input} aria-label={t.hint} placeholder={t.hint} maxLength={600} autoComplete="off"
          value={draft} readOnly={!!pending} onChange={(e) => setDraft(e.target.value)} />
        <button type="submit" aria-label={t.send} disabled={!available || !!pending || !draft.trim()}>
          <ArrowUp size={20} />
        </button>
      </form>
      <small className={s.privacy}>{t.privacy}</small>
      </>}
    </div>
  );
}
