export const PROJECT_ATTRIBUTE = "VOISSS_RABDI_EVIDENCE_V1";
export const ARKIV_NETWORK = "rabdi-testnet";
export const ARKIV_NETWORK_LABEL = "Rabdi Testnet";
export const ARKIV_CHAIN_ID = 7794095;
export const ARKIV_EXPLORER_BASE = "https://rabdi.explorer.arkiv.network/entity";
export const ARKIV_TX_EXPLORER_BASE = "https://rabdi.explorer.arkiv.network/tx";

export const EXPIRY_CONFIG = {
  WORKING: { days: 30, color: "yellow", label: "Working (30 days)" },
  ARCHIVE: { days: 182, color: "blue", label: "Archive (max initial lifetime, renewable)" },
  PERMANENT: { days: 182, color: "green", label: "Certificate (max initial lifetime, renewable)" },
} as const;

export function getExpiryCountdown(expiresAt: number, totalDays: number): string {
  const now = Date.now();
  const remaining = expiresAt - now;
  const daysRemaining = Math.floor(remaining / (1000 * 60 * 60 * 24));
  const totalMs = totalDays * 24 * 60 * 60 * 1000;
  const percent = Math.max(0, (remaining / totalMs) * 100);

  if (daysRemaining <= 0) return "Expired";
  if (daysRemaining >= totalDays) return `${totalDays}d`;
  return `${daysRemaining}d left (${Math.round(percent)}%)`;
}

export function getArkivExplorerUrl(entityKey: string): string {
  return `${ARKIV_EXPLORER_BASE}/${entityKey}`;
}

export function getArkivTxExplorerUrl(txHash: string): string {
  return `${ARKIV_TX_EXPLORER_BASE}/${txHash}`;
}
