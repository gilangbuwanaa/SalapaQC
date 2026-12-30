"use client";

type ItemOption = { id: string; nama: string; satuan: string };

export function ItemCombobox({ items, value, onChange, name, required = false }: {
  items: ItemOption[];
  value: string;
  onChange: (itemId: string) => void;
  name?: string;
  required?: boolean;
}) {
  return (
    <select
      name={name}
      value={value}
      required={required}
      onChange={(event) => onChange(event.target.value)}
      aria-label="Pilih barang"
    >
      <option value="" disabled>Pilih barang</option>
      {items.map((item) => <option key={item.id} value={item.id}>{item.nama} · {item.satuan}</option>)}
    </select>
  );
}
