import { useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface BulkRowResult {
  rowNumber: number;
  roomNumber: string;
  floor: number | null;
  roomTypeName: string;
  valid: boolean;
  error: string;
}

interface BulkImportResponse {
  preview: boolean;
  totalRows?: number;
  validCount?: number;
  invalidCount?: number;
  rows?: BulkRowResult[];
  importedCount?: number;
}

export function BulkRoomImport({
  resortId,
  onImported,
}: {
  resortId?: string;
  onImported?: () => void;
}) {
  const [csvContent, setCsvContent] = useState('');
  const [preview, setPreview] = useState<BulkImportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setSuccess('');
    setPreview(null);
    if (file.size > 1024 * 1024) {
      setError('CSV file must be 1MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || '');
      setCsvContent(text);
      setLoading(true);
      try {
        const res = await apiRequest<BulkImportResponse>('/manager/rooms/bulk-import', {
          method: 'POST',
          body: JSON.stringify({ resortId, csvContent: text, confirm: false }),
        });
        setPreview(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to parse CSV.');
      } finally {
        setLoading(false);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirm = async () => {
    if (!csvContent) return;
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<BulkImportResponse>('/manager/rooms/bulk-import', {
        method: 'POST',
        body: JSON.stringify({ resortId, csvContent, confirm: true }),
      });
      setSuccess(`Successfully imported ${res.importedCount ?? 0} rooms.`);
      setPreview(null);
      setCsvContent('');
      onImported?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import rooms.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="bulk-room-import" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Bulk Room Inventory Import
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Columns: <code className="rounded bg-stone-100 px-1">roomNumber,floor,roomType</code> (e.g.{' '}
            <code className="rounded bg-stone-100 px-1">301,3,Oceanfront Suite</code>)
          </p>
        </div>

        <label className="inline-flex items-center gap-1.5 rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173D38] cursor-pointer">
          <Upload className="h-3.5 w-3.5" />
          Upload CSV
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {success}
        </div>
      )}

      {loading && <div className="mt-4 h-24 animate-pulse rounded-2xl bg-stone-100" />}

      {preview && preview.rows && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#0F2926]">
              Preview: {preview.validCount} valid / {preview.invalidCount} invalid (of {preview.totalRows} rows)
            </span>
            {preview.invalidCount === 0 && (preview.validCount ?? 0) > 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={handleConfirm}
                className="rounded-full bg-[#0F2926] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#173D38] cursor-pointer"
              >
                Confirm & Import {preview.validCount} Rooms
              </button>
            )}
          </div>

          <div className="max-h-56 overflow-y-auto rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                  <th className="py-1.5 pr-2">Row</th>
                  <th className="py-1.5 px-2">Room #</th>
                  <th className="py-1.5 px-2">Floor</th>
                  <th className="py-1.5 px-2">Category</th>
                  <th className="py-1.5 pl-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/70">
                {preview.rows.map((r) => (
                  <tr key={r.rowNumber}>
                    <td className="py-1.5 pr-2 text-stone-500">{r.rowNumber}</td>
                    <td className="py-1.5 px-2 font-semibold">{r.roomNumber || '—'}</td>
                    <td className="py-1.5 px-2">{r.floor ?? '—'}</td>
                    <td className="py-1.5 px-2">{r.roomTypeName || '—'}</td>
                    <td className="py-1.5 pl-2">
                      {r.valid ? (
                        <span className="text-emerald-700 font-semibold">Valid</span>
                      ) : (
                        <span className="text-rose-700">{r.error}</span>
                      )}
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
