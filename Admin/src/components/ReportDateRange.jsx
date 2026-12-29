import { Calendar } from 'lucide-react';

export function ReportSelect({ label, value, onChange, children }) {
  return (
    <label className="block flex-1 min-w-[160px] text-xs font-semibold text-neutral-700">
      {label}
      <select value={value} onChange={event => onChange(event.target.value)}
        className="block mt-1.5 w-full bg-white border border-neutral-300 rounded-lg px-3 py-2 text-xs font-medium text-black shadow-sm">
        {children}
      </select>
    </label>
  );
}

export function DateRangeSelect({ dateRange, setDateRange }) {
  return (
    <ReportSelect label="Date range" value={dateRange} onChange={setDateRange}>
      <option value="All Time">All dates</option>
      <option>Today</option>
      <option value="This Week">This week</option>
      <option value="Fortnightly">Last 14 days</option>
      <option value="This Month">This month</option>
      <option value="Custom">Custom dates</option>
    </ReportSelect>
  );
}

export function CustomDates({ customStartDate, customEndDate, setCustomStartDate, setCustomEndDate }) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-neutral-200/60">
      <label className="flex items-center gap-2 text-xs text-neutral-600">
        <Calendar size={14} className="text-[#1a175a]" />
        <span className="font-semibold text-neutral-700">Start Date:</span>
        <input
          type="date"
          value={customStartDate}
          onChange={(e) => setCustomStartDate(e.target.value)}
          className="bg-white border border-neutral-300 rounded px-2.5 py-1 text-xs outline-none focus:border-[#1a175a]"
        />
      </label>
      <label className="flex items-center gap-2 text-xs text-neutral-600">
        <span className="font-semibold text-neutral-700">End Date:</span>
        <input
          type="date"
          value={customEndDate}
          onChange={(e) => setCustomEndDate(e.target.value)}
          className="bg-white border border-neutral-300 rounded px-2.5 py-1 text-xs outline-none focus:border-[#1a175a]"
        />
      </label>
    </div>
  );
}
