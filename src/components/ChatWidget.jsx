import "./ChatWidget.css";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { API_BASE } from "../utils/apiBase";
import ShopAssistant from "./ShopAssistant";

const DATA = {
  menu: {
    ka: [
      { id: "tbilisi_delivery", label: "მიწოდება თბილისში" },
      { id: "regions_delivery", label: "მიწოდება რეგიონში" },
      { id: "pickup", label: "ადგილზე აღება" },
      { id: "address", label: "მაღაზიის მისამართი" },
      { id: "hours", label: "მაღაზიის სამუშაო საათები" },
      { id: "exchange", label: "გაცვლა/დაბრუნება" },
      { id: "engraving", label: "გრავირება" },
      { id: "contact", label: "კონტაქტი" },
    ],
    en: [
      { id: "tbilisi_delivery", label: "Delivery in Tbilisi" },
      { id: "regions_delivery", label: "Delivery in the Region" },
      { id: "pickup", label: "Pickup at Artopia" },
      { id: "address", label: "Address" },
      { id: "hours", label: "Working hours" },
      { id: "exchange", label: "Exchange/Returns" },
      { id: "engraving", label: "Engraving" },
      { id: "contact", label: "Contact" },
    ],
  },

  answers: {
    tbilisi_delivery: {
      ka: "თბილისში კურიერული მიწოდება 6₾ ღირს, 50₾ და მეტი ღირებულების შეკვეთაზე უფასოა. თბილისის გარეუბნებში მიწოდება 8₾ ღირს, 70₾-დან უფასოა. მიტანის ვადაა 1-3 სამუშაო დღე. კურიერზე გადახდა ხდება მხოლოდ ბარათით, წინასწარ საიტიდან.\n\nშეკვეთის მინიმალური თანხა განსაზღვრული არ არის.\n\nასევე შეგიძლიათ ადგილზე აღება მაღაზიიდან, უფასოდ.",
      en: "Courier delivery in Tbilisi costs 6₾, free for orders of 50₾ or more. In Tbilisi suburbs it costs 8₾, free from 70₾. Delivery takes 1-3 business days. Courier orders are paid by card online only, in advance.\n\nThere is no minimum order amount.\n\nYou can also pick up your order from the store for free.",
    },

    regions_delivery: {
      ka: "რეგიონში კურიერული მიწოდება ქალაქში/დაბაში 8₾ ღირს, სოფელში — 13₾. 70₾ და მეტი ღირებულების შეკვეთაზე მიწოდება უფასოა. მიტანის ვადაა 2-4 სამუშაო დღე. კურიერზე გადახდა ხდება მხოლოდ ბარათით, წინასწარ საიტიდან.\n\nშეკვეთის მინიმალური თანხა განსაზღვრული არ არის.",
      en: "Courier delivery to regions costs 8₾ to a town and 13₾ to a village. Orders of 70₾ or more get free delivery. Delivery takes 2-4 business days. Courier orders are paid by card online only, in advance.\n\nThere is no minimum order amount.",
    },

    pickup: {
      ka: "შეკვეთის ადგილზე აღება შესაძლებელია არტოპიაში, უფასოდ. 18:00 საათამდე გაკეთებული შეკვეთა მზად იქნება დღესვე, 20:30 საათამდე — მოგვიანებით გაკეთებული კი მომდევნო სამუშაო დღეს. გადახდა ხდება წინასწარ, ბარათით საიტიდან. შეკვეთა მაღაზიაში შეინახება 3 დღით.",
      en: "You can collect your order from the store for free. Orders placed before 18:00 are ready the same day by 20:30 — later orders are ready the next business day. Payment is made by card online in advance. We keep your order at the store for 3 days.",
    },

    address: {
      ka: "ჩვენი მისამართია: თბილისი, სიმონ ჩიქოვანის ქ. 45 (ავერსის აფთიაქის გვერდით), მეტრო „ტექნიკურიდან“ ~10 წუთი.",
      en: "Our address is: Tbilisi, 45 Simon Chiqovani St. (next to Aversi pharmacy), ~10 minutes from Technical University metro.",
    },

    hours: {
      ka: "მაღაზიის სამუშაო საათებია: ყოველდღე 11:30–20:30.",
      en: "Artopia working hours: everyday 11:30–20:30.",
    },

    exchange: {
      ka: "არტოპიას წესებით, გაუხსნელი, გამოუყენებელი და დაუზიანებელი ნივთის გაცვლა ან დაბრუნება შესაძლებელია მიღებიდან 2 კალენდარულ დღეში. ინდივიდუალური წარწერით ან ფოტოთი გრავირებულ ნივთზე ეს შესაძლებელია მხოლოდ ქარხნული წუნის შემთხვევაში. დაგვიკავშირდი ელფოსტით ან ტელეფონით.",
      en: "Under Artopia’s policy, unused, unopened and undamaged items may be exchanged or returned within 2 calendar days of receipt. Personalised engravings are only eligible for a manufacturing defect. Please contact us by email or phone.",
    },

    engraving: {
      ka: "ლაზერული გრავირება: გრავირებული კალმები (16–32₾) და ხის ან ტყავის ბრელოკები წარწერით ან ფოტოთი — 13₾ ერთ მხარეს, 20₾ ორივე მხარეს. შეკვეთა საიტზე, 3D პრევიუთი: artopia.ge/engraving\n\nდამზადება 2-3 სამუშაო დღე — აღებაც და კურიერიც ამ ვადის შემდეგ. გადახდა მხოლოდ ბარათით, წინასწარ.\n\nგრავირება თქვენს ნივთზე — 10₾: დაგვირეკეთ, მოგვწერეთ ან მობრძანდით მაღაზიაში.",
      en: "Laser engraving: engraved pens (16–32₾) and wooden or leather keychains with text or a photo — 13₾ one side, 20₾ both sides. Order online with a 3D preview: artopia.ge/engraving\n\nProduction takes 2-3 business days — pickup and courier happen after that. Card payment only, in advance.\n\nEngraving on your own item — 10₾: call us, message us or visit the store.",
    },

    contact: {
      ka: "ელ-ფოსტა: info@artopia.ge\nმობილურის ნომერი: +995 593 20 40 98\nმობილურის ნომერი (სარეზერვო): +995 505 05 16 16",
      en: "Mail: info@artopia.ge\nMobile number: +995 593 20 40 98\nMobile number (Backup): +995 505 05 16 16",
    },
  },
};

