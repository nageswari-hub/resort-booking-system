import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  CalendarCheck,
  ConciergeBell,
  CreditCard,
  Heart,
  Plus,
  Printer,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact, formatDateShort } from '../lib/format';
import { Booking, Resort, ServiceRequestItem } from '../types';

const SERVICE_REQUEST_STEPS = [
  { status: 'open', label: 'Open' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'resolved', label: 'Resolved' },
] as const;

export function GuestDashboard() {
  const { user, updateProfile } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [requests, setRequests] = useState<ServiceRequestItem[]>([]);
  const [favoriteResorts, setFavoriteResorts] = useState<Resort[]>([]);
  const [removingFavoriteId, setRemovingFavoriteId] = useState<string | null>(null);
  const [favoriteError, setFavoriteError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printingBookingId, setPrintingBookingId] = useState<string | null>(null);
  const [specialRequestDrafts, setSpecialRequestDrafts] = useState<Record<string, string>>({});
  const [savingRequestId, setSavingRequestId] = useState<string | null>(null);
  const [reservationFeedback, setReservationFeedback] = useState<
    Record<string, { type: 'success' | 'error'; message: string } | null>
  >({});
  const [profileFullName, setProfileFullName] = useState(user?.fullName || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Concierge Request Form state
  const [activeBookingId, setActiveBookingId] = useState('');
  const [category, setCategory] = useState<'concierge' | 'housekeeping' | 'dining' | 'spa' | 'maintenance'>('concierge');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');
  const [submittingReq, setSubmittingReq] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setFavoriteError('');
    try {
      const favoriteRequest =
        user?.role === 'guest'
          ? apiRequest<{ favorites: Resort[] }>('/guest/favorites').catch((err) => {
              setFavoriteError(
                err instanceof Error ? err.message : 'Could not load favorite resorts.'
              );
              return null;
            })
          : Promise.resolve(null);
      const [bRes, rRes, favoriteRes] = await Promise.all([
        apiRequest<{ bookings: Booking[] }>('/bookings/my'),
        apiRequest<{ requests: ServiceRequestItem[] }>('/guest-services'),
        favoriteRequest,
      ]);
      setBookings(bRes.bookings);
      setRequests(rRes.requests);
      if (favoriteRes) {
        setFavoriteResorts(favoriteRes.favorites);
      } else if (user?.role !== 'guest') {
        setFavoriteResorts([]);
      }
      setSpecialRequestDrafts(
        Object.fromEntries(
          bRes.bookings.map((booking) => [booking._id, booking.specialRequests || ''])
        )
      );
      const firstActive = bRes.bookings.find((b) => b.status !== 'cancelled');
      if (firstActive && !activeBookingId) {
        setActiveBookingId(firstActive._id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load guest portal');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-itinerary');
      setPrintingBookingId(null);
    };

    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-itinerary');
    };
  }, []);

  useEffect(() => {
    setProfileFullName(user?.fullName || '');
    setProfilePhone(user?.phone || '');
  }, [user?.id, user?.fullName, user?.phone]);

  const handleUpdateProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const updatedUser = await updateProfile(profileFullName.trim(), profilePhone.trim());
      setProfileFullName(updatedUser.fullName);
      setProfilePhone(updatedUser.phone || '');
      setProfileFeedback({ type: 'success', message: 'Your profile has been updated.' });
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not update your profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBookingRequest = async (
    e: React.FormEvent<HTMLFormElement>,
    bookingId: string,
    lateCheckout = false
  ) => {
    e.preventDefault();
    setSavingRequestId(bookingId);
    setReservationFeedback((current) => ({ ...current, [bookingId]: null }));
    try {
      const { booking } = await apiRequest<{
        booking: Booking;
      }>(`/bookings/${bookingId}`, {
        method: 'PATCH',
        body: JSON.stringify(lateCheckout
          ? { requestedCheckoutTime: new FormData(e.currentTarget).get('requestedCheckoutTime') }
          : { specialRequests: specialRequestDrafts[bookingId] ?? '' }),
      });
      const savedRequests = booking.specialRequests || '';
      setBookings((current) =>
        current.map((item) =>
          item._id === bookingId ? { ...item, specialRequests: savedRequests,
            requestedCheckoutTime: booking.requestedCheckoutTime, lateCheckoutStatus: booking.lateCheckoutStatus } : item
        )
      );
      if (!lateCheckout) setSpecialRequestDrafts((current) => ({ ...current, [bookingId]: savedRequests }));
      setReservationFeedback((current) => ({
        ...current,
        [bookingId]: { type: 'success', message: lateCheckout ? 'Late checkout requested.' : 'Reservation notes saved.' },
      }));
    } catch (err) {
      setReservationFeedback((current) => ({
        ...current,
        [bookingId]: {
          type: 'error',
          message: err instanceof Error ? err.message : 'Could not save reservation notes.',
        },
      }));
    } finally {
      setSavingRequestId(null);
    }
  };

  const handlePrintItinerary = (bookingId: string) => {
    document.body.classList.add('printing-itinerary');
    setPrintingBookingId(bookingId);
    window.requestAnimationFrame(() => window.print());
  };

  const handleRemoveFavorite = async (resortId: string) => {
    setRemovingFavoriteId(resortId);
    setFavoriteError('');
    try {
      const result = await apiRequest<{ favorites: Resort[] }>(`/guest/favorites/${resortId}`, {
        method: 'DELETE',
      });
      setFavoriteResorts(result.favorites);
    } catch (err) {
      setFavoriteError(err instanceof Error ? err.message : 'Could not remove favorite resort.');
    } finally {
      setRemovingFavoriteId(null);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!confirm('Cancel this reservation and process a full refund?')) return;
    try {
      await apiRequest(`/bookings/${bookingId}/cancel`, { method: 'POST' });
      await loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Cancellation failed');
    }
  };

  const handleCreateServiceRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBookingId) return;
    setSubmittingReq(true);
    try {
      await apiRequest('/guest-services', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: activeBookingId,
          category,
          title,
          notes,
          priority,
        }),
      });
      setTitle('');
      setNotes('');
      await loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not submit request');
    } finally {
      setSubmittingReq(false);
    }
  };

  const activeStays = bookings.filter((b) => ['confirmed', 'checked_in'].includes(b.status));
  const totalSpend = bookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + b.pricingBreakdown.totalAmount, 0);
  const totalNights = bookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + b.nights, 0);
  const printingBooking = bookings.find((booking) => booking._id === printingBookingId);

  return (
    <DashboardShell
      badge="Dashboard 1 • Guest Portal"
      title={`Welcome, ${user?.fullName || 'Guest'}`}
      subtitle="Manage your resort reservations, digital itineraries, and personal concierge requests."
      actions={
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full bg-[#0F2926] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#173D38]"
        >
          <Plus className="h-4 w-4" />
          Book New Stay
        </Link>
      }
    >
      {printingBooking &&
        createPortal(
          <section
            className="print-itinerary"
            aria-labelledby={`print-itinerary-title-${printingBooking._id}`}
          >
            <p className="itinerary-brand">Aurelia Resorts</p>
            <h1 id={`print-itinerary-title-${printingBooking._id}`}>Stay itinerary</h1>
            <p className="itinerary-booking-code">
              Booking code <strong>{printingBooking.bookingCode}</strong>
            </p>

            <h2>Resort</h2>
            <p>{printingBooking.resortId?.name || 'Resort'}</p>

            <dl className="itinerary-details">
              <div>
                <dt>Check-in</dt>
                <dd>{formatDateShort(printingBooking.checkIn)}</dd>
              </div>
              <div>
                <dt>Check-out</dt>
                <dd>{formatDateShort(printingBooking.checkOut)}</dd>
              </div>
              <div>
                <dt>Guests</dt>
                <dd>
                  {printingBooking.guestsCount}{' '}
                  {printingBooking.guestsCount === 1 ? 'guest' : 'guests'}
                </dd>
              </div>
              <div>
                <dt>Room</dt>
                <dd>
                  {printingBooking.roomTypeId?.name || 'Room'} · Unit{' '}
                  {printingBooking.roomId?.roomNumber || '—'}
                </dd>
              </div>
            </dl>

            <h2>Add-ons</h2>
            {printingBooking.addOns.length > 0 ? (
              <ul className="itinerary-addons">
                {printingBooking.addOns.map((addOn) => (
                  <li key={addOn.code}>
                    {addOn.name}
                    {addOn.quantity > 1 ? ` × ${addOn.quantity}` : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No add-ons selected.</p>
            )}

            <p className="itinerary-total">
              Total{' '}
              <strong>{formatCurrencyExact(printingBooking.pricingBreakdown.totalAmount)}</strong>
            </p>
          </section>,
          document.body
        )}

      <section className="mb-8 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
        <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">Your Profile</h2>
        <p className="mt-1 text-xs text-stone-600">
          Update the name and phone number on your account.
        </p>
        <form
          onSubmit={handleUpdateProfile}
          className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <div>
            <label
              htmlFor="guest-profile-name"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
            >
              Full name
            </label>
            <input
              id="guest-profile-name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={profileFullName}
              onChange={(e) => setProfileFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-[#0F2926] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="guest-profile-phone"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
            >
              Phone
            </label>
            <input
              id="guest-profile-phone"
              type="tel"
              maxLength={30}
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-[#0F2926] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-full bg-[#0F2926] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173D38] disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
        {profileFeedback && (
          <p
            role={profileFeedback.type === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`mt-3 text-sm ${
              profileFeedback.type === 'error' ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {profileFeedback.message}
          </p>
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Active & Upcoming Stays"
          value={activeStays.length}
          subtitle="Confirmed or checked-in"
          icon={<CalendarCheck className="h-5 w-5" />}
        />
        <KpiCard
          label="Total Nights Reserved"
          value={totalNights}
          subtitle="Across Aurelia portfolio"
          icon={<Sparkles className="h-5 w-5" />}
          accent="gold"
        />
        <KpiCard
          label="Total Stay Value"
          value={formatCurrencyExact(totalSpend)}
          subtitle="Excluding refunded stays"
          icon={<CreditCard className="h-5 w-5" />}
          accent="slate"
        />
        <KpiCard
          label="Concierge Requests"
          value={requests.filter((r) => r.status !== 'resolved').length}
          subtitle="Open or in progress"
          icon={<ConciergeBell className="h-5 w-5" />}
          accent="rose"
        />
      </div>

      {error && (
        <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {user?.role === 'guest' && (
        <section className="mt-8" aria-labelledby="guest-favorite-resorts-heading">
          <div className="mb-4 flex items-center gap-2">
            <Heart className="h-5 w-5 text-[#9E7840]" />
            <h2
              id="guest-favorite-resorts-heading"
              className="font-serif-display text-2xl font-bold text-[#0F2926]"
            >
              Favorite Resorts
            </h2>
          </div>
          {loading ? (
            <div className="h-32 animate-pulse rounded-2xl bg-stone-200/70" />
          ) : (
            <>
              {favoriteError && (
                <p
                  role="alert"
                  className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
                >
                  Could not load or update your favorite resorts: {favoriteError}
                </p>
              )}
              {favoriteResorts.length === 0 ? (
                favoriteError ? null : (
                  <div className="rounded-3xl border border-stone-200 bg-white p-8 text-center">
                    <p className="text-sm text-stone-600">You haven&apos;t saved any resorts yet.</p>
                    <Link
                      to="/"
                      className="mt-3 inline-block text-sm font-semibold text-[#0F2926] underline"
                    >
                      Explore resorts
                    </Link>
                  </div>
                )
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {favoriteResorts.map((resort) => (
                    <article
                      key={resort._id}
                      className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs"
                    >
                      <Link to={`/resorts/${resort.slug}`} className="block">
                        <img src={resort.heroImage} alt="" className="h-36 w-full object-cover" />
                        <div className="p-4">
                          <h3 className="font-semibold text-[#0F2926]">{resort.name}</h3>
                          <p className="mt-1 text-xs text-stone-600">
                            {resort.location}, {resort.country}
                          </p>
                        </div>
                      </Link>
                      <div className="px-4 pb-4">
                        <button
                          type="button"
                          onClick={() => handleRemoveFavorite(resort._id)}
                          disabled={removingFavoriteId !== null}
                          aria-label={`Remove ${resort.name} from favorites`}
                          className="rounded-full border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                        >
                          {removingFavoriteId === resort._id ? 'Removing...' : 'Remove favorite'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left: Reservations List */}
        <div className="space-y-4 lg:col-span-7">
          <h2 className="font-serif-display text-2xl font-bold text-[#0F2926]">
            Your Reservations
          </h2>

          {loading ? (
            <div className="h-48 animate-pulse rounded-2xl bg-stone-200/70" />
          ) : bookings.length === 0 ? (
            <div className="rounded-3xl border border-stone-200 bg-white p-10 text-center">
              <p className="text-stone-600">You don&apos;t have any reservations yet.</p>
              <Link
                to="/"
                className="mt-4 inline-block rounded-full bg-[#0F2926] px-5 py-2 text-xs font-semibold text-white"
              >
                Explore Resorts
              </Link>
            </div>
          ) : (
            bookings.map((b) => (
              <div
                key={b._id}
                className="overflow-hidden rounded-3xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#9E7840]">
                        {b.bookingCode}
                      </span>
                      <StatusBadge status={b.status} />
                      <StatusBadge status={b.paymentStatus} />
                    </div>
                    <h3 className="mt-1.5 font-serif-display text-xl font-bold text-[#0F2926]">
                      {b.resortId?.name}
                    </h3>
                    <p className="text-sm font-medium text-stone-700">
                      {b.roomTypeId?.name} • Unit {b.roomId?.roomNumber}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-[#0F2926]">
                      {formatCurrencyExact(b.pricingBreakdown.totalAmount)}
                    </p>
                    <p className="text-xs text-stone-500">{b.nights} nights incl. tax</p>
                    <button
                      type="button"
                      onClick={() => handlePrintItinerary(b._id)}
                      aria-label={`Print itinerary for booking ${b.bookingCode}`}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print itinerary
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-[#FAF8F5] p-3.5 text-xs text-stone-700 sm:grid-cols-3">
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-stone-400">
                      Check-In
                    </span>
                    <strong>{formatDateShort(b.checkIn)}</strong>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-stone-400">
                      Check-Out
                    </span>
                    <strong>{formatDateShort(b.checkOut)}{b.lateCheckoutStatus === 'approved' && ` · ${b.requestedCheckoutTime}`}</strong>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-stone-400">
                      Guests
                    </span>
                    <strong>{b.guestsCount} Guests</strong>
                  </div>
                </div>

                {b.addOns.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {b.addOns.map((a) => (
                      <span
                        key={a.code}
                        className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800"
                      >
                        + {a.name}
                      </span>
                    ))}
                  </div>
                )}

                {b.status === 'checked_in' && (b.lateCheckoutStatus ? (
                  <p className="mt-4 text-sm">Late checkout at {b.requestedCheckoutTime} · <StatusBadge status={b.lateCheckoutStatus} /></p>
                ) : (
                  <form className="mt-4 flex flex-wrap items-center gap-2 text-sm" onSubmit={e => handleBookingRequest(e, b._id, true)}>
                    <label>Late checkout after {b.resortId?.checkOutTime}
                      <input required type="time" name="requestedCheckoutTime" className="ml-2 rounded-lg border border-stone-300 p-2" />
                    </label>
                    <button disabled={savingRequestId === b._id} className="rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white">Request late checkout</button>
                  </form>
                ))}
                {['confirmed', 'checked_in'].includes(b.status) ? (
                  <form
                    onSubmit={(e) => handleBookingRequest(e, b._id)}
                    className="mt-4 border-t border-stone-100 pt-3"
                  >
                    <label
                      htmlFor={`special-requests-${b._id}`}
                      className="block text-xs font-semibold uppercase tracking-wider text-stone-500"
                    >
                      Special requests / arrival notes
                    </label>
                    <textarea
                      id={`special-requests-${b._id}`}
                      rows={2}
                      maxLength={500}
                      disabled={savingRequestId !== null}
                      value={specialRequestDrafts[b._id] ?? ''}
                      onChange={(e) => {
                        setSpecialRequestDrafts((current) => ({
                          ...current,
                          [b._id]: e.target.value,
                        }));
                        setReservationFeedback((current) => ({ ...current, [b._id]: null }));
                      }}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-[#0F2926] focus:outline-none disabled:bg-stone-100"
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-stone-500">
                        {specialRequestDrafts[b._id]?.length ?? 0}/500 characters
                      </p>
                      <button
                        type="submit"
                        disabled={savingRequestId !== null}
                        className="rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50"
                      >
                        {savingRequestId === b._id ? 'Saving...' : 'Save notes'}
                      </button>
                    </div>
                    {reservationFeedback[b._id] && (
                      <p
                        role={reservationFeedback[b._id]?.type === 'error' ? 'alert' : 'status'}
                        aria-live="polite"
                        className={`mt-2 text-xs ${
                          reservationFeedback[b._id]?.type === 'error'
                            ? 'text-rose-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {reservationFeedback[b._id]?.message}
                      </p>
                    )}
                  </form>
                ) : (
                  b.specialRequests && (
                    <p className="mt-2.5 text-xs italic text-stone-500">
                      Note: &ldquo;{b.specialRequests}&rdquo;
                    </p>
                  )
                )}

                {b.status === 'confirmed' && (
                  <div className="mt-4 flex justify-end border-t border-stone-100 pt-3">
                    <button
                      onClick={() => handleCancelBooking(b._id)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel Reservation
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Right: Concierge & Service Requests */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Request Concierge or Housekeeping
            </h2>
            <p className="mt-1 text-xs text-stone-600">
              Send a live request directly to the Front-Desk & Resort Operations team.
            </p>

            <form onSubmit={handleCreateServiceRequest} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Reservation
                </label>
                <select
                  value={activeBookingId}
                  onChange={(e) => setActiveBookingId(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-[#0F2926] focus:outline-none"
                >
                  <option value="">Select active stay...</option>
                  {bookings
                    .filter((b) => b.status !== 'cancelled')
                    .map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.bookingCode} — {b.resortId?.name} (Unit {b.roomId?.roomNumber})
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as typeof category)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="concierge">Concierge</option>
                    <option value="housekeeping">Housekeeping</option>
                    <option value="spa">Spa & Wellness</option>
                    <option value="dining">In-Villa Dining</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as typeof priority)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Request Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Sunset Yacht Charter or Extra Pillows"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-[#0F2926] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Details
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Preferred time or special instructions..."
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-[#0F2926] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReq || !activeBookingId}
                className="w-full rounded-full bg-[#0F2926] py-2.5 text-sm font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
              >
                {submittingReq ? 'Sending to Front Desk...' : 'Submit Service Request'}
              </button>
            </form>
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
            <h3 className="font-serif-display text-lg font-bold text-[#0F2926]">
              Your Service Tickets
            </h3>
            <div className="mt-4 space-y-3">
              {requests.length === 0 ? (
                <p className="text-xs text-stone-500">No service requests submitted yet.</p>
              ) : (
                requests.map((r) => {
                  const currentStep = SERVICE_REQUEST_STEPS.findIndex(
                    (step) => step.status === r.status
                  );

                  return (
                    <div
                      key={r._id}
                      className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9E7840]">
                            {r.category}
                          </span>
                          <StatusBadge status={r.priority} />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={r.status} />
                          <time
                            dateTime={r.createdAt}
                            className="text-[11px] text-stone-500"
                          >
                            Requested {formatDateShort(r.createdAt)}
                          </time>
                        </div>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#0F2926]">{r.title}</p>
                      {r.notes && <p className="mt-0.5 text-xs text-stone-600">{r.notes}</p>}
                      <p className="mt-1 text-[11px] text-stone-500">
                        Reservation:{' '}
                        <span className="font-medium text-stone-700">
                          {r.bookingId?.bookingCode || 'Unavailable'}
                        </span>
                      </p>
                      <ol
                        aria-label={`Request progress: ${r.status.replace(/_/g, ' ')}`}
                        className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-stone-200 pt-2"
                      >
                        {SERVICE_REQUEST_STEPS.map((step, index) => (
                          <li
                            key={step.status}
                            aria-current={index === currentStep ? 'step' : undefined}
                            className={`flex items-center gap-1.5 text-[11px] ${
                              index === currentStep
                                ? 'font-semibold text-[#0F2926]'
                                : index < currentStep
                                  ? 'text-emerald-700'
                                  : 'text-stone-400'
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                index <= currentStep ? 'bg-emerald-600' : 'bg-stone-300'
                              }`}
                            />
                            {step.label}
                          </li>
                        ))}
                      </ol>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
