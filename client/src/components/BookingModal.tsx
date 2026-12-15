import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Check, Sparkles, Users, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact, formatDateShort } from '../lib/format';
import { AddOnOption, Resort, RoomType } from '../types';
import { useAuth } from '../context/AuthContext';

interface BookingModalProps {
  resort: Resort;
  roomType: RoomType;
  checkIn: string;
  checkOut: string;
  guestsCount: number;
  onClose: () => void;
}

export function BookingModal({
  resort,
  roomType,
  checkIn,
  checkOut,
  guestsCount,
  onClose,
}: BookingModalProps) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [addons, setAddons] = useState<AddOnOption[]>([]);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [specialRequests, setSpecialRequests] = useState('');
  const [requestedArrivalTime, setRequestedArrivalTime] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ addons: AddOnOption[] }>('/resorts/addons')
      .then((res) => setAddons(res.addons))
      .catch(() => {});
  }, []);

  const preview = roomType.pricingPreview;
  const nightlyRate = preview ? preview.adjustedNightlyRate : roomType.basePrice;
  const nights = preview ? preview.nights : 1;
  const roomSubtotal = preview ? preview.roomSubtotal : nightlyRate * nights;
  const addOnsTotal = addons
    .filter((a) => selectedAddons.includes(a.code))
    .reduce((sum, a) => sum + a.price, 0);
  const taxes = Math.round((roomSubtotal + addOnsTotal) * 0.12 * 100) / 100;
  const totalAmount = Math.round((roomSubtotal + addOnsTotal + taxes) * 100) / 100;

  const toggleAddon = (code: string) => {
    setSelectedAddons((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleConfirm = async () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await apiRequest('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          resortId: resort._id,
          roomTypeId: roomType._id,
          checkIn,
          checkOut,
          guestsCount,
          addOnCodes: selectedAddons,
          specialRequests,
          requestedArrivalTime: requestedArrivalTime || undefined,
        }),
      });
      navigate('/guest');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete booking');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between border-b border-stone-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9E7840]">
              {resort.name}
            </p>
            <h3 className="mt-1 font-serif-display text-2xl font-bold text-[#0F2926]">
              {roomType.name}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-[#FAF8F5] p-4 text-sm">
          <div className="flex items-center gap-2 text-stone-700">
            <CalendarDays className="h-4 w-4 text-[#9E7840]" />
            <span>
              {formatDateShort(checkIn)} → {formatDateShort(checkOut)} ({nights} nights)
            </span>
          </div>
          <div className="flex items-center gap-2 text-stone-700">
            <Users className="h-4 w-4 text-[#9E7840]" />
            <span>{guestsCount} Guests</span>
          </div>
        </div>

        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Curated Resort Add-Ons
          </p>
          <div className="mt-2.5 space-y-2">
            {addons.map((addon) => {
              const active = selectedAddons.includes(addon.code);
              return (
                <button
                  type="button"
                  key={addon.code}
                  onClick={() => toggleAddon(addon.code)}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0F2926] bg-[#0F2926]/5'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                        active
                          ? 'border-[#0F2926] bg-[#0F2926] text-white'
                          : 'border-stone-300 bg-white'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <span className="text-sm font-medium text-[#0F2926]">{addon.name}</span>
                  </div>
                  <span className="text-sm font-semibold text-stone-700">
                    +{formatCurrencyExact(addon.price)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <label className="mt-5 block text-sm text-stone-600">
          Request early check-in before {resort.checkInTime} (optional, subject to approval)
          <input type="time" value={requestedArrivalTime} onChange={e => setRequestedArrivalTime(e.target.value)}
            className="mt-1.5 block rounded-xl border border-stone-300 px-3 py-2" />
        </label>
        <div className="mt-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
            Special Requests / Arrival Notes
          </label>
          <textarea
            value={specialRequests}
            onChange={(e) => setSpecialRequests(e.target.value)}
            rows={2}
            placeholder="Dietary preferences, late arrival, pillow selection..."
            className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#0F2926] focus:outline-none"
          />
        </div>

        <div className="mt-5 space-y-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 text-sm">
          <div className="flex justify-between text-stone-600">
            <span>
              {formatCurrencyExact(nightlyRate)} × {nights} nights
            </span>
            <span>{formatCurrencyExact(roomSubtotal)}</span>
          </div>
          {preview && preview.appliedRuleTitles.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-[#9E7840]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Seasonal rates applied: {preview.appliedRuleTitles.join(', ')}</span>
            </div>
          )}
          {addOnsTotal > 0 && (
            <div className="flex justify-between text-stone-600">
              <span>Selected Experiences & Add-Ons</span>
              <span>{formatCurrencyExact(addOnsTotal)}</span>
            </div>
          )}
          <div className="flex justify-between text-stone-600">
            <span>Hospitality Taxes & Resort Fee (12%)</span>
            <span>{formatCurrencyExact(taxes)}</span>
          </div>
          <div className="flex justify-between border-t border-stone-300 pt-2 text-base font-bold text-[#0F2926]">
            <span>Total Guaranteed Stay</span>
            <span>{formatCurrencyExact(totalAmount)}</span>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="rounded-full bg-[#0F2926] px-6 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-[#173D38] disabled:opacity-60 cursor-pointer"
          >
            {user
              ? submitting
                ? 'Confirming Reservation...'
                : 'Confirm Reservation'
              : 'Sign In to Reserve'}
          </button>
        </div>
      </div>
    </div>
  );
}