export default function ChatWidget({ siteLang = "ka", preview = false }) {
  const [open, setOpen] = useState(preview);
  const [used, setUsed] = useState(preview);
  const [lang, setLang] = useState(siteLang === "en" ? "en" : "ka");
  const [available, setAvailable] = useState(null);
  const launcher = useRef(null);
  const isAdmin = typeof window !== "undefined" && /^\/admin\b/.test(window.location.pathname);

  useEffect(() => {
    if (!open || isAdmin) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    let current = true;
    fetch(`${API_BASE}/chat/status`, { signal: controller.signal, cache: "no-store" })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (current) setAvailable(data?.enabled === true); })
      .catch(() => { if (current) setAvailable(false); })
      .finally(() => clearTimeout(timer));
    return () => {
      current = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, isAdmin]);

  if (isAdmin) return null;
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  };

  return (
    <>
      {!open && (
        <button type="button" ref={launcher} aria-label={lang === "en" ? "Chat with Artopia AI" : "ჰკითხე არტოპიას AI კონსულტანტს"}
          onClick={() => { setUsed(true); setOpen(true); }} className="chat-button">
          <span className="chat-text" aria-hidden="true">
            {Array.from("ARTOPIA AI · ARTOPIA AI · ").map((l, i) => (
              <span key={i} style={{ "--index": i }}>{l}</span>
            ))}
          </span>
          <span className="chat-circle"><img src="/Logo.webp" className="chat-logo" alt="" width="40" height="40" /></span>
        </button>
      )}
      {used && (
        <section className="chat-box chat-box-ai" aria-label="Artopia AI" hidden={!open} lang={lang}
          onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
          <div className="chat-header">
            <span>Artopia AI</span>
            <button type="button" className="chat-lang" onClick={() => setLang(lang === "ka" ? "en" : "ka")}>
              {lang === "ka" ? "English" : "ქართული"}
            </button>
            <button type="button" className="close-btn" onClick={close} aria-label={lang === "en" ? "Close" : "დახურვა"}>
              <X size={19} />
            </button>
          </div>
          <ShopAssistant lang={lang} answers={DATA.answers} topics={DATA.menu[lang]} available={available} open={open} />
        </section>
      )}
    </>
  );
}
