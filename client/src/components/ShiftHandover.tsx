import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { formatDateShort } from '../lib/format';

const categories = {
  pending_task: 'Pending task',
  guest_request: 'Guest request',
  operational_issue: 'Operational issue',
};

interface HandoverNote {
  _id: string;
  category: keyof typeof categories;
  note: string;
  authorName: string;
  createdAt: string;
}

export function ShiftHandover({ resortId }: { resortId: string }) {
  const [notes, setNotes] = useState<HandoverNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const path = `/staff/handover-notes?resortId=${encodeURIComponent(resortId)}`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<{ notes: HandoverNote[] }>(path)
      .then(result => { if (active) setNotes(result.notes); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, revision]);

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const note = String(fields.get('note') || '').trim();
    if (!note) return setError('Enter a handover note.');
    setSaving(true);
    setError('');
    try {
      const result = await apiRequest<{ note: HandoverNote }>(path, {
        method: 'POST', body: JSON.stringify({ category: fields.get('category'), note }),
      });
      setNotes(current => [result.note, ...current]);
      form.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this note.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Shift handover" className="mt-6 grid items-start gap-5 md:grid-cols-[2fr_3fr]">
      <form onSubmit={save} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 text-sm text-[#0F2926] shadow-xs">
        <h2 className="text-lg font-semibold">New handover note</h2>
        <label className="block font-semibold">Category
          <select name="category" disabled={saving} className="mt-2 block w-full rounded-full border border-stone-300 px-3 py-2 font-normal">
            {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="block font-semibold">Note
          <textarea name="note" required maxLength={1000} rows={4} disabled={saving}
            placeholder="What should the next shift follow up on?"
            className="mt-2 block w-full rounded-xl border border-stone-300 p-3 font-normal" />
        </label>
        {error && <p role="alert" className="text-rose-700">{error}</p>}
        <button disabled={loading || saving} className="cursor-pointer rounded-full bg-[#0F2926] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50">
          {saving ? 'Saving…' : 'Save note'}
        </button>
      </form>
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#0F2926]">Shift notes</h2>
          <button disabled={loading || saving} onClick={() => setRevision(n => n + 1)}
            className="cursor-pointer text-xs font-semibold text-stone-600 hover:underline">{loading ? 'Loading…' : 'Refresh'}</button>
        </div>
        {!loading && !error && !notes.length && <p className="mt-3 text-sm text-stone-600">No handover notes yet.</p>}
        <ol className="max-h-96 divide-y divide-stone-200 overflow-y-auto">
          {notes.map(item => (
            <li key={item._id} className="py-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#9E7840]">{categories[item.category]}</p>
              <p className="my-2 whitespace-pre-wrap break-words text-sm text-[#0F2926]">{item.note}</p>
              <p className="text-xs text-stone-600">{item.authorName} · <time dateTime={item.createdAt}>
                {formatDateShort(item.createdAt)} {item.createdAt.slice(11, 16)} UTC
              </time></p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
