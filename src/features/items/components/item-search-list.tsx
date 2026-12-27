"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";

type ItemEntry = { id: string; name: string; content: ReactNode };

export function ItemSearchList({ items }: { items: ItemEntry[] }) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const matchingIds = useMemo(
    () => new Set(items.filter((item) => item.name.toLocaleLowerCase().includes(normalizedQuery)).map((item) => item.id)),
    [items, normalizedQuery],
  );

  return (
    <>
      <label className="item-search">
        <Search aria-hidden="true" size={18} />
        <span className="sr-only">Cari barang berdasarkan nama</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari nama barang"
        />
        {query && <button className="item-search-clear" type="button" onClick={() => setQuery("")} aria-label="Hapus pencarian"><X size={18} /></button>}
      </label>
      <p className="item-search-count" role="status" aria-live="polite">{matchingIds.size} hasil</p>
      {matchingIds.size === 0 && <p className="item-search-empty" role="status">Barang tidak ditemukan</p>}
      <div className="item-list">
        {items.map((item) => <div key={item.id} hidden={!matchingIds.has(item.id)}>{item.content}</div>)}
      </div>
    </>
  );
}
