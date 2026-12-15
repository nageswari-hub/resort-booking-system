import { useState } from 'react';
import { CheckSquare } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { RoomType, RoomUnit } from '../types';

interface BulkEditItem {
  roomId: string;
  roomNumber: string;
  canUpdate: boolean;
  affectedBookings: string[];
  reason?: string;
}

interface BulkEditResponse {
  preview: boolean;
  totalSelected?: number;
  eligibleCount?: number;
  conflictCount?: number;
  updatedCount?: number;
  failedCount?: number;
  items: BulkEditItem[];
}

export function BulkRoomEdit({
  resortId,
  rooms,
  roomTypes,
  onUpdated,
}: {
  resortId?: string;
  rooms: RoomUnit[];
  roomTypes: RoomType[];
  onUpdated?: () => void;
}) {
  const [searchNum, setSearchNum] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterFloor, setFilterFloor] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [newStatus, setNewStatus] = useState('');
  const [newRoomTypeId, setNewRoomTypeId] = useState('');
  const [newFloor, setNewFloor] = useState('');
  const [newActive, setNewActive] = useState<'unchanged' | 'true' | 'false'>('unchanged');

  const [preview, setPreview] = useState<BulkEditResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const filteredRooms = rooms.filter((r) => {
    const rtId = typeof r.roomTypeId === 'object' && r.roomTypeId ? r.roomTypeId._id : r.roomTypeId;
    if (searchNum && !r.roomNumber.toLowerCase().includes(searchNum.trim().toLowerCase())) return false;
    if (filterType && rtId !== filterType) return false;
    if (filterFloor && String(r.floor) !== filterFloor) return false;
    if (filterStatus && r.housekeepingStatus !== filterStatus) return false;
    return true;
  });

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const buildUpdates = () => {
    const updates: Record<string, unknown> = {};
    if (newStatus) updates.housekeepingStatus = newStatus;
    if (newRoomTypeId) updates.roomTypeId = newRoomTypeId;
    if (newFloor) updates.floor = Number(newFloor);
    if (newActive !== 'unchanged') updates.isActive = newActive === 'true';
    return updates;
  };

  const handlePreviewOrApply = async (confirm: boolean) => {
    setError('');
    setSuccess('');
    if (selectedIds.length === 0) {
      setError('Please select at least one room.');
      return;
    }
    const updates = buildUpdates();
    if (Object.keys(updates).length === 0) {
      setError('Please choose at least one field to update.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<BulkEditResponse>('/manager/rooms/bulk-edit', {
        method: 'PATCH',
        body: JSON.stringify({
          resortId,
          roomIds: selectedIds,
          updates,
          confirm,
        }),
      });
      if (confirm) {
        setSuccess(
          `Updated ${res.updatedCount ?? 0} room(s)${
            res.failedCount ? `, ${res.failedCount} skipped due to booking conflicts` : ''
          }.`
        );
        setPreview(null);
        setSelectedIds([]);
        onUpdated?.();
      } else {
        setPreview(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process bulk room update.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="bulk-room-edit" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CheckSquare className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Bulk Room Inventory Edit
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            {selectedIds.length} room(s) selected • Preview booking impact before committing.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-4">
        <input
          type="text"
          value={searchNum}
          onChange={(e) => setSearchNum(e.target.value)}
          placeholder="Filter room #..."
          className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
        />
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
        >
          <option value="">All Categories</option>
          {roomTypes.map((rt) => (
            <option key={rt._id} value={rt._id}>
              {rt.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          min={1}
          max={50}
          value={filterFloor}
          onChange={(e) => setFilterFloor(e.target.value)}
          placeholder="Floor..."
          className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
        />
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
        >
          <option value="">All Statuses</option>
          <option value="available">Available</option>
          <option value="occupied">Occupied</option>
          <option value="dirty">Dirty</option>
          <option value="cleaning">Cleaning</option>
          <option value="maintenance">Maintenance</option>
        </select>
      </div>

      <div className="mt-3 max-h-44 overflow-y-auto rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3 space-y-1.5">
        {filteredRooms.length === 0 ? (
          <p className="text-center text-xs text-stone-500 py-3">No rooms match your filters.</p>
        ) : (
          filteredRooms.map((r) => (
            <label
              key={r._id}
              className="flex items-center justify-between rounded-xl bg-white px-3 py-1.5 text-xs cursor-pointer border border-stone-200"
            >
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(r._id)}
                  onChange={() => toggleId(r._id)}
                  className="rounded border-stone-300 text-[#0F2926]"
                />
                <span className="font-semibold text-[#0F2926]">Room {r.roomNumber}</span>
                <span className="text-stone-500">Floor {r.floor}</span>
              </span>
              <span className="text-[11px] capitalize text-stone-500">{r.housekeepingStatus}</span>
            </label>
          ))
        )}
      </div>

      <div className="mt-4 grid gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-4">
        <select
          value={newRoomTypeId}
          onChange={(e) => setNewRoomTypeId(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="">Category (unchanged)</option>
          {roomTypes.map((rt) => (
            <option key={rt._id} value={rt._id}>
              {rt.name}
            </option>
          ))}
        </select>
        <select
          value={newStatus}
          onChange={(e) => setNewStatus(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="">Status (unchanged)</option>
          <option value="available">Available</option>
          <option value="occupied">Occupied</option>
          <option value="dirty">Dirty</option>
          <option value="cleaning">Cleaning</option>
          <option value="maintenance">Maintenance</option>
        </select>
        <input
          type="number"
          min={1}
          max={50}
          value={newFloor}
          onChange={(e) => setNewFloor(e.target.value)}
          placeholder="Floor (unchanged)"
          className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
        />
        <select
          value={newActive}
          onChange={(e) => setNewActive(e.target.value as 'unchanged' | 'true' | 'false')}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="unchanged">Active (unchanged)</option>
          <option value="true">Set Active</option>
          <option value="false">Set Inactive</option>
        </select>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={() => handlePreviewOrApply(false)}
          className="rounded-full border border-[#0F2926] px-4 py-1.5 text-xs font-semibold text-[#0F2926] cursor-pointer"
        >
          Preview Changes & Impact
        </button>
        {preview && (preview.eligibleCount ?? 0) > 0 && (
          <button
            type="button"
            disabled={loading}
            onClick={() => handlePreviewOrApply(true)}
            className="rounded-full bg-[#0F2926] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            Confirm & Apply ({preview.eligibleCount} room(s))
          </button>
        )}
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {success}
        </div>
      )}

      {preview && (
        <div className="mt-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3 text-xs space-y-1">
          <p className="font-semibold text-[#0F2926]">
            Preview: {preview.eligibleCount} eligible • {preview.conflictCount} blocked
          </p>
          {preview.items
            .filter((i) => !i.canUpdate)
            .map((i) => (
              <p key={i.roomId} className="text-[11px] text-rose-700">
                Room {i.roomNumber}: {i.reason}
              </p>
            ))}
        </div>
      )}
    </div>
  );
}
