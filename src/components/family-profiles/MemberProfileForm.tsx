/**
 * Add / Edit Family Member form panel with health-condition auto-fill combobox,
 * comma-separated inputs, quick-toggle preset chips (with `"auto"` provenance badges),
 * unchecked-rule notices, and optional member notes.
 * Rendered by `FamilyProfilesSection.tsx`; depends on `./constants.ts`, `./conditionHelpers.ts`,
 * `./ConditionSelector.tsx`, and `lucide-react`.
 */
import { ChevronDown, Upload, UserPlus } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { HealthConditionRecord } from '../../services/api.ts';
import { ProfileAvatar } from '../ProfileAvatar.tsx';
import {
  applyConditionToMemberForm,
  findAutoAddedOwners,
  getInitialManualSectionOpen,
  getManualEntriesSummary,
  isValueUncheckedInCatalog,
  removeConditionFromMemberForm,
  shouldAutoExpandManualOnError,
  syncAutoAddedAfterManualEdit,
  type ConditionPreviewSelection,
} from './conditionHelpers.ts';
import { ConditionSelector } from './ConditionSelector.tsx';
import {
  COMMON_ALLERGIES,
  COMMON_PREFERENCES,
  COMMON_RESTRICTIONS,
  type MemberFormValues,
  parseCommaList,
  toggleListItem,
} from './constants.ts';

const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PROFILE_PHOTO_DATA_URL_LENGTH = 100_000;

async function resizeProfilePhoto(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('That image could not be opened. Try another photo.'));
      element.src = objectUrl;
    });

    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) throw new Error('That image could not be opened. Try another photo.');

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Photo processing is unavailable in this browser.');

    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256
    );

    let dataUrl = '';
    for (const quality of [0.8, 0.7, 0.6, 0.5, 0.4]) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_PROFILE_PHOTO_DATA_URL_LENGTH) return dataUrl;
    }

    throw new Error('This photo could not be compressed enough. Try a different image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface MemberProfileFormProps {
  formId?: string;
  editingId: string | null;
  values: MemberFormValues;
  saving: boolean;
  error?: string | null;
  conditionsCatalog?: HealthConditionRecord[];
  loadingConditions?: boolean;
  onChange: (next: MemberFormValues) => void;
  onCancelEdit: () => void;
  onSubmit: (e: FormEvent) => void;
}

/**
 * Renders the member creation/editing form inside `MemberFormDrawer`.
 *
 * @param props - Optional `formId` for external sticky footer submit, edit ID, form values, condition catalog, and handlers.
 * @returns JSX element for the member profile editor form.
 */
