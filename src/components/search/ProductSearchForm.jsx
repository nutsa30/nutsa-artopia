import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import styles from "./ProductSearchForm.module.css";

// ძიების შედეგის მისამართი: /products?search=… (და მისი გვერდები)
const resultsQuery = ({ pathname, search }) =>
  /^\/products(\/page\/\d+)?\/?$/.test(pathname) ? new URLSearchParams(search).get("search") || "" : "";

// ნავბარის ძიება ყველა კატეგორიაში → /products?search=<სიტყვა>
export default function ProductSearchForm({ className = "", onFocus }) {
  const navigate = useNavigate();
  const location = useLocation();
  const fromUrl = resultsQuery(location);
  const [query, setQuery] = useState(fromUrl);

  // ველი ყოველთვის გვერდს ემთხვევა: შედეგებზე საძიებო სიტყვაა, სხვა გვერდზე — ცარიელი
  useEffect(() => { setQuery(fromUrl); }, [fromUrl, location.pathname]);

  const submit = (event) => {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;
    // ტელეფონზე კლავიატურა იხურება, შედეგები კი თავიდან ჩანს
    event.currentTarget.querySelector("input")?.blur();
    navigate(`/products?search=${encodeURIComponent(value)}`);
    try { window.scrollTo(0, 0); } catch { /* jsdom */ }
  };

  return (
    <form className={`${styles.productSearch} ${className}`} onSubmit={submit}
      role="search" aria-label="პროდუქტების ძიება">
      <input type="search" value={query}
        onChange={(event) => setQuery(event.target.value)} onFocus={onFocus}
        placeholder="მოძებნე პროდუქტი..." aria-label="პროდუქტის დასახელება"
        enterKeyHint="search" autoComplete="off" />
      <button type="submit" disabled={!query.trim()} aria-label="ძებნა" title="ძებნა">
        <Search size={17} aria-hidden="true" />
      </button>
    </form>
  );
}
