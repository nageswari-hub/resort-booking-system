import { useState } from 'react';
import {
  Bath,
  BellRing,
  Car,
  Check,
  Coffee,
  Dumbbell,
  Eye,
  Plus,
  Search,
  Sparkles,
  Sun,
  Tv,
  Waves,
  Wifi,
  Wind,
  Wine,
  X,
} from 'lucide-react';

export const PREDEFINED_AMENITIES = [
  'Free Wi-Fi',
  'Air Conditioning',
  'Television',
  'Mini Bar',
  'Swimming Pool Access',
  'Balcony',
  'Room Service',
  'Complimentary Breakfast',
  'Private Bathroom',
  'Parking',
  'Gym Access',
  'Sea View',
] as const;

export function getAmenityIcon(name: string) {
  const key = name.trim().toLowerCase();
  if (key.includes('wi-fi') || key.includes('wifi')) return Wifi;
  if (key.includes('air') || key.includes('ac')) return Wind;
  if (key.includes('television') || key.includes('tv')) return Tv;
  if (key.includes('mini bar') || key.includes('bar')) return Wine;
  if (key.includes('pool')) return Waves;
  if (key.includes('balcony') || key.includes('terrace')) return Sun;
  if (key.includes('room service')) return BellRing;
  if (key.includes('breakfast')) return Coffee;
  if (key.includes('bathroom') || key.includes('bath')) return Bath;
  if (key.includes('parking')) return Car;
  if (key.includes('gym') || key.includes('fitness')) return Dumbbell;
  if (key.includes('sea view') || key.includes('ocean')) return Eye;
  return Sparkles;
}

interface AmenitiesSelectorProps {
  selected: string[];
  onChange: (next: string[]) => void;
}

export function AmenitiesSelector({ selected, onChange }: AmenitiesSelectorProps) {
  const [search, setSearch] = useState('');
  const [customAmenity, setCustomAmenity] = useState('');
  const [customError, setCustomError] = useState('');

  const isSelected = (name: string) =>
    selected.some((item) => item.trim().toLowerCase() === name.trim().toLowerCase());

  const toggleAmenity = (name: string) => {
    if (isSelected(name)) {
      onChange(selected.filter((item) => item.trim().toLowerCase() !== name.trim().toLowerCase()));
    } else {
      onChange([...selected, name]);
    }
  };

  const handleAddCustom = () => {
    setCustomError('');
    const trimmed = customAmenity.trim();
    if (trimmed.length < 2) {
      setCustomError('Amenity name must be at least 2 characters.');
      return;
    }
    if (trimmed.length > 60) {
      setCustomError('Amenity name must be 60 characters or less.');
      return;
    }
    if (isSelected(trimmed)) {
      setCustomError(`"${trimmed}" is already added.`);
      return;
    }
    onChange([...selected, trimmed]);
    setCustomAmenity('');
  };

  const filteredPredefined = PREDEFINED_AMENITIES.filter((item) =>
    item.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="space-y-2.5 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
          Amenities ({selected.length} selected)
        </span>
        <div className="relative flex-1 max-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter amenities..."
            className="w-full rounded-xl border border-stone-300 bg-white pl-7 pr-2.5 py-1 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {filteredPredefined.map((item) => {
          const Icon = getAmenityIcon(item);
          const active = isSelected(item);
          return (
            <button
              key={item}
              type="button"
              onClick={() => toggleAmenity(item)}
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-medium transition cursor-pointer ${
                active
                  ? 'border-[#0F2926] bg-[#0F2926] text-white'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate flex-1">{item}</span>
              {active && <Check className="h-3 w-3 shrink-0" />}
            </button>
          );
        })}
      </div>

      <div className="flex gap-1.5">
        <input
          type="text"
          value={customAmenity}
          onChange={(e) => setCustomAmenity(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustom();
            }
          }}
          placeholder="Add custom amenity (e.g. Private Butler)"
          className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
        />
        <button
          type="button"
          onClick={handleAddCustom}
          className="inline-flex items-center gap-1 rounded-xl bg-[#0F2926] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173D38] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>
      {customError && <p className="text-[11px] text-red-600">{customError}</p>}

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-stone-200">
          {selected.map((item) => {
            const Icon = getAmenityIcon(item);
            return (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#0F2926]"
              >
                <Icon className="h-3 w-3 text-[#9E7840]" />
                {item}
                <button
                  type="button"
                  onClick={() => toggleAmenity(item)}
                  className="ml-0.5 rounded-full text-stone-400 hover:text-red-600 cursor-pointer"
                  title={`Remove ${item}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
