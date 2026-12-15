import { useEffect, useState } from 'react';
import { Layers, Pencil, Play, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { RoomType } from '../types';
import { AmenitiesSelector } from './AmenitiesSelector';

interface AmenityTemplateItem {
  _id: string;
  name: string;
  description: string;
  amenities: string[];
}

export function AmenityTemplates({
  resortId,
  roomTypes,
  onApplied,
}: {
  resortId?: string;
  roomTypes: RoomType[];
  onApplied?: () => void;
}) {
  const [templates, setTemplates] = useState<AmenityTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [amenities, setAmenities] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [applying, setApplying] = useState<AmenityTemplateItem | null>(null);
  const [selectedRoomTypeIds, setSelectedRoomTypeIds] = useState<string[]>([]);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [applyLoading, setApplyLoading] = useState(false);

  const loadTemplates = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = resortId ? `?resortId=${resortId}` : '';
      const res = await apiRequest<{ templates: AmenityTemplateItem[] }>(
        `/manager/amenity-templates${qs}`
      );
      setTemplates(res.templates);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load amenity templates.');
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
    setAmenities([]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Template name must be at least 2 characters.');
      return;
    }
    if (amenities.length === 0) {
      setError('Please select at least one amenity.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        resortId,
        name: name.trim(),
        description: description.trim(),
        amenities,
      };
      if (editingId) {
        await apiRequest(`/manager/amenity-templates/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/manager/amenity-templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      resetForm();
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save amenity template.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      await apiRequest(`/manager/amenity-templates/${id}`, { method: 'DELETE' });
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete amenity template.');
    }
  };

  const handleApply = async () => {
    if (!applying || selectedRoomTypeIds.length === 0) {
      setError('Select at least one room category.');
      return;
    }
    if (
      mode === 'replace' &&
      !window.confirm('Replace existing amenities on selected categories with this template?')
    ) {
      return;
    }
    setApplyLoading(true);
    setError('');
    try {
      await apiRequest(`/manager/amenity-templates/${applying._id}/apply`, {
        method: 'POST',
        body: JSON.stringify({
          roomTypeIds: selectedRoomTypeIds,
          mode,
          confirm: true,
        }),
      });
      setApplying(null);
      setSelectedRoomTypeIds([]);
      onApplied?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply amenity template.');
    } finally {
      setApplyLoading(false);
    }
  };

  return (
    <div id="amenity-templates" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex items-center gap-2">
        <Layers className="h-5 w-5 text-[#9E7840]" />
        <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
          Room-Type Amenity Templates
        </h2>
      </div>
      <p className="mt-0.5 text-xs text-stone-500">
        Create reusable amenity sets and apply them to selected room categories.
      </p>

      <form onSubmit={handleSave} className="mt-4 space-y-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Template name (e.g. Executive Suite Pack)"
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
          />
        </div>
        <AmenitiesSelector selected={amenities} onChange={setAmenities} />
        <div className="flex justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-[#0F2926] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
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
          No amenity templates saved yet.
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {templates.map((t) => (
            <div
              key={t._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3"
            >
              <div>
                <p className="text-xs font-bold text-[#0F2926]">{t.name}</p>
                <p className="text-[11px] text-stone-500">
                  {t.amenities.join(', ')}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setApplying(t);
                    setSelectedRoomTypeIds([]);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#0F2926] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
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
                    setAmenities(t.amenities);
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

      {applying && (
        <div className="mt-4 rounded-2xl border border-[#0F2926]/20 bg-[#FAF8F5] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#0F2926]">Apply "{applying.name}"</p>
            <button
              type="button"
              onClick={() => setApplying(null)}
              className="text-xs text-stone-500 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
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
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as 'merge' | 'replace')}
              className="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="merge">Merge with existing amenities</option>
              <option value="replace">Replace existing amenities</option>
            </select>
          </div>
          <button
            type="button"
            disabled={applyLoading}
            onClick={handleApply}
            className="rounded-full bg-[#0F2926] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            {applyLoading ? 'Applying...' : 'Confirm & Apply'}
          </button>
        </div>
      )}
    </div>
  );
}
