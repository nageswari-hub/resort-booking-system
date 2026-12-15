import { formatComparisonValue } from '../lib/resortComparison.js';
import type { ComparisonRow } from '../lib/resortComparison.js';

export interface ComparisonOption {
  id: string;
  name: string;
  rows: ComparisonRow[];
}

interface ComparisonDialogProps {
  title: string;
  options: ComparisonOption[];
  onClose: () => void;
}

export function ComparisonDialog({ title, options, onClose }: ComparisonDialogProps) {
  const rows = options[0]?.rows ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="comparison-dialog-title"
        className="max-h-[90vh] w-full max-w-6xl overflow-hidden rounded-3xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-stone-200 p-5">
          <h2
            id="comparison-dialog-title"
            className="font-serif-display text-xl font-bold text-[#0F2926]"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
          >
            Close
          </button>
        </div>
        <div className="overflow-auto p-5">
          <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
            <thead>
              <tr>
                <th scope="col" className="border-b border-stone-200 p-3 text-stone-500">
                  Feature
                </th>
                {options.map((option) => (
                  <th
                    key={option.id}
                    scope="col"
                    className="border-b border-stone-200 p-3 font-semibold text-[#0F2926]"
                  >
                    {option.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.label}>
                  <th
                    scope="row"
                    className="border-b border-stone-100 p-3 font-medium text-stone-600"
                  >
                    {row.label}
                  </th>
                  {options.map((option) => (
                    <td key={option.id} className="border-b border-stone-100 p-3 text-stone-800">
                      {formatComparisonValue(option.rows[index]?.value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