export function MemberProfileForm({
  formId,
  editingId,
  values,
  saving,
  error = null,
  conditionsCatalog = [],
  loadingConditions = false,
  onChange,
  onCancelEdit,
  onSubmit,
}: MemberProfileFormProps) {
  const [manualOpen, setManualOpen] = useState<boolean>(() =>
    getInitialManualSectionOpen(editingId, values)
  );
  const manualSectionId = useId();
  const allergiesInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const valuesRef = useRef(values);
  const mountedRef = useRef(true);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  // Reset manual toggle state whenever switching between new/edited members.
  useEffect(() => {
    setManualOpen(getInitialManualSectionOpen(editingId, values));
    setPhotoError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  // Auto-expand manual section if a validation/API error targets one of its fields.
  useEffect(() => {
    if (!manualOpen && shouldAutoExpandManualOnError(error)) {
      setManualOpen(true);
    }
  }, [error, manualOpen]);

  const handleToggleManual = () => {
    setManualOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          allergiesInputRef.current?.focus();
        }, 30);
      }
      return next;
    });
  };

  const expandManualAndFocus = () => {
    if (!manualOpen) {
      setManualOpen(true);
      window.setTimeout(() => {
        allergiesInputRef.current?.focus();
      }, 30);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    if (processingPhoto) {
      event.preventDefault();
      setPhotoError('Wait for the photo to finish processing before saving.');
      return;
    }
    onSubmit(event);
  };

  const summary = getManualEntriesSummary(values);
  const updateField = <K extends keyof MemberFormValues>(key: K, value: MemberFormValues[K]) => {
    const next = { ...valuesRef.current, [key]: value };
    valuesRef.current = next;
    if (
      key === 'dietaryRestrictions' ||
      key === 'foodsToAvoid' ||
      key === 'nutritionalPreferences'
    ) {
      const synced = syncAutoAddedAfterManualEdit(next);
      valuesRef.current = synced;
      onChange(synced);
      return;
    }
    onChange(next);
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
      setPhotoError('Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_PROFILE_PHOTO_BYTES) {
      setPhotoError('Choose an image smaller than 5 MB.');
      return;
    }

    setPhotoError(null);
    setProcessingPhoto(true);
    try {
      const avatarImage = await resizeProfilePhoto(file);
      if (mountedRef.current) updateField('avatarImage', avatarImage);
    } catch (error) {
      if (mountedRef.current) {
        setPhotoError(error instanceof Error ? error.message : 'Unable to process this photo.');
      }
    } finally {
      if (mountedRef.current) setProcessingPhoto(false);
    }
  };

  const handleApplyCondition = (
    condition: HealthConditionRecord,
    selected: ConditionPreviewSelection
  ) => {
    onChange(applyConditionToMemberForm(values, condition, selected));
  };

  const handleRemoveCondition = (conditionId: string) => {
    onChange(removeConditionFromMemberForm(values, conditionId));
  };

  const currentRestrictions = parseCommaList(values.dietaryRestrictions);
  const restrictionChipOptions = [
    ...COMMON_RESTRICTIONS,
    ...currentRestrictions.filter(
      (item) => !COMMON_RESTRICTIONS.some((c) => c.toLowerCase() === item.toLowerCase())
    ),
  ];

  const currentAvoids = parseCommaList(values.foodsToAvoid);

  const currentPreferences = parseCommaList(values.nutritionalPreferences);
  const preferenceChipOptions = [
    ...COMMON_PREFERENCES,
    ...currentPreferences.filter(
      (item) => !COMMON_PREFERENCES.some((c) => c.toLowerCase() === item.toLowerCase())
    ),
  ];

  const uncheckedRestrictions = currentRestrictions.filter((item) =>
    isValueUncheckedInCatalog(conditionsCatalog, item)
  );
  const uncheckedPreferences = currentPreferences.filter((item) =>
    isValueUncheckedInCatalog(conditionsCatalog, item)
  );

  return (
    <form id={formId} onSubmit={handleFormSubmit} className="space-y-4">
      {error && (
        <div role="alert" className="p-3 rounded-xl bg-[var(--color-danger-50)] border border-[var(--color-danger-200)] text-xs text-[var(--color-danger-700)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-4 gap-3">
        <div className="col-span-2">
          <label htmlFor="member-name" className="block text-xs font-semibold text-[var(--color-surface-700)] mb-1">
            Name *
          </label>
          <input
            id="member-name"
            type="text"
            required
            value={values.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder="e.g. Maya"
            className="input"
          />
        </div>
        <div>
          <label htmlFor="member-age" className="block text-xs font-semibold text-[var(--color-surface-700)] mb-1">
            Age (Opt.)
          </label>
          <input
            id="member-age"
            type="number"
            step="any"
            min="0"
            max="130"
            value={values.age}
            onChange={(e) => updateField('age', e.target.value)}
            placeholder="e.g. 9"
            className="input font-mono tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="member-gender" className="block text-xs font-semibold text-[var(--color-surface-700)] mb-1">
            Gender (optional)
          </label>
          <select
            id="member-gender"
            value={values.gender}
            onChange={(e) => {
              const value = e.target.value;
              updateField(
                'gender',
                value === 'female' || value === 'male' || value === 'other' || value === 'prefer_not_to_say'
                  ? value
                  : ''
              );
            }}
            className="input"
          >
            <option value="">Not specified</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
            <option value="prefer_not_to_say">Prefer not to say</option>
          </select>
        </div>
      </div>

      <div className="flex items-center gap-4 rounded-xl border border-[var(--color-surface-200)] bg-[var(--color-surface-50)] p-3.5">
        <ProfileAvatar
          name={values.name}
          gender={values.gender || null}
          age={values.age.trim() ? Number(values.age) : null}
          imageUrl={values.avatarImage}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--color-surface-800)]">Profile photo (optional)</p>
          <p className="mt-0.5 text-[11px] text-[var(--color-surface-500)]">
            JPEG, PNG, or WebP · up to 5 MB
          </p>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            disabled={saving || processingPhoto}
            onChange={(event) => void handlePhotoChange(event)}
            className="sr-only"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={saving || processingPhoto}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{processingPhoto ? 'Processing...' : 'Upload photo'}</span>
            </button>
            {values.avatarImage && (
              <button
                type="button"
                onClick={() => {
                  updateField('avatarImage', null);
                  setPhotoError(null);
                }}
                disabled={saving || processingPhoto}
                className="text-xs font-medium text-[var(--color-danger-700)] hover:underline cursor-pointer disabled:opacity-50"
              >
                Remove photo
              </button>
            )}
          </div>
          {photoError && (
            <p role="alert" className="mt-2 text-[11px] text-[var(--color-danger-700)]">
              {photoError}
            </p>
          )}
        </div>
      </div>

      {/* Health Conditions Combobox + Preview + Removable Tags */}
      <ConditionSelector
        catalog={conditionsCatalog}
        loading={loadingConditions}
        selectedConditionIds={values.conditions}
        onApplyCondition={handleApplyCondition}
        onRemoveCondition={handleRemoveCondition}
      />

      {/* Collapsible Manual Entries Toggle */}
      <div className="space-y-2.5">
        <button
          type="button"
          aria-expanded={manualOpen}
          aria-controls={manualSectionId}
          onClick={handleToggleManual}
          className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--color-surface-300)] bg-white hover:bg-[var(--color-surface-50)] hover:border-[var(--color-primary-300)] text-left transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--color-surface-900)]">
                {manualOpen ? 'Hide manual entries' : 'Add manually'}
              </span>
              {!manualOpen && summary.totalCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-primary-50)] text-[var(--color-primary-800)] border border-[var(--color-primary-200)]">
                  {summary.totalCount} {summary.totalCount === 1 ? 'entry' : 'entries'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--color-surface-500)] mt-0.5">
              Allergies, dietary restrictions, foods to avoid, preferences
            </p>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--color-surface-500)] shrink-0 transition-transform duration-200 ${
              manualOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {/* Collapsed Allergy Status & Summary Chips (never hide data silently) */}
        {!manualOpen && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[var(--color-surface-50)] border border-[var(--color-surface-200)] space-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[var(--color-surface-700)]">
                Allergies:
              </span>
              {summary.allergies.length === 0 ? (
                <span className="text-[11px] text-[var(--color-surface-500)]">No allergies added</span>
              ) : (
                summary.allergies.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={expandManualAndFocus}
                    className="badge badge-danger text-[10px] py-0.5 px-2 cursor-pointer hover:opacity-85"
                  >
                    {a}
                  </button>
                ))
              )}
            </div>

            {summary.dietaryRestrictions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[var(--color-surface-700)]">
                  Restrictions:
                </span>
                {summary.dietaryRestrictions.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={expandManualAndFocus}
                    className="badge badge-primary text-[10px] py-0.5 px-2 cursor-pointer hover:opacity-85"
                  >
                    {r}
                  </button>
                ))}
              </div>
            )}

            {summary.foodsToAvoid.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[var(--color-surface-700)]">
                  Avoid:
                </span>
                {summary.foodsToAvoid.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={expandManualAndFocus}
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-accent-50)] text-[var(--color-accent-900)] border border-[var(--color-accent-200)] cursor-pointer hover:opacity-85"
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}

            {summary.nutritionalPreferences.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[var(--color-surface-700)]">
                  Preferences:
                </span>
                {summary.nutritionalPreferences.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={expandManualAndFocus}
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-success-50)] text-[var(--color-success-700)] border border-[var(--color-success-200)] cursor-pointer hover:opacity-85"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Smooth Expandable Manual Fields Container */}
        <div
          id={manualSectionId}
          aria-hidden={!manualOpen}
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
            manualOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <div className={`space-y-4 pt-1 ${!manualOpen ? 'invisible' : ''}`}>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                <div>
                  <label htmlFor="member-allergies" className="block text-xs font-semibold text-[var(--color-surface-700)] mb-1">
                    Food Allergies (comma-separated)
                  </label>
                  <input
                    ref={allergiesInputRef}
                    id="member-allergies"
                    type="text"
                    tabIndex={manualOpen ? 0 : -1}
                    value={values.allergies}
                    onInvalid={() => setManualOpen(true)}
                    onChange={(e) => updateField('allergies', e.target.value)}
                    placeholder="e.g. Peanut, Milk"
                    className="input"
                  />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {COMMON_ALLERGIES.map((a) => {
              const active = parseCommaList(values.allergies).some((x) => x.toLowerCase() === a.toLowerCase());
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() => updateField('allergies', toggleListItem(values.allergies, a))}
                  className={`px-2 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--color-danger-50)] border-[var(--color-danger-200)] text-[var(--color-danger-700)]'
                      : 'bg-[var(--color-surface-50)] border-[var(--color-surface-200)] text-[var(--color-surface-700)] hover:border-[var(--color-primary-300)]'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {a}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="member-restrictions" className="block text-xs font-semibold text-[var(--color-surface-700)] mb-1">
            Dietary Restrictions (comma-separated)
          </label>
          <input
            id="member-restrictions"
            type="text"
            value={values.dietaryRestrictions}
            onChange={(e) => updateField('dietaryRestrictions', e.target.value)}
            placeholder="e.g. Vegetarian, Gluten Restriction"
            className="input"
          />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {restrictionChipOptions.map((r) => {
              const active = currentRestrictions.some((x) => x.toLowerCase() === r.toLowerCase());
              const isAuto = active && Boolean(findAutoAddedOwners(values.autoAdded, r));
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() =>
                    updateField('dietaryRestrictions', toggleListItem(values.dietaryRestrictions, r))
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--color-primary-50)] border-[var(--color-primary-200)] text-[var(--color-primary-800)]'
                      : 'bg-[var(--color-surface-50)] border-[var(--color-surface-200)] text-[var(--color-surface-700)] hover:border-[var(--color-primary-300)]'
                  }`}
                >
                  <span>
                    {active ? '✓ ' : '+ '}
                    {r}
                  </span>
                  {isAuto && (
                    <span className="px-1 py-0 rounded bg-[var(--color-primary-200)]/70 text-[9px] font-bold uppercase text-[var(--color-primary-900)]">
                      auto
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {uncheckedRestrictions.length > 0 && (
            <p className="mt-1.5 text-[11px] text-[var(--color-warning-800)]">
              {uncheckedRestrictions.join(', ')}: Saved to the profile, but not checked automatically yet.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div>
          <label htmlFor="member-avoid" className="block text-xs font-semibold text-[var(--color-surface-700)] mb-1">
            Specific Foods / Ingredients to Avoid
          </label>
          <input
            id="member-avoid"
            type="text"
            value={values.foodsToAvoid}
            onChange={(e) => updateField('foodsToAvoid', e.target.value)}
            placeholder="e.g. Palm oil, Caffeine, Aspartame"
            className="input"
          />
          {currentAvoids.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {currentAvoids.map((food) => {
                const isAuto = Boolean(findAutoAddedOwners(values.autoAdded, food));
                return (
                  <button
                    key={food}
                    type="button"
                    aria-label={`Remove avoided food ${food}`}
                    onClick={() => updateField('foodsToAvoid', toggleListItem(values.foodsToAvoid, food))}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border bg-[var(--color-accent-50)] border-[var(--color-accent-200)] text-[var(--color-accent-900)] hover:bg-[var(--color-accent-100)] cursor-pointer"
                  >
                    <span>✓ {food}</span>
                    {isAuto && (
                      <span className="px-1 py-0 rounded bg-[var(--color-accent-200)]/80 text-[9px] font-bold uppercase">
                        auto
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="member-prefs" className="block text-xs font-semibold text-[var(--color-surface-700)] mb-1">
            Nutritional Preferences (Optional)
          </label>
          <input
            id="member-prefs"
            type="text"
            value={values.nutritionalPreferences}
            onChange={(e) => updateField('nutritionalPreferences', e.target.value)}
            placeholder="e.g. Low-Sugar, Low-Sodium"
            className="input"
          />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {preferenceChipOptions.map((p) => {
              const active = currentPreferences.some((x) => x.toLowerCase() === p.toLowerCase());
              const isAuto = active && Boolean(findAutoAddedOwners(values.autoAdded, p));
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() =>
                    updateField('nutritionalPreferences', toggleListItem(values.nutritionalPreferences, p))
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--color-success-50)] border-[var(--color-success-200)] text-[var(--color-success-700)]'
                      : 'bg-[var(--color-surface-50)] border-[var(--color-surface-200)] text-[var(--color-surface-700)] hover:border-[var(--color-primary-300)]'
                  }`}
                >
                  <span>
                    {active ? '✓ ' : '+ '}
                    {p}
                  </span>
                  {isAuto && (
                    <span className="px-1 py-0 rounded bg-[var(--color-success-200)]/80 text-[9px] font-bold uppercase text-[var(--color-success-800)]">
                      auto
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {uncheckedPreferences.length > 0 && (
            <p className="mt-1.5 text-[11px] text-[var(--color-warning-800)]">
              {uncheckedPreferences.join(', ')}: Saved to the profile, but not checked automatically yet.
            </p>
          )}
        </div>
      </div>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="member-notes" className="block text-xs font-semibold text-[var(--color-surface-700)]">
            Profile Notes (Optional)
          </label>
          <span className="text-[10px] text-[var(--color-surface-400)] tabular-nums">
            {values.notes.length}/300
          </span>
        </div>
        <textarea
          id="member-notes"
          rows={2}
          maxLength={300}
          value={values.notes}
          onChange={(e) => updateField('notes', e.target.value)}
          placeholder="e.g. Dietitian-reviewed sodium goal; prefers homemade meals"
          className="input text-xs"
        />
        <p className="mt-1 text-[10px] text-[var(--color-surface-500)]">
          Shown on the profile card only; not used by automated food checks.
        </p>
      </div>

      {!formId && (
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              setPhotoError(null);
              onCancelEdit();
            }}
            disabled={saving}
            className="btn-secondary py-2.5 px-4"
          >
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn-primary flex-1 py-2.5">
            <UserPlus className="w-4 h-4" />
            <span>{saving ? 'Saving...' : editingId ? 'Save Profile Changes' : 'Add Family Member'}</span>
          </button>
        </div>
      )}
    </form>
  );
}
