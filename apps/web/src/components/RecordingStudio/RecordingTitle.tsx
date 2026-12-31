import React from 'react';
import { DollarSign, BadgeCheck, Mic2 } from 'lucide-react';
import type { VoiceLicenseUseClass } from '@voisss/shared';

interface RecordingTitleProps {
  recordingTitle: string;
  onTitleChange: (title: string) => void;
  listOnMarketplace?: boolean;
  onListOnMarketplaceChange?: (enabled: boolean) => void;
  marketplacePrice?: string;
  onMarketplacePriceChange?: (price: string) => void;
  marketplaceExclusive?: boolean;
  onMarketplaceExclusiveChange?: (exclusive: boolean) => void;
  licenseConsent?: boolean;
  onLicenseConsentChange?: (consent: boolean) => void;
  licensePermittedUses?: VoiceLicenseUseClass[];
  onLicensePermittedUsesChange?: (uses: VoiceLicenseUseClass[]) => void;
  humanityCertificateBadge?: string | null;
  marketplaceAvailable?: boolean;
}

const USE_OPTIONS: Array<{ value: VoiceLicenseUseClass; label: string }> = [
  { value: 'internal_evaluation', label: 'Internal evaluation' },
  { value: 'voiceover', label: 'Voiceover / narration' },
  { value: 'interactive_media', label: 'Games / interactive media' },
  { value: 'dubbing_localization', label: 'Dubbing / localization' },
  { value: 'conversational_agent', label: 'Agents / assistants' },
  { value: 'advertising', label: 'Advertising / promotion' },
  { value: 'accessibility', label: 'Accessibility' },
  { value: 'text_to_speech_api', label: 'TTS API output' },
  { value: 'resale_or_redistribution', label: 'Resale / redistribution' },
];

