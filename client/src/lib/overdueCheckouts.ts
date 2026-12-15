export interface CheckoutDeadline {
  _id: string;
  guestName?: string;
  roomNumber?: string;
  due: string;
}

export function overdueCheckouts(deadlines: CheckoutDeadline[], now: Date) {
  return overdueItems(deadlines, now);
}

export function overdueItems<T extends { due: string }>(deadlines: T[], now: Date) {
  return deadlines
    .map(stay => ({ ...stay, elapsed: now.getTime() - Date.parse(stay.due) }))
    .filter(stay => stay.elapsed > 0)
    .sort((a, b) => b.elapsed - a.elapsed)
    .map(stay => {
      const minutes = Math.floor(stay.elapsed / 60000);
      const hours = Math.floor(minutes / 60);
      const duration = minutes === 0 ? '<1 min' : hours ? `${hours}h ${minutes % 60}m` : `${minutes} min`;
      return { ...stay, duration };
    });
}
