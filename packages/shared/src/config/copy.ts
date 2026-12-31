/** Shared marketing copy — single source of truth for homepage, demo, and heroes. */

export const PRODUCT_TAGLINE =
  "AI agents use catalog voices with machine-readable rights evidence. Pay per character.";

export const PRODUCT_TAGLINE_SHORT =
  "Pay per character · Rights receipts included";

export const SHOWCASE_POE_LINE =
  "The thousand injuries of Fortunato I had borne as I best could, but when he ventured upon insult, I vowed revenge.";

export const PERSONA_STEPS = {
  developer: ["Read the API", "Pick a voice", "One API call"],
  creator: ["Record once", "List on marketplace", "Earn 70% of license sales"],
  enterprise: ["Tell us your needs", "Custom voice model", "Exclusive license"],
} as const;

export const ONBOARDING_PAYOFF = {
  creator: (style: string) =>
    `Record a ${style} voice in Studio — approved contributor license sales pay 70% to the contributor.`,
  developer: (style: string) =>
    `Your ${style} voice picks are ready. Read the API and integrate in under a minute.`,
  exploring: () =>
    "Try the browser preview first — type a short script and hear a provider-catalog voice in seconds.",
} as const;
