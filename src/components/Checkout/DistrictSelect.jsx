import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, Check } from "lucide-react";
import s from "./DistrictSelect.module.css";
import { isTbilisiSuburb, searchTbilisi } from "../../utils/tbilisiDistricts";
import {
  SUBURB_COURIER_FEE, SUBURB_FREE_THRESHOLD, TBILISI_COURIER_FEE, TBILISI_FREE_THRESHOLD,
} from "../../utils/pricing";

// თბილისის რაიონის / გარეუბნის არჩევა საძიებო ველით. სია ფორმაში იშლება (არ ფარავს
// სხვა ველებს და ტელეფონის კლავიატურასთანაც მთლიანად ჩანს).
export default function DistrictSelect({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const id = useId();

  const found = useMemo(() => searchTbilisi(query), [query]);
  const options = useMemo(
    () => [...found.districts.map((d) => d.name), ...found.suburbs],
    [found]
  );

  const close = (focusTrigger = false) => {
    setOpen(false);
    setQuery("");
    if (focusTrigger) triggerRef.current?.focus();
  };
  const toggle = () => {
    if (open) return close();
    setActive(0);
    setOpen(true);
  };
  const pick = (name) => {
    onChange(name);
    close(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    // მაუსიან ეკრანზე მაშინვე ვწერთ; ტელეფონზე კლავიატურა თავისით არ ამოხტება
    if (window.matchMedia?.("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
    const outside = (e) => { if (!rootRef.current?.contains(e.target)) close(); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [active, open]);

  const onKeyDown = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(true); return; }
    if (e.key === "Enter" && e.target === inputRef.current) {
      e.preventDefault(); // შეკვეთის ფორმა არ უნდა გაიგზავნოს
      if (options[active]) pick(options[active]);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const step = e.key === "ArrowDown" ? 1 : -1;
    setActive((i) => (options.length ? (i + step + options.length) % options.length : 0));
  };

  const suburb = isTbilisiSuburb(value);
  const option = (name, index, hint) => (
    <button key={name} id={`${id}-${index}`} type="button" role="option" tabIndex={-1}
      aria-selected={value === name} data-active={index === active}
      className={`${s.option} ${value === name ? s.selected : ""}`}
      onMouseMove={() => setActive(index)} onClick={() => pick(name)}>
      <span className={s.optionText}>
        <span className={s.optionName}>{name}</span>
        {hint && <span className={s.optionHint}>{hint}</span>}
      </span>
      {value === name && <Check size={16} aria-hidden="true" />}
    </button>
  );

  return (
    <div ref={rootRef} className={s.root} onKeyDown={open ? onKeyDown : undefined}>
      <button ref={triggerRef} type="button" className={`${s.trigger} ${open ? s.triggerOpen : ""}`}
        onClick={toggle} aria-haspopup="listbox" aria-expanded={open} data-testid="district-trigger">
        <span className={value ? s.value : s.placeholder}>
          {value ? `${value}${suburb ? " (გარეუბანი)" : ""}` : "აირჩიეთ რაიონი ან გარეუბანი"}
        </span>
        {value && <span className={s.fee}>{suburb ? SUBURB_COURIER_FEE : TBILISI_COURIER_FEE}₾</span>}
        <ChevronDown size={18} className={s.chevron} aria-hidden="true" />
      </button>

      {open && (
        <div className={s.panel}>
          <div className={s.searchBox}>
            <Search size={16} aria-hidden="true" />
            <input ref={inputRef} type="text" className={s.search} value={query}
              onChange={(e) => { setQuery(e.target.value); setActive(0); }}
              placeholder="მოძებნე რაიონი ან უბანი..." aria-label="რაიონის ძიება"
              aria-controls={`${id}-list`} aria-activedescendant={options[active] ? `${id}-${active}` : undefined}
              enterKeyHint="done" autoComplete="off" spellCheck={false} />
          </div>
          <div ref={listRef} id={`${id}-list`} role="listbox" aria-label="თბილისის რაიონები და გარეუბნები" className={s.list}>
            {found.districts.length > 0 && (
              <div role="group" aria-label="რაიონები">
                <div className={s.groupHead}>
                  <span>თბილისის რაიონები</span>
                  <span>{TBILISI_COURIER_FEE}₾ · {TBILISI_FREE_THRESHOLD}₾-დან უფასო</span>
                </div>
                {found.districts.map((d, i) => option(d.name, i, d.match || d.places.slice(0, 3).join(", ")))}
              </div>
            )}
            {found.suburbs.length > 0 && (
              <div role="group" aria-label="გარეუბნები" className={s.suburbs}>
                <div className={`${s.groupHead} ${s.suburbHead}`}>
                  <span>გარეუბნები</span>
                  <span>{SUBURB_COURIER_FEE}₾ · {SUBURB_FREE_THRESHOLD}₾-დან უფასო</span>
                </div>
                <div className={s.suburbGrid}>
                  {found.suburbs.map((name, i) => option(name, found.districts.length + i, ""))}
                </div>
              </div>
            )}
            {options.length === 0 && <p className={s.empty}>ვერ მოიძებნა — სცადეთ სხვა სახელი.</p>}
          </div>
          <p className={s.note}>თუ გარეუბანში ცხოვრობთ, აირჩიეთ ის გარეუბნების სიიდან.</p>
        </div>
      )}
    </div>
  );
}
