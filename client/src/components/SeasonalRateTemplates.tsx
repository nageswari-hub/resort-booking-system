import { useEffect, useState } from 'react';
import { BookmarkPlus, Pencil, Play, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { toDateInputValue } from '../lib/format';
import { RoomType } from '../types';

interface RateTemplateItem {
  _id: string;
  name: string;
  description: string;
  multiplier: number;
  fixedAdjustment: number;
  status: 'draft' | 'active' | 'inactive';
}

interface ApplyPreviewResponse {
  preview: boolean;
  templateName?: string;
  rulesToCreate?: Array<{ roomTypeId: string | null; title: string; startDate: string; endDate: string; multiplier: number }>;
  conflicts?: Array<{ id: string; title: string; startDate: string; endDate: string; multiplier: number }>;
}

export function SeasonalRateTemplates({
  resortId,
  roomTypes,
  onApplied,
}: {
  resortId?: string;
  roomTypes: RoomType[];
  onApplied?: () => void;
}) {
  const [templates, setTemplates] = useState<RateTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [multiplier, setMultiplier] = useState('1.2');
  const [fixedAdjustment, setFixedAdjustment] = useState('0');
  const [status, setStatus] = useState<'draft' | 'active' | 'inactive'>('draft');
  const [submitting, setSubmitting] = useState(false);

  const [applyingTemplate, setApplyingTemplate] = useState<RateTemplateItem | null>(null);
  const [selectedRoomTypeIds, setSelectedRoomTypeIds] = useState<string[]>([]);
  const [applyStart, setApplyStart] = useState(toDateInputValue(1));
  const [applyEnd, setApplyEnd] = useState(toDateInputValue(15));
  const [previewData, setPreviewData] = useState<ApplyPreviewResponse | null>(null);
  const [applyLoading, setApplyLoading] = useState(false);

  const loadTemplates = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = resortId ? `?resortId=${resortId}` : '';
      const res = await apiRequest<{ templates: RateTemplateItem[] }>(`/manager/rate-templates${qs}`);
      setTemplates(res.templates);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load rate templates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, [resortId]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setMultiplier('1.2');
    setFixedAdjustment('0');
    setStatus('draft');
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        resortId,
        name: name.trim(),
        description: description.trim(),
        multiplier: Number(multiplier),
        fixedAdjustment: Number(fixedAdjustment),
        status,
      };
      if (editingId) {
        await apiRequest(`/manager/rate-templates/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/manager/rate-templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      resetForm();
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      await apiRequest(`/manager/rate-templates/${id}`, { method: 'DELETE' });
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete template.');
    }
  };

  const handlePreviewOrApply = async (confirm: boolean) => {
    if (!applyingTemplate) return;
    setError('');
    setApplyLoading(true);
    try {
      const res = await apiRequest<ApplyPreviewResponse>(
        `/manager/rate-templates/${applyingTemplate._id}/apply`,
        {
          method: 'POST',
          body: JSON.stringify({
            roomTypeIds: selectedRoomTypeIds,
            startDate: applyStart,
            endDate: applyEnd,
            confirm,
          }),
        }
      );
      if (confirm) {
        setApplyingTemplate(null);
        setPreviewData(null);
        onApplied?.();
      } else {
        setPreviewData(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply template.');
    } finally {
      setApplyLoading(false);
    }
  };

  return (
    <div id="rate-templates" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex items-center gap-2">
        <BookmarkPlus className="h-5 w-5 text-[#9E7840]" />
        <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
          Reusable Seasonal Rate Templates
        </h2>
      </div>
      <p className="mt-0.5 text-xs text-stone-500">
        Save rate templates and preview conflicts before explicitly activating pricing rules.
      </p>

      <form onSubmit={handleSaveTemplate} className="mt-4 grid gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-4">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Template name (e.g. Festive Peak)"
          className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <input
          type="number"
          step="0.05"
          min="0.3"
          max="5"
          required
          value={multiplier}
          onChange={(e) => setMultiplier(e.target.value)}
          placeholder="Multiplier"
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as 'draft' | 'active' | 'inactive')}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description (optional)"
          className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <input
          type="number"
          value={fixedAdjustment}
          onChange={(e) => setFixedAdjustment(e.target.value)}
          placeholder="Fixed +/- ($)"
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <div className="flex items-center justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-full border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Saving...' : editingId ? 'Update Template' : 'Save Template'}
          </button>
        </div>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-2xl bg-stone-100" />
      ) : templates.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No seasonal rate templates saved yet.
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {templates.map((t) => (
            <div
              key={t._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-[#0F2926]">{t.name}</p>
                  <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-stone-700">
                    {t.status}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">
                  ×{t.multiplier} {t.fixedAdjustment ? `+$${t.fixedAdjustment}` : ''}
                  {t.description ? ` • ${t.description}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setApplyingTemplate(t);
                    setPreviewData(null);
                    setSelectedRoomTypeIds([]);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#0F2926] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#173D38] cursor-pointer"
                >
                  <Play className="h-3 w-3" />
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(t._id);
                    setName(t.name);
                    setDescription(t.description || '');
                    setMultiplier(String(t.multiplier));
                    setFixedAdjustment(String(t.fixedAdjustment));
                    setStatus(t.status);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F2926] cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(t._id)}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {applyingTemplate && (
        <div className="mt-4 rounded-2xl border border-[#0F2926]/20 bg-[#FAF8F5] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#0F2926]">
              Apply Template: {applyingTemplate.name}
            </p>
            <button
              type="button"
              onClick={() => {
                setApplyingTemplate(null);
                setPreviewData(null);
              }}
              className="text-xs text-stone-500 hover:text-stone-800 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              type="date"
              value={applyStart}
              onChange={(e) => setApplyStart(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="date"
              value={applyEnd}
              onChange={(e) => setApplyEnd(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
            />
            <select
              multiple
              value={selectedRoomTypeIds}
              onChange={(e) =>
                setSelectedRoomTypeIds(Array.from(e.target.selectedOptions, (o) => o.value))
              }
              className="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {roomTypes.map((rt) => (
                <option key={rt._id} value={rt._id}>
                  {rt.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={applyLoading}
              onClick={() => handlePreviewOrApply(false)}
              className="rounded-full border border-[#0F2926] px-3 py-1.5 text-xs font-semibold text-[#0F2926] cursor-pointer"
            >
              Preview Rules & Conflicts
            </button>
            {previewData && (
              <button
                type="button"
                disabled={applyLoading}
                onClick={() => handlePreviewOrApply(true)}
                className="rounded-full bg-[#0F2926] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Confirm & Activate ({previewData.rulesToCreate?.length ?? 0} rule(s))
              </button>
            )}
          </div>

          {previewData && (
            <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs space-y-1">
              <p className="font-semibold text-[#0F2926]">
                Preview: {previewData.rulesToCreate?.length ?? 0} rule(s) ready •{' '}
                {previewData.conflicts?.length ?? 0} overlapping conflict(s)
              </p>
              {previewData.conflicts?.map((c) => (
                <p key={c.id} className="text-[11px] text-amber-700">
                  Conflict with "{c.title}" ({c.startDate} → {c.endDate}, ×{c.multiplier})
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
