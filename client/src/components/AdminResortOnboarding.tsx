import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { Check, Circle, FileCheck2, Plus, Save, Send } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { UserRole } from '../types';

type StepId = 'profile' | 'contact' | 'location' | 'amenities' | 'images' | 'manager' | 'operations';
type StepStatus = 'complete' | 'pending' | 'incomplete';

interface ChecklistStep {
  id: StepId;
  label: string;
  status: StepStatus;
  message: string;
}

interface OnboardingEvidence {
  step: StepId;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

interface OnboardingDraft {
  resortId: string;
  profile: { name: string; tagline: string; description: string };
  contact: { email: string; phone: string };
  location: { city: string; country: string };
  amenities: string[];
  images: { heroImage: string; gallery: string[] };
  managerId: string | null;
  operations: { checkInTime: string; checkOutTime: string };
  evidence: OnboardingEvidence[];
  createdAt: string;
  updatedAt: string;
}

interface DraftEnvelope {
  draft: OnboardingDraft;
  checklist: ChecklistStep[];
}

interface DraftForm {
  profile: OnboardingDraft['profile'];
  contact: OnboardingDraft['contact'];
  location: OnboardingDraft['location'];
  amenitiesText: string;
  heroImage: string;
  galleryText: string;
  managerId: string;
  operations: OnboardingDraft['operations'];
}

interface ManagerChoice {
  _id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive?: boolean;
  assignedResortId?: { _id: string; name: string } | null;
}

interface Props {
  managers: ManagerChoice[];
  onPublished: () => Promise<void>;
}

const baseInputClass = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800';
const evidenceMimeTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

function toForm(draft: OnboardingDraft): DraftForm {
  return {
    profile: draft.profile,
    contact: draft.contact,
    location: draft.location,
    amenitiesText: draft.amenities.join('\n'),
    heroImage: draft.images.heroImage,
    galleryText: draft.images.gallery.join('\n'),
    managerId: draft.managerId || '',
    operations: draft.operations,
  };
}

function splitLines(value: string) {
  return value.split(/[\r\n,]+/).map((item) => item.trim()).filter(Boolean);
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read selected file.'));
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

const stepColor: Record<StepStatus, string> = {
  complete: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  incomplete: 'border-amber-200 bg-amber-50 text-amber-900',
  pending: 'border-stone-200 bg-stone-50 text-stone-600',
};

export function AdminResortOnboarding({ managers, onPublished }: Props) {
  const [drafts, setDrafts] = useState<DraftEnvelope[]>([]);
  const [selected, setSelected] = useState<DraftEnvelope | null>(null);
  const [form, setForm] = useState<DraftForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingStep, setUploadingStep] = useState<StepId | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const availableManagers = useMemo(
    () => managers.filter((manager) => manager.role === 'manager' && manager.isActive && (!manager.assignedResortId || manager.assignedResortId._id === selected?.draft.resortId)),
    [managers, selected?.draft.resortId]
  );

  const applyEnvelope = (envelope: DraftEnvelope, preserveForm = false) => {
    setSelected(envelope);
    if (!preserveForm) setForm(toForm(envelope.draft));
    setDrafts((current) => [envelope, ...current.filter((item) => item.draft.resortId !== envelope.draft.resortId)]);
  };

  const loadDrafts = async () => {
    setLoading(true);
    try {
      const response = await apiRequest<{ drafts: DraftEnvelope[] }>('/admin/resort-onboarding/drafts');
      setDrafts(response.drafts);
      if (response.drafts.length) {
        const resume = response.drafts.find((item) => item.draft.resortId === selected?.draft.resortId) || response.drafts[0];
        setSelected(resume);
        setForm(toForm(resume.draft));
      } else {
        setSelected(null);
        setForm(null);
      }
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load onboarding drafts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDrafts();
  }, []);

  const handleCreateDraft = async () => {
    setCreating(true);
    setError('');
    setFeedback('');
    try {
      const envelope = await apiRequest<DraftEnvelope>('/admin/resort-onboarding/drafts', { method: 'POST' });
      applyEnvelope(envelope);
      setFeedback('Draft created. Progress saves when you select Save draft.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create an onboarding draft.');
    } finally {
      setCreating(false);
    }
  };

  const updateForm = <K extends keyof DraftForm>(key: K, value: DraftForm[K]) => {
    setForm((current) => current ? { ...current, [key]: value } : current);
    setFeedback('');
  };

  const saveDraft = async () => {
    if (!selected || !form || saving) return false;
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const payload = {
        profile: form.profile,
        contact: form.contact,
        location: form.location,
        amenities: splitLines(form.amenitiesText),
        images: { heroImage: form.heroImage.trim(), gallery: splitLines(form.galleryText) },
        managerId: form.managerId || null,
        operations: form.operations,
      };
      const envelope = await apiRequest<DraftEnvelope>(`/admin/resort-onboarding/drafts/${selected.draft.resortId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      applyEnvelope(envelope);
      setFeedback('Draft saved.');
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save this draft.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleEvidence = async (step: StepId, file?: File) => {
    if (!selected || !file) return;
    if (!evidenceMimeTypes.includes(file.type)) {
      setError('Evidence must be a PDF, JPEG, PNG, or WebP file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Evidence files must be 5MB or smaller.');
      return;
    }
    setUploadingStep(step);
    setError('');
    setFeedback('');
    try {
      const dataBase64 = await readFile(file);
      const envelope = await apiRequest<DraftEnvelope>(
        `/admin/resort-onboarding/drafts/${selected.draft.resortId}/evidence/${step}`,
        { method: 'POST', body: JSON.stringify({ mimeType: file.type, originalName: file.name, dataBase64 }) }
      );
      applyEnvelope(envelope, true);
      setFeedback('Evidence attached and verified.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to attach evidence.');
    } finally {
      setUploadingStep(null);
    }
  };

  const reviewForPublish = async () => {
    if (await saveDraft()) setPreviewOpen(true);
  };

  const publish = async () => {
    if (!selected || publishing) return;
    setPublishing(true);
    setError('');
    setFeedback('');
    try {
      const result = await apiRequest<{ resort: { name: string } }>(
        `/admin/resort-onboarding/drafts/${selected.draft.resortId}/publish`,
        { method: 'POST' }
      );
      setPreviewOpen(false);
      setSelected(null);
      setForm(null);
      setDrafts((current) => current.filter((item) => item.draft.resortId !== selected.draft.resortId));
      setFeedback(`Resort "${result.resort.name}" published successfully.`);
      try {
        await onPublished();
      } catch {
        setError('The resort was published, but the dashboard overview could not be refreshed.');
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to publish this resort.');
      await loadDrafts();
    } finally {
      setPublishing(false);
    }
  };

  const input = (label: string, value: string, onChange: (value: string) => void, options: { type?: string; required?: boolean; placeholder?: string } = {}) => (
    <label className="block space-y-1 text-xs font-semibold text-stone-600">
      {label}
      <input
        type={options.type || 'text'}
        value={value}
        required={options.required}
        placeholder={options.placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={baseInputClass}
      />
    </label>
  );

  const evidenceControl = (step: StepId, label: string) => {
    const item = selected?.draft.evidence.find((evidenceItem) => evidenceItem.step === step);
    return (
      <label className="mt-3 flex flex-wrap items-center gap-2 text-xs text-stone-600">
        <span className="font-semibold">{label}</span>
        <input
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          disabled={uploadingStep !== null}
          onChange={(event: ChangeEvent<HTMLInputElement>) => handleEvidence(step, event.target.files?.[0])}
          className="max-w-full text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-stone-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-stone-700"
        />
        {uploadingStep === step && <span role="status">Uploading…</span>}
        {item && <span className="inline-flex items-center gap-1 text-emerald-700"><FileCheck2 className="h-3.5 w-3.5" />{item.originalName}</span>}
      </label>
    );
  };

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">Resort onboarding checklist</h2>
          <p className="mt-1 text-xs text-stone-500">Save progress as a draft. A resort is created only after server validation passes.</p>
        </div>
        <button type="button" onClick={handleCreateDraft} disabled={creating} className="inline-flex items-center gap-1.5 rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50">
          <Plus className="h-4 w-4" />{creating ? 'Starting…' : 'New draft'}
        </button>
      </div>

      {loading ? (
        <p role="status" className="mt-5 rounded-xl bg-[#FAF8F5] px-4 py-6 text-center text-sm text-stone-500">Loading onboarding drafts…</p>
      ) : drafts.length > 0 ? (
        <label className="mt-4 block space-y-1 text-xs font-semibold text-stone-600">
          Resume draft
          <select
            value={selected?.draft.resortId || ''}
            onChange={(event) => {
              const next = drafts.find((item) => item.draft.resortId === event.target.value);
              if (next) { setSelected(next); setForm(toForm(next.draft)); setError(''); setFeedback(''); }
            }}
            className={baseInputClass}
          >
            {drafts.map(({ draft }) => <option key={draft.resortId} value={draft.resortId}>{draft.profile.name || 'Untitled resort'} · {draft.resortId.slice(-6)}</option>)}
          </select>
        </label>
      ) : (
        <p className="mt-5 rounded-xl bg-[#FAF8F5] px-4 py-6 text-center text-sm text-stone-500">No onboarding drafts yet. Start a draft to begin.</p>
      )}

      {error && <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {feedback && <p role="status" className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{feedback}</p>}

      {selected && form && !loading && (
        <div className="mt-5 space-y-5">
          <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F2926]">Required checklist</h3>
              <span className="text-[11px] text-stone-500">Resort ID reserved: <span className="font-mono">{selected.draft.resortId}</span></span>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {selected.checklist.map((step) => (
                <li key={step.id} title={step.message} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${stepColor[step.status]}`}>
                  {step.status === 'complete' ? <Check className="h-4 w-4 shrink-0" /> : <Circle className="h-3.5 w-3.5 shrink-0" />}
                  <span>{step.label}</span>
                  <span className="ml-auto text-[10px] uppercase">{step.status}</span>
                </li>
              ))}
            </ul>
            {selected.checklist.some((step) => step.status !== 'complete') && (
              <ul className="mt-3 space-y-1 text-[11px] text-stone-600">
                {selected.checklist.filter((step) => step.status !== 'complete').map((step) => <li key={step.id}><strong>{step.label}:</strong> {step.message}</li>)}
              </ul>
            )}
          </div>

          <div className="space-y-4">
            <fieldset className="space-y-3 rounded-2xl border border-stone-200 p-4">
              <legend className="px-1 text-sm font-bold text-[#0F2926]">Resort profile</legend>
              {input('Resort name', form.profile.name, (value) => updateForm('profile', { ...form.profile, name: value }), { required: true })}
              {input('Tagline', form.profile.tagline, (value) => updateForm('profile', { ...form.profile, tagline: value }))}
              <label className="block space-y-1 text-xs font-semibold text-stone-600">Description<textarea rows={3} value={form.profile.description} onChange={(event) => updateForm('profile', { ...form.profile, description: event.target.value })} className={baseInputClass} /></label>
            </fieldset>

            <fieldset className="space-y-3 rounded-2xl border border-stone-200 p-4">
              <legend className="px-1 text-sm font-bold text-[#0F2926]">Contact information</legend>
              {input('Contact email', form.contact.email, (value) => updateForm('contact', { ...form.contact, email: value }), { type: 'email' })}
              {input('Contact phone', form.contact.phone, (value) => updateForm('contact', { ...form.contact, phone: value }), { type: 'tel' })}
              {evidenceControl('contact', 'Attach contact evidence')}
            </fieldset>

            <fieldset className="space-y-3 rounded-2xl border border-stone-200 p-4">
              <legend className="px-1 text-sm font-bold text-[#0F2926]">Location</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {input('City / region', form.location.city, (value) => updateForm('location', { ...form.location, city: value }))}
                {input('Country', form.location.country, (value) => updateForm('location', { ...form.location, country: value }))}
              </div>
              {evidenceControl('location', 'Attach location evidence')}
            </fieldset>

            <fieldset className="space-y-3 rounded-2xl border border-stone-200 p-4">
              <legend className="px-1 text-sm font-bold text-[#0F2926]">Amenities and images</legend>
              <label className="block space-y-1 text-xs font-semibold text-stone-600">Amenities (one per line)<textarea rows={3} value={form.amenitiesText} onChange={(event) => updateForm('amenitiesText', event.target.value)} className={baseInputClass} /></label>
              {input('Hero image URL', form.heroImage, (value) => updateForm('heroImage', value), { type: 'url' })}
              <label className="block space-y-1 text-xs font-semibold text-stone-600">Gallery image URLs (one per line)<textarea rows={2} value={form.galleryText} onChange={(event) => updateForm('galleryText', event.target.value)} className={baseInputClass} /></label>
            </fieldset>

            <fieldset className="space-y-3 rounded-2xl border border-stone-200 p-4">
              <legend className="px-1 text-sm font-bold text-[#0F2926]">Manager assignment</legend>
              <label className="block space-y-1 text-xs font-semibold text-stone-600">Active resort manager
                <select value={form.managerId} onChange={(event) => updateForm('managerId', event.target.value)} className={baseInputClass}>
                  <option value="">Select a manager</option>
                  {availableManagers.map((manager) => <option key={manager._id} value={manager._id}>{manager.fullName} · {manager.email}</option>)}
                </select>
              </label>
              {evidenceControl('manager', 'Attach manager assignment evidence')}
            </fieldset>

            <fieldset className="space-y-3 rounded-2xl border border-stone-200 p-4">
              <legend className="px-1 text-sm font-bold text-[#0F2926]">Operational details</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {input('Check-in time', form.operations.checkInTime, (value) => updateForm('operations', { ...form.operations, checkInTime: value }), { type: 'time' })}
                {input('Check-out time', form.operations.checkOutTime, (value) => updateForm('operations', { ...form.operations, checkOutTime: value }), { type: 'time' })}
              </div>
            </fieldset>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveDraft} disabled={saving || uploadingStep !== null} className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50">
              <Save className="h-4 w-4" />{saving ? 'Saving…' : 'Save draft'}
            </button>
            <button type="button" onClick={() => void reviewForPublish()} disabled={saving || uploadingStep !== null} className="inline-flex items-center gap-1.5 rounded-full bg-[#0F2926] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173D38] disabled:opacity-50">
              <Send className="h-4 w-4" />Review and publish
            </button>
          </div>
        </div>
      )}

      {previewOpen && selected && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="onboarding-publish-title" className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-xl">
            <h3 id="onboarding-publish-title" className="font-serif-display text-xl font-bold text-[#0F2926]">Publish resort preview</h3>
            <p className="mt-1 text-sm text-stone-600">The server will revalidate every required field and uploaded evidence before creating the resort.</p>
            <ul className="mt-4 max-h-64 space-y-2 overflow-y-auto">
              {selected.checklist.map((step) => <li key={step.id} className={`flex items-center justify-between rounded-xl border px-3 py-2 text-sm ${stepColor[step.status]}`}><span>{step.label}</span><span className="font-semibold capitalize">{step.status}</span></li>)}
            </ul>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setPreviewOpen(false)} disabled={publishing} className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700">Back to draft</button>
              <button type="button" onClick={publish} disabled={publishing} className="rounded-full bg-[#0F2926] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{publishing ? 'Validating…' : 'Confirm publish'}</button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
