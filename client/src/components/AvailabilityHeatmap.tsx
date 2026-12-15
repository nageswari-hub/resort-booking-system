import { useEffect, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface DailyAvailabilityCell {
  date: string;
  totalRooms: number;
  sellableRooms: number;
  bookedRooms: number;
  outOfServiceRooms: number;
  availableRooms: number;
  availabilityPercentage: number;
}

interface HeatmapCategoryRow {
  roomTypeId: string;
  name: string;
  category: string;
  basePrice: number;
  daily: DailyAvailabilityCell[];
}

interface HeatmapResponse {
  startDate: string;
  days: number;
  dates: string[];
  categories: HeatmapCategoryRow[];
}

function addDaysUtc(dateStr: string, offset: number): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

function getCellColor(cell: DailyAvailabilityCell): string {
  if (cell.sellableRooms === 0) return 'bg-stone-200 text-stone-600';
  if (cell.availableRooms === 0) return 'bg-rose-600 text-white';
  if (cell.availabilityPercentage < 30) return 'bg-rose-100 text-rose-900 border border-rose-200';
  if (cell.availabilityPercentage < 65) return 'bg-amber-100 text-amber-900 border border-amber-200';
  return 'bg-emerald-100 text-emerald-900 border border-emerald-200';
}

export function AvailabilityHeatmap({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(todayStr);
  const [data, setData] = useState<HeatmapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCell, setSelectedCell] = useState<{
    categoryName: string;
    cell: DailyAvailabilityCell;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ startDate, days: '14' });
        if (resortId) params.set('resortId', resortId);
        const res = await apiRequest<HeatmapResponse>(`/manager/availability-heatmap?${params.toString()}`);
        if (active) {
          setData(res);
          setSelectedCell(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load availability heatmap.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, startDate]);

  return (
    <div id="availability-heatmap" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Daily Room-Availability Heatmap
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            14-day sellable inventory, booked rooms, and out-of-service breakdown by category.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStartDate((d) => addDaysUtc(d, -14))}
            className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2926] hover:bg-stone-100 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev 14d
          </button>
          <button
            type="button"
            onClick={() => setStartDate(todayStr)}
            className="rounded-full border border-[#0F2926] bg-[#0F2926] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173D38] cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setStartDate((d) => addDaysUtc(d, 14))}
            className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2926] hover:bg-stone-100 cursor-pointer"
          >
            Next 14d
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-40 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.categories.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No room categories available for this resort.
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th className="min-w-[160px] py-2 pr-3 text-left text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    Room Category
                  </th>
                  {data.dates.map((dateStr) => {
                    const isToday = dateStr === todayStr;
                    const dt = new Date(`${dateStr}T00:00:00.000Z`);
                    const label = dt.toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      timeZone: 'UTC',
                    });
                    return (
                      <th
                        key={dateStr}
                        className={`min-w-[56px] rounded-lg px-1.5 py-1.5 text-center text-[10px] font-semibold ${
                          isToday
                            ? 'bg-[#0F2926] text-white'
                            : 'bg-[#FAF8F5] text-stone-600'
                        }`}
                      >
                        <div>{label}</div>
                        {isToday && <div className="text-[9px] text-[#E3C088]">Today</div>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {data.categories.map((cat) => (
                  <tr key={cat.roomTypeId}>
                    <td className="py-1.5 pr-3">
                      <p className="font-semibold text-[#0F2926]">{cat.name}</p>
                      <p className="text-[10px] capitalize text-stone-500">{cat.category}</p>
                    </td>
                    {cat.daily.map((cell) => (
                      <td key={cell.date} className="p-0.5 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedCell({ categoryName: cat.name, cell })}
                          title={`${cat.name} (${cell.date}): ${cell.availableRooms}/${cell.sellableRooms} available (${cell.availabilityPercentage}%)`}
                          className={`w-full rounded-lg px-1.5 py-2 text-[11px] font-bold transition hover:opacity-85 cursor-pointer ${getCellColor(
                            cell
                          )}`}
                        >
                          {cell.availableRooms}/{cell.sellableRooms}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-3 text-[11px] text-stone-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-200" /> 65%+ Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-amber-200" /> 30–64% Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-rose-200" /> 1–29% Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-rose-600" /> Sold Out
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-stone-300" /> No Sellable Rooms
              </span>
            </div>

            {selectedCell && (
              <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1.5 text-xs text-[#0F2926]">
                <span className="font-bold">{selectedCell.categoryName}</span> ({selectedCell.cell.date}):{' '}
                <span className="font-semibold">{selectedCell.cell.availableRooms}</span> avail /{' '}
                <span className="font-semibold">{selectedCell.cell.sellableRooms}</span> sellable •{' '}
                <span>{selectedCell.cell.bookedRooms} booked</span> •{' '}
                <span>{selectedCell.cell.outOfServiceRooms} out-of-service</span> •{' '}
                <span className="font-semibold">{selectedCell.cell.availabilityPercentage}%</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
