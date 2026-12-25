import { useState, useRef, useEffect } from "react";
import { Phone, PhoneCall } from "lucide-react";
import { API_BASE } from "../utils/apiBase";
import s from "./ShopAssistant.module.css";

// Keep the temporary phone handoff separate from the AI conversation.
export default function ChatContact({ lang, initialTopic = "", photo = false }) {
  const ka = lang === "ka";
  const [status, setStatus] = useState("idle");
  const [phone, setPhone] = useState("");
  const [topic, setTopic] = useState(initialTopic.slice(0, 600));
  const [error, setError] = useState("");
  const box = useRef(null);
  useEffect(() => {
    if (status !== "idle") box.current?.scrollIntoView?.({ block: "nearest" });
  }, [status, error]);
  const sending = status === "sending";

  async function submit(e) {
    e.preventDefault();
    if (sending || !phone.trim() || topic.trim().length < 3) return;
    setStatus("sending");
    setError("");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(`${API_BASE}/chat/callback`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ phone, topic: topic.trim(), consent: true }),
      });
      const data = await res.json();
      if (!res.ok || data.sent !== true) throw new Error(data.error || String(res.status));
      setPhone("");
      setTopic("");
      setStatus("sent");
    } catch (err) {
      setStatus("editing");
      if (err.message === "invalid_phone") setError(ka ? "შეამოწმე ნომერი, მაგალითად 5XX XX XX XX." : "Check your number, including the country code.");
      else if (/rate_limit|429/.test(err.message)) setError(ka ? "სცადე მოგვიანებით ან პირდაპირ დაგვირეკე." : "Try again later or call us directly.");
      else setError(ka ? "გაგზავნა ვერ დავადასტურე. გთხოვ, დაგვირეკე." : "I couldn't confirm delivery. Please call us.");
    } finally {
      clearTimeout(timer);
    }
  }

  return <div ref={box} className={s.contact}>
    <a href="tel:+995593204098"><Phone size={15}/>{ka ? "დაგვირეკე" : "Call us"} · 593 20 40 98</a>
    {status === "sent" ? <p role="status">{ka ? "მოთხოვნა გაიგზავნა. კონსულტანტი დაგირეკავს." : "Request sent. Our team will call you."}</p>
      : status === "idle" ? <button type="button" onClick={() => setStatus("editing")}>
        <PhoneCall size={15}/>{ka ? "დამირეკეთ" : "Request a call"}
      </button> : <form onSubmit={submit}>
        <label>{ka ? "შენი ნომერი" : "Phone number"}
          <input type="tel" autoComplete="tel" required maxLength={32} placeholder="5XX XX XX XX"
            value={phone} disabled={sending} onChange={e => setPhone(e.target.value)} />
        </label>
        <label>{ka ? "რა გადავამოწმოთ?" : "What should we check?"}
          <textarea rows={3} required minLength={3} maxLength={600} value={topic} disabled={sending}
            onChange={e => setTopic(e.target.value)} />
        </label>
        <small>{ka ? "ნომერი და კითხვა გადაეგზავნება არტოპიას კონსულტანტს." : "Your number and question go to the Artopia team."}
          {photo && (ka ? " ფოტო არ იგზავნება." : " The photo is not sent.")}</small>
        {error && <p role="alert">{error}</p>}
        <div>
          <button type="button" disabled={sending} onClick={() => { setStatus("idle"); setPhone(""); setError(""); }}>{ka ? "გაუქმება" : "Cancel"}</button>
          <button type="submit" disabled={sending || !phone.trim() || topic.trim().length < 3}>
            {sending ? "…" : ka ? "ზარის მოთხოვნა" : "Send request"}
          </button>
        </div>
      </form>}
  </div>;
}
