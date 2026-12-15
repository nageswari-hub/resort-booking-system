import { useState } from 'react';
import { Calculator } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact, toDateInputValue } from '../lib/format';
import { RoomType } from '../types';

interface PerNightRow {
  date: string;
  existingPrice: number;
  proposedPrice: number;
  difference: number;
}

interface SimulationResponse {
  isSimulation: boolean;
  roomTypeName: string;
  nights: number;
  existingTotal: number;
  proposedTotal: number;
  difference: number;
  percentageDifference: number;
  perNight: PerNightRow[];
}

export function PricingSimulator({ roomTypes }: { roomTypes: RoomType[] }) {
  const [roomTypeId, setRoomTypeId] = useState(roomTypes[0]?._id || '');
  const [checkIn, setCheckIn] = useState(toDateInputValue(1));
  const [checkOut, setCheckOut] = useState(toDateInputValue(5));
  const [ruleTitle, setRuleTitle] = useState('Proposed Peak Adjustment');
  const [ruleStart, setRuleStart] = useState(toDateInputValue(1));
  const [ruleEnd, setRuleEnd] = useState(toDateInputValue(10));
  const [multiplier, setMultiplier] = useState('1.15');
  const [fixedAdjustment, setFixedAdjustment] = useState('0');

  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const targetRoomType = roomTypeId || roomTypes[0]?._id;
    if (!targetRoomType) {
      setError('No room category available to simulate.');
      return;
    }
    if (checkIn >= checkOut) {
      setError('Check-out date must be after check-in date.');
      return;
    }
    if (ruleStart > ruleEnd) {
      setError('Proposed rule start date must be before or equal to end date.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<SimulationResponse>('/manager/pricing-simulate', {
        method: 'POST',
        body: JSON.stringify({
          roomTypeId: targetRoomType,
          checkIn,
          checkOut,
          proposedRule: {
            title: ruleTitle.trim() || 'Proposed Rule',
            startDate: ruleStart,
            endDate: ruleEnd,
            multiplier: Number(multiplier),
            fixedAdjustment: Number(fixedAdjustment),
          },
        }),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run pricing simulation.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="pricing-simulator" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Pricing Change Simulator
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Preview before-and-after rates without modifying live pricing rules or bookings.
          </p>
        </div>
        <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-[10px] font-bold uppercase text-amber-800">
          Simulation Only
        </span>
      </div>

      <form onSubmit={handleSimulate} className="mt-4 grid gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-3">
        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Room Category</label>
          <select
            value={roomTypeId || roomTypes[0]?._id || ''}
            onChange={(e) => setRoomTypeId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
          >
            {roomTypes.map((rt) => (
              <option key={rt._id} value={rt._id}>
                {rt.name} ({formatCurrencyExact(rt.basePrice)}/night)
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Sample Check-In</label>
          <input
            type="date"
            required
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Sample Check-Out</label>
          <input
            type="date"
            required
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Proposed Rule Title</label>
          <input
            type="text"
            value={ruleTitle}
            onChange={(e) => setRuleTitle(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Rule Start</label>
          <input
            type="date"
            required
            value={ruleStart}
            onChange={(e) => setRuleStart(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Rule End</label>
          <input
            type="date"
            required
            value={ruleEnd}
            onChange={(e) => setRuleEnd(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Multiplier (0.3–5.0)</label>
          <input
            type="number"
            step="0.05"
            min="0.3"
            max="5"
            value={multiplier}
            onChange={(e) => setMultiplier(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Fixed +/- ($)</label>
          <input
            type="number"
            value={fixedAdjustment}
            onChange={(e) => setFixedAdjustment(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#0F2926] py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Simulating...' : 'Run Simulation'}
          </button>
        </div>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Existing Total ({result.nights} nights)</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {formatCurrencyExact(result.existingTotal)}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Simulated Total</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {formatCurrencyExact(result.proposedTotal)}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Difference</p>
              <p
                className={`mt-1 text-xl font-bold ${
                  result.difference >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {result.difference >= 0 ? '+' : ''}
                {formatCurrencyExact(result.difference)} ({result.percentageDifference >= 0 ? '+' : ''}
                {result.percentageDifference}%)
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                  <th className="py-2 pr-3">Night</th>
                  <th className="py-2 px-2 text-right">Existing</th>
                  <th className="py-2 px-2 text-right">Simulated</th>
                  <th className="py-2 pl-2 text-right">Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/70">
                {result.perNight.map((n) => (
                  <tr key={n.date}>
                    <td className="py-2 pr-3 font-medium text-[#0F2926]">{n.date}</td>
                    <td className="py-2 px-2 text-right">{formatCurrencyExact(n.existingPrice)}</td>
                    <td className="py-2 px-2 text-right font-semibold">{formatCurrencyExact(n.proposedPrice)}</td>
                    <td
                      className={`py-2 pl-2 text-right font-semibold ${
                        n.difference >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {n.difference >= 0 ? '+' : ''}
                      {formatCurrencyExact(n.difference)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