export default function RecordingTitle({
  recordingTitle,
  onTitleChange,
  listOnMarketplace = false,
  onListOnMarketplaceChange,
  marketplacePrice = '49',
  onMarketplacePriceChange,
  marketplaceExclusive = false,
  onMarketplaceExclusiveChange,
  licenseConsent = false,
  onLicenseConsentChange,
  licensePermittedUses = [],
  onLicensePermittedUsesChange,
  humanityCertificateBadge,
  marketplaceAvailable = true,
}: RecordingTitleProps) {
  const toggleUse = (use: VoiceLicenseUseClass) => {
    if (!onLicensePermittedUsesChange) return;
    const next = licensePermittedUses.includes(use)
      ? licensePermittedUses.filter((item) => item !== use)
      : [...licensePermittedUses, use];
    onLicensePermittedUsesChange(next);
  };

  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="title"
          className="mb-2 block text-center text-lg font-bold text-lr-night-accent"
        >
          Recording Title
        </label>
        <input
          type="text"
          id="title"
          value={recordingTitle}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Give your recording a memorable name..."
          className="voisss-input w-full border-lr-night-line bg-lr-night-raised text-lr-night-ink placeholder:text-lr-night-muted focus:ring-lr-focus"
        />
      </div>

      {onListOnMarketplaceChange && (
        <div className="border-t border-lr-night-line pt-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <label className="mb-1 flex items-center gap-2 text-sm font-medium text-lr-night-ink">
                <Mic2 className="h-4 w-4 text-lr-night-accent" />
                List This Voice on Marketplace
              </label>
              <p className="text-xs leading-relaxed text-lr-night-muted">
                Publish the original recording as contributor license inventory after anchoring it on Base. The same connected wallet signs the provenance save and license listing, keeping ownership, listing control, and dashboard management aligned. AI-transformed or dubbed versions are not eligible for contributor licensing in this flow. The selected scope below is recorded as contributor-claimed license metadata; it is not independent legal verification.
              </p>
              {!marketplaceAvailable && (
                <p className="mt-2 rounded-lg border border-lr-night-line bg-lr-night-raised px-3 py-2 text-xs leading-relaxed text-lr-night-muted">
                  Marketplace listing is unavailable in this deployment because VoiceLicenseMarket is not configured.
                </p>
              )}
              {humanityCertificateBadge && (
                <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-lr-night-line bg-lr-night-raised px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-lr-night-accent">
                  <BadgeCheck className="h-3 w-3" />
                  {humanityCertificateBadge}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => marketplaceAvailable && onListOnMarketplaceChange(!listOnMarketplace)}
              disabled={!marketplaceAvailable}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                listOnMarketplace ? 'bg-lr-night-accent' : 'bg-lr-night-raised'
              } disabled:cursor-not-allowed disabled:opacity-50`}
              aria-pressed={listOnMarketplace}
              aria-label="List this voice on marketplace"
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  listOnMarketplace ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {listOnMarketplace && marketplaceAvailable && (
            <div className="mt-4 space-y-4 animate-in slide-in-from-top-2 duration-300">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {onMarketplacePriceChange && (
                  <div>
                    <label className="mb-2 flex items-center gap-2 text-sm font-medium text-lr-night-muted">
                      <DollarSign className="h-4 w-4" />
                      License price (USDC, one-time purchase)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={marketplacePrice}
                      onChange={(e) => onMarketplacePriceChange(e.target.value)}
                      className="voisss-input w-full border-lr-night-line bg-lr-night-raised text-lr-night-ink placeholder:text-lr-night-muted"
                    />
                    <p className="mt-1 text-xs text-lr-night-muted">
                      Charged only if a buyer explicitly purchases this license. This is separate from metered generation.
                    </p>
                  </div>
                )}

                {onMarketplaceExclusiveChange && (
                  <div>
                    <label className="mb-2 block text-sm font-medium text-lr-night-muted">
                      License Mode
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onMarketplaceExclusiveChange(false)}
                        className={`min-h-11 flex-1 rounded-lg border px-3 py-2 text-sm transition-all ${
                          !marketplaceExclusive
                            ? 'border-lr-night-accent bg-lr-night-accent/10 text-lr-night-accent'
                            : 'border-lr-night-line bg-lr-night-raised text-lr-night-muted'
                        }`}
                      >
                        Non-exclusive
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarketplaceExclusiveChange(true)}
                        className={`min-h-11 flex-1 rounded-lg border px-3 py-2 text-sm transition-all ${
                          marketplaceExclusive
                            ? 'border-lr-night-accent bg-lr-night-accent/10 text-lr-night-accent'
                            : 'border-lr-night-line bg-lr-night-raised text-lr-night-muted'
                        }`}
                      >
                        Exclusive
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-lr-night-muted">
                      The contract records the mode. Duration and revocation remain explicitly unknown unless future terms encode them.
                    </p>
                  </div>
                )}
              </div>

              {onLicensePermittedUsesChange && (
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-lr-night-muted">
                    Permitted use scope
                  </legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {USE_OPTIONS.map((option) => {
                      const checked = licensePermittedUses.includes(option.value);
                      return (
                        <label
                          key={option.value}
                          className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                            checked
                              ? 'border-lr-night-accent bg-lr-night-accent/10 text-lr-night-ink'
                              : 'border-lr-night-line bg-lr-night-raised text-lr-night-muted'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUse(option.value)}
                            className="h-4 w-4 rounded border-lr-night-line accent-lr-night-accent"
                          />
                          <span>{option.label}</span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-lr-night-muted">
                    Select only uses you are willing to license. Unselected or ambiguous uses require separate review. Resale/redistribution is a high-risk scope and should stay off unless explicitly intended.
                  </p>
                </fieldset>
              )}

              {onLicenseConsentChange && (
                <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-lr-night-line bg-lr-night-raised px-3 py-3">
                  <input
                    type="checkbox"
                    checked={licenseConsent}
                    onChange={(event) => onLicenseConsentChange(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-lr-night-line accent-lr-night-accent"
                  />
                  <span className="text-xs leading-relaxed text-lr-night-ink">
                    I own or control this voice and consent to offering the selected license scope. I understand this records my contributor claim in listing metadata and does not by itself provide independent legal verification, generation-backend permission, duration, or revocation terms.
                  </span>
                </label>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
