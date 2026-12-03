/**
 * თბილისის რაიონები და გარეუბნები checkout-ის არჩევანისთვის.
 * სახელები ზუსტად ემთხვევა ბექის სიებს (`app/delivery.py`) — ბექი უცნობ სახელს უარყოფს.
 *
 * 10 რაიონი: tbilisi.gov.ge (რაიონების გამგეობები). `places` — უბნები (2014 წ.
 * საკრებულოს ჩამონათვალი), რომ ძიებით რაიონი უბნის სახელითაც მოიძებნოს.
 * გარეუბნები (მფლობელის სია) რაიონების უბნებში არ მეორდება.
 */
export const TBILISI_DISTRICTS = [
  { name: "გლდანი", places: ["მუხიანი", "ავჭალა", "გლდანის ხევი"] },
  { name: "დიდუბე", places: ["დიღმის მასივი"] },
  { name: "ვაკე", places: ["ბაგები", "ვაჟა-ფშაველას კვარტლები", "ნუცუბიძის მიკრორაიონები"] },
  { name: "ისანი", places: ["ავლაბარი", "ნავთლუღი", "ვაზისუბანი", "მე-8 ლეგიონი", "მეტრომშენი"] },
  { name: "კრწანისი", places: ["ორთაჭალა", "კალა"] },
  { name: "მთაწმინდა", places: ["სოლოლაკი", "ვერე"] },
  { name: "ნაძალადევი", places: ["თემქა", "სანზონა", "ლოტკინი", "ძველი ნაძალადევი"] },
  { name: "საბურთალო", places: ["დიღომი", "ვაშლიჯვარი", "ვეძისი", "ყაზბეგი", "გოთუა", "კოსტავა", "ბახტრიონი", "დოლიძე", "ხილიანი"] },
  { name: "სამგორი", places: ["ვარკეთილი", "მესამე მასივი", "ორხევი", "აეროპორტი", "ქვემო სამგორი"] },
  { name: "ჩუღურეთი", places: ["ზემო ჩუღურეთი", "ქვედა ჩუღურეთი"] },
];

export const TBILISI_SUBURBS = [
  "ბეთანია", "დიდი ლილო", "ზემო ფონიჭალა", "თხინვალა", "კაკლები", "კიკეთი",
  "კოჯორი", "ლილოს დასახლება", "ნასაგური", "ოქროყანა", "პატარა ლილო",
  "ტაბახმელა", "ქვემო ფონიჭალა", "ქოშიგორა", "შინდისი", "წავკისი", "წინუბანი",
  "წყნეთი",
];

export const isTbilisiSuburb = (name) => TBILISI_SUBURBS.includes(name);

export const isTbilisiDistrict = (name) =>
  isTbilisiSuburb(name) || TBILISI_DISTRICTS.some((d) => d.name === name);

/* ---------- ძიება: ქართულად ან ლათინური ასოებით („vake“, „wyneti“) ---------- */

const LATIN = {
  ა: "a", ბ: "b", გ: "g", დ: "d", ე: "e", ვ: "v", ზ: "z", თ: "t", ი: "i", კ: "k", ლ: "l",
  მ: "m", ნ: "n", ო: "o", პ: "p", ჟ: "zh", რ: "r", ს: "s", ტ: "t", უ: "u", ფ: "p", ქ: "k",
  ღ: "gh", ყ: "k", შ: "sh", ჩ: "ch", ც: "ts", ძ: "dz", წ: "ts", ჭ: "ch", ხ: "kh", ჯ: "j", ჰ: "h",
};
const toLatin = (text) => Array.from(text, (ch) => LATIN[ch] ?? ch).join("");
// ლათინურად ერთსა და იმავე ბგერას სხვადასხვანაირად წერენ — ერთ ფორმაზე დაგვყავს
const loosen = (text) => text.replace(/ph|f/g, "p").replace(/q/g, "k").replace(/w|ts/g, "c").replace(/x/g, "kh");

const matches = (name, query) =>
  name.includes(query) || (/[a-z]/.test(query) && loosen(toLatin(name)).includes(loosen(query)));

/** ძიების შედეგი: რაიონს `match` აქვს, თუ უბნის სახელით მოიძებნა */
export function searchTbilisi(text = "") {
  const query = String(text).trim().toLowerCase().replace(/\s+/g, " ");
  if (!query) {
    return { districts: TBILISI_DISTRICTS.map((d) => ({ ...d, match: "" })), suburbs: TBILISI_SUBURBS };
  }
  const districts = TBILISI_DISTRICTS.flatMap((d) => {
    if (matches(d.name, query)) return [{ ...d, match: "" }];
    const place = d.places.find((p) => matches(p, query));
    return place ? [{ ...d, match: place }] : [];
  });
  return { districts, suburbs: TBILISI_SUBURBS.filter((s) => matches(s, query)) };
}
