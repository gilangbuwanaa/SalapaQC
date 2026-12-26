"use client";

import { useId, useState } from "react";

type ItemOption = { id: string; nama: string; satuan: string };

export function ItemCombobox({ items, value, onChange, name, required = false }: {
  items: ItemOption[];
  value: string;
  onChange: (itemId: string) => void;
  name?: string;
  required?: boolean;
}) {
  const inputId = useId();
  const listId = useId();
  const [query, setQuery] = useState<string | null>(null);
  const selected = items.find((item) => item.id === value);
  const display = query ?? (selected ? `${selected.nama} · ${selected.satuan}` : "");

  return <>
    {name && <input type="hidden" name={name} value={value} />}
    <input
      id={inputId}
      type="search"
      list={listId}
      value={display}
      required={required}
      autoComplete="off"
      placeholder="Cari nama barang"
      aria-label="Cari barang"
      onChange={(event) => {
        const nextQuery = event.target.value;
        const match = items.find((item) => `${item.nama} · ${item.satuan}` === nextQuery);
        setQuery(match ? null : nextQuery);
        onChange(match?.id ?? "");
        event.currentTarget.setCustomValidity(nextQuery && !match ? "Pilih barang dari daftar yang tersedia." : "");
      }}
      onBlur={(event) => {
        if (query && !items.some((item) => `${item.nama} · ${item.satuan}` === query)) {
          event.currentTarget.setCustomValidity("Pilih barang dari daftar yang tersedia.");
        }
      }}
    />
    <datalist id={listId}>
      {items.map((item) => <option key={item.id} value={`${item.nama} · ${item.satuan}`} />)}
    </datalist>
  </>;
}
