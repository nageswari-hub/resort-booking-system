export const ACCESSIBILITY_FEATURE_OPTIONS = [
  { value: 'step_free_access', label: 'Step-free room access' },
  { value: 'wheelchair_accessible_room', label: 'Wheelchair-accessible room layout' },
  { value: 'roll_in_shower', label: 'Roll-in shower' },
  { value: 'bathroom_grab_bars', label: 'Bathroom grab bars' },
  { value: 'visual_alerts', label: 'Visual alerts' },
  { value: 'hearing_accessible_alerts', label: 'Hearing-accessible alert devices' },
] as const;

interface AccessibilityFeaturesSelectorProps {
  selected: string[];
  onChange: (features: string[]) => void;
  helpText: string;
}

export function AccessibilityFeaturesSelector({
  selected,
  onChange,
  helpText,
}: AccessibilityFeaturesSelectorProps) {
  const toggleFeature = (feature: string, checked: boolean) => {
    onChange(
      checked
        ? [...selected, feature]
        : selected.filter((selectedFeature) => selectedFeature !== feature)
    );
  };

  return (
    <fieldset className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-stone-600">
        Room accessibility features
      </legend>
      <p className="mb-2 text-xs text-stone-500">{helpText}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {ACCESSIBILITY_FEATURE_OPTIONS.map((feature) => (
          <label
            key={feature.value}
            className="inline-flex items-start gap-2 text-xs text-stone-700"
          >
            <input
              type="checkbox"
              checked={selected.includes(feature.value)}
              onChange={(event) => toggleFeature(feature.value, event.target.checked)}
              className="mt-0.5 rounded border-stone-300 text-[#0F2926] focus:ring-[#0F2926]"
            />
            {feature.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
