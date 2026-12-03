import React from "react";
import s from "./DeliverySection.module.css";
import {
  courierDeliveryInfo, isTbilisiCity, REGION_COURIER_FEE, SUBURB_COURIER_FEE, TBILISI_COURIER_FEE, VILLAGE_COURIER_FEE,
} from "../../utils/pricing";
import { isTbilisiDistrict } from "../../utils/tbilisiDistricts";
import DistrictSelect from "./DistrictSelect";
import { TruckIcon, PinIcon, InfoIcon } from "./icons";

const CITIES_GE = [
  "თბილისი",
  "ბათუმი",
  "რუსთავი",
  "ქუთაისი",
  "გორი",
  "ფოთი",
  "ზუგდიდი",
  "მარნეული",
  "ხაშური",
  "სამტრედია",
  "ზესტაფონი",
  "თელავი",
  "ქობულეთი",
  "ახალციხე",
  "სენაკი",
  "ოზურგეთი",
  "კასპი",
  "ჭიათურა",
  "გარდაბანი",
  "ბორჯომი",
  "საგარეჯო",
  "ყვარელი",
  "ბოლნისი",
  "ტყიბული",
  "ხონი",
  "წყალტუბო",
  "ახალქალაქი",
  "მცხეთა",
  "გურჯაანი",
  "დუშეთი",
  "ქარელი",
  "ლანჩხუთი",
  "ახმეტა",
  "ლაგოდეხი",
  "საჩხერე",
  "დედოფლისწყარო",
  "ვალე",
  "თერჯოლა",
  "წნორი",
  "თეთრიწყარო",
  "აბაშა",
  "მარტვილი",
  "ნინოწმინდა",
  "წალკა",
  "ვანი",
  "ხობი",
  "დმანისი",
  "წალენჯიხა",
  "ბაღდათი",
  "ონი",
  "ჩხოროწყუ",
  "ამბროლაური",
  "სიღნაღი",
  "ჯვარი",
  "ცაგერი",
];

const fmt = (n) => Number(n ?? 0).toFixed(2);

const DeliverySection = ({ delivery, onChange, subtotal = 0, hasEngraving = false }) => {
  const info = courierDeliveryInfo(delivery.city, subtotal, hasEngraving, delivery.village, delivery.district);
  const region = !isTbilisiCity(delivery.city || "თბილისი");
  const needsDistrict = !region && !isTbilisiDistrict(delivery.district);
  const needed = Math.max(0, +(info.freeThreshold - subtotal).toFixed(2));

  return (
    <div className={s.wrap}>
      <div className={s.sectionHead}>
        <PinIcon width={20} height={20} />
        <span>მიტანის დეტალები</span>
      </div>

      <select
        aria-label="მიწოდების ქალაქი"
        className={s.addrInput}
        style={{ paddingLeft: 14, marginBottom: 10 }}
        value={delivery.city || "თბილისი"}
        onChange={(e) => onChange({ city: e.target.value, ...(isTbilisiCity(e.target.value) ? { village: false } : {}) })}
      >
        {CITIES_GE.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>

      {!region && (
        <DistrictSelect value={delivery.district || ""} onChange={(district) => onChange({ district })} />
      )}

      {region && (
        <div className={s.placeRow} role="radiogroup" aria-label="მიწოდების ადგილი">
          {[
            { village: false, label: "ქალაქი / დაბა", fee: REGION_COURIER_FEE },
            { village: true, label: "სოფელი", fee: VILLAGE_COURIER_FEE },
          ].map((o) => {
            const on = Boolean(delivery.village) === o.village;
            return (
              <button key={o.label} type="button" role="radio" aria-checked={on}
                className={`${s.placeBtn} ${on ? s.placeBtnOn : ""}`}
                onClick={() => onChange({ village: o.village })}>
                {o.label} <span className={s.placeFee}>{o.fee}₾</span>
              </button>
            );
          })}
        </div>
      )}

      <input
        className={s.addrInput}
        style={{ paddingLeft: 14, paddingRight: 14, marginBottom: 10 }}
        type="text"
        aria-label="მისამართი (ქუჩა, ნომერი)"
        placeholder={region && delivery.village ? "სოფელი, ქუჩა, ნომერი" : "მისამართი (ქუჩა, ნომერი)"}
        value={delivery.address || ""}
        onChange={(e) => onChange({ address: e.target.value })}
        aria-describedby="delivery-door-note"
      />
      <p id="delivery-door-note" className={s.doorNote}>
        <InfoIcon />
        <span>გთხოვთ გაითვალისწინოთ, რომ კურიერი შეკვეთას მოიტანს სადარბაზომდე.</span>
      </p>

      <div className={s.extraRow}>
        {[
          { key: "hallway",   label: "სადარბაზო", ph: "მაგ. 2"  },
          { key: "floor",     label: "სართული",   ph: "მაგ. 3"  },
          { key: "apartment", label: "ბინა",       ph: "მაგ. 14" },
        ].map(({ key, label, ph }) => (
          <div key={key} className={s.extraCol}>
            <label htmlFor={`delivery-${key}`} className={s.extraLabel}>{label}</label>
            <input id={`delivery-${key}`} type="text" className={s.extraInput} placeholder={ph}
              value={delivery[key] || ""}
              onChange={(e) => onChange({ [key]: e.target.value })} />
          </div>
        ))}
      </div>

      <div className={s.loadRow} style={{ justifyContent: "space-between", marginTop: 10 }}>
        {needsDistrict ? (
          <span style={{ color: "#f1faee" }}>
            <TruckIcon /> მიტანის საფასური დაითვლება რაიონის არჩევის შემდეგ: რაიონში {TBILISI_COURIER_FEE}₾, გარეუბანში {SUBURB_COURIER_FEE}₾
          </span>
        ) : info.waived ? (
          <span style={{ color: "#4ade80", fontWeight: 700 }}>
            <TruckIcon /> მიტანა უფასოა{" "}
            <span style={{ textDecoration: "line-through", color: "#94a3b8", fontWeight: 400 }}>
              {fmt(info.baseFee)}₾
            </span>
          </span>
        ) : (
          <span style={{ color: "#f1faee" }}>
            <TruckIcon /> მიტანის საფასური: <strong>{fmt(info.fee)}₾</strong>
            {needed > 0 && (
              <span style={{ color: "#94a3b8" }}> · კიდევ {fmt(needed)}₾ და მიტანა უფასო იქნება</span>
            )}
          </span>
        )}
      </div>
      <p className={s.hint} style={{ padding: "4px 0 0", textAlign: "left" }}>
        მიტანის ვადა: {info.etaLabel}
      </p>
    </div>
  );
};

export default DeliverySection;
