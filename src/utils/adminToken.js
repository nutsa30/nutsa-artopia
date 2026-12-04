// ადმინის/საპორტის ტოკენის ერთადერთი წამკითხველი.
// შესვლისას ტოკენი იწერება localStorage-ში („დამიმახსოვრე") ან sessionStorage-ში (ჩვეულებრივი შესვლა),
// ამიტომ ორივე უნდა წავიკითხოთ. გვერდებმა ტოკენი storage-დან პირდაპირ არ უნდა აიღონ —
// გამოიყენეთ staffToken() ან authHeaders() (src/admin/api.js). იხ. tests/admin-token.test.mjs
// ფაილს დამოკიდებულება არ აქვს, რომ Node-ის ტესტებშიც ჩაიტვირთოს.
export function staffToken() {
  try { return sessionStorage.getItem("ADMIN_TOKEN") || localStorage.getItem("ADMIN_TOKEN") || ""; }
  catch { return ""; }
}
