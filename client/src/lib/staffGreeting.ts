import type { User } from '../types';

export function staffGreeting(
  user: Partial<Pick<User, 'fullName' | 'assignedResortId'>> | null,
  resorts: { _id: string; name: string }[] = [],
  now = new Date(),
) {
  const hour = now.getHours();
  const period = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const name = user?.fullName?.trim();
  const assignedId = user?.assignedResortId;
  const resort = assignedId
    ? resorts.find(item => item._id === assignedId)?.name?.trim() || 'Resort unavailable'
    : 'No resort assigned';
  const date = now.toLocaleDateString('en-GB', { dateStyle: 'full' });

  return {
    title: `Good ${period}${name ? ', ' + name : ''}!`,
    subtitle: `${date} • ${resort}`,
  };
}
