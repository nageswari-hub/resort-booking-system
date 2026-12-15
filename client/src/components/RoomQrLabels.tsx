import { useEffect, useState } from 'react';
import { Download, Printer, QrCode } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface RoomQrLabel {
  roomId: string;
  lookupCode: string;
  qrPayload: string;
  roomNumber: string;
  floor: number;
  roomTypeName: string;
}

function renderDeterministicQrSvg(payload: string, size = 96): string {
  const cells = 11;
  const cellSize = Math.floor(size / cells);
  let rects = '';
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const isFinder =
        (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);
      const bit = isFinder || (((hash >> ((r * cells + c) % 24)) ^ (r * 7 + c * 13)) & 1) === 1;
      if (bit) {
        rects += `<rect x="${c * cellSize}" y="${r * cellSize}" width="${cellSize}" height="${cellSize}" fill="#0F2926"/>`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="#ffffff"/>${rects}</svg>`;
}

export function RoomQrLabels({ resortId }: { resortId?: string }) {
  const [labels, setLabels] = useState<RoomQrLabel[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const qs = resortId ? `?resortId=${resortId}` : '';
        const res = await apiRequest<{ labels: RoomQrLabel[] }>(`/manager/room-qr-labels${qs}`);
        if (active) setLabels(res.labels);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load room QR labels.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleDownload = (label: RoomQrLabel) => {
    const svg = renderDeterministicQrSvg(label.qrPayload, 180);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `room-${label.roomNumber}-${label.lookupCode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const displayLabels =
    selectedIds.length > 0 ? labels.filter((l) => selectedIds.includes(l.roomId)) : labels;

  return (
    <div id="room-qr-labels" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Room QR Lookup Labels
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Non-secret room identifiers for staff scanning ({selectedIds.length || labels.length} selected).
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173D38] cursor-pointer print:hidden"
        >
          <Printer className="h-3.5 w-3.5" />
          Print Selected Labels
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-32 animate-pulse rounded-2xl bg-stone-100" />
      ) : labels.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No active rooms available for QR label generation.
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {displayLabels.map((label) => {
            const svgMarkup = renderDeterministicQrSvg(label.qrPayload, 88);
            return (
              <div
                key={label.roomId}
                className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3"
              >
                <div
                  className="shrink-0 rounded-xl border border-stone-200 bg-white p-1.5"
                  dangerouslySetInnerHTML={{ __html: svgMarkup }}
                />
                <div className="min-w-0 flex-1">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#0F2926] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(label.roomId)}
                      onChange={() => toggleId(label.roomId)}
                      className="rounded border-stone-300 text-[#0F2926] print:hidden"
                    />
                    Room {label.roomNumber}
                  </label>
                  <p className="truncate text-[11px] text-stone-500">
                    {label.roomTypeName} • Floor {label.floor}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-stone-600">{label.lookupCode}</p>
                  <button
                    type="button"
                    onClick={() => handleDownload(label)}
                    className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#0F2926] hover:bg-stone-100 cursor-pointer print:hidden"
                  >
                    <Download className="h-3 w-3" />
                    Download SVG
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
