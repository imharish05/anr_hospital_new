export default function StockAlertLabels({ item }) {
  return (
    <div className="mb-1 flex flex-wrap gap-1 text-[11px] font-semibold">
      {item.danger && <span className="rounded bg-red-100 px-2 py-0.5 text-red-800">Danger at {item.threshold} or less</span>}
      {item.reorder && <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">Reorder below {item.reorderLevel}</span>}
    </div>
  );
}
