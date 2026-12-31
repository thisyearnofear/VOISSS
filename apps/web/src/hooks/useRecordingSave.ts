'use client';

/**
 * useRecordingSave
 *
 * Contributor recording persistence. The flow is deliberately wallet-owned:
 * the connected persistent wallet signs the VoiceRecords save and any optional
 * VoiceLicenseMarket listing, so provenance ownership, license control, and
 * dashboard management all resolve to the same address.
 *
 * IPFS pinning goes through /api/ipfs/upload because Pinata credentials are
 * server-only and must never be embedded in the browser bundle.
 */

import { useCallback, useState } from 'react';
import {
  createPublicClient,
  decodeEventLog,
  encodeFunctionData,
  http,
  parseUnits,
} from 'viem';
import { base } from 'viem/chains';
import { useAccount, useWalletClient } from 'wagmi';
import { VoiceRecordsABI } from '@/contracts/VoiceRecordsABI';
import { VoiceLicenseMarketABI, VOICE_LICENSE_MARKET_ADDRESS } from '@/contracts/VoiceLicenseMarketABI';
import type { AgentCategory } from '@voisss/shared/types';
import { buildOnchainRecordingMetadata } from '@/lib/recording-metadata';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RecordingMetadata {
  title: string;
  description: string;
  isPublic: boolean;
  tags: string[];
  analysis?: {
    provider?: string;
    model?: string;
    humanityCertificate?: {
      status: "human-like" | "review-needed" | "uncertain";
      badge: string;
      confidence: number;
      verdict: string;
      humanSignals: string[];
      aiArtifacts: string[];
      provenanceNotes: string[];
    };
  };
  marketplace?: {
    enabled: boolean;
    priceUSDC: string;
    isExclusive: boolean;
  };
  licenseTerms?: Record<string, unknown>;
  isAgentContent?: boolean;
  category?: AgentCategory | string;
  x402Price?: string;
  /** Duration of the specific version being uploaded, in milliseconds. */
  durationMs?: number;
}

export interface SaveResult {
  ipfsHash: string;
  txHash?: string;
  recordingId?: bigint;
  marketplaceTxHash?: string;
  marketplaceError?: string;
}

export interface UseRecordingSaveOptions {
  duration: number;
  onToast: (message: string, type: 'success' | 'error') => void;
}

async function uploadRecordingToIPFS(
  audioBlob: Blob,
  metadata: RecordingMetadata,
  duration: number
): Promise<{ hash: string; size: number; url: string }> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${metadata.title.replace(/[^a-zA-Z0-9]/g, '_')}_${timestamp}.webm`;
  const form = new FormData();
  form.append('audio', audioBlob, filename);
  form.append('filename', filename);
  form.append('duration', String(Math.max(0, (metadata.durationMs ?? duration) / 1000)));

  const response = await fetch('/api/ipfs/upload', {
    method: 'POST',
    body: form,
    credentials: 'include',
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success || !payload?.data?.hash) {
    throw new Error(payload?.error || 'IPFS upload failed');
  }
  return payload.data;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useRecordingSave({ duration, onToast }: UseRecordingSaveOptions) {
  const [isSaving, setIsSaving] = useState(false);
  const { address, chainId, isConnected } = useAccount();
  const { data: walletClient } = useWalletClient({ chainId: base.id });
  const contractAddress = process.env.NEXT_PUBLIC_VOICE_RECORDS_CONTRACT as `0x${string}` | undefined;
  const rpcUrl =
    process.env.NEXT_PUBLIC_BASE_RPC_URL ||
    process.env.BASE_RPC_URL ||
    "https://mainnet.base.org";
  const publicClient = createPublicClient({
    chain: base,
    transport: http(rpcUrl),
  });

  const decodeRecordingId = useCallback(
    async (txHash: `0x${string}`): Promise<bigint | undefined> => {
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      if (receipt.status !== 'success') {
        throw new Error('VoiceRecords save transaction reverted on Base');
      }

      for (const log of receipt.logs) {
        try {
          const decoded = decodeEventLog({
            abi: VoiceRecordsABI,
            data: log.data,
            topics: log.topics,
          });

          if (decoded.eventName === 'RecordingSaved') {
            const args = decoded.args as { recordingId?: bigint } | readonly unknown[] | undefined;
            if (args && !Array.isArray(args)) {
              const recordingId = (args as { recordingId?: bigint }).recordingId;
              if (typeof recordingId === 'bigint') return recordingId;
            }
          }
        } catch {
          continue;
        }
      }

      return undefined;
    },
    [publicClient]
  );

  const saveRecording = useCallback(
    async (audioBlob: Blob, metadata: RecordingMetadata): Promise<SaveResult> => {
      if (!isConnected || !address) {
        throw new Error('Connect and sign in with a wallet before saving contributor audio.');
      }
      if (chainId !== base.id) {
        throw new Error('Switch the connected wallet to Base mainnet before saving.');
      }
      if (!walletClient) {
        throw new Error('Connected wallet client is unavailable. Reconnect and try again.');
      }
      if (!contractAddress) {
        throw new Error('VoiceRecords contract is not configured in this deployment.');
      }

      setIsSaving(true);
      try {
        const ipfsResult = await uploadRecordingToIPFS(audioBlob, metadata, duration);

        const data = encodeFunctionData({
          abi: VoiceRecordsABI,
          functionName: 'saveRecording',
          args: [
            ipfsResult.hash,
            metadata.title,
            buildOnchainRecordingMetadata({
              description: metadata.description,
              tags: metadata.tags,
              analysis: metadata.analysis,
              licenseTerms: metadata.licenseTerms,
            }),
            metadata.isPublic,
            metadata.isAgentContent ?? false,
            metadata.category ?? '',
            metadata.x402Price ? parseUnits(metadata.x402Price, 6) : BigInt(0),
          ],
        });

        const txHash = await walletClient.sendTransaction({
          account: address as `0x${string}`,
          to: contractAddress,
          data,
        });
        const recordingId = await decodeRecordingId(txHash);

        let marketplaceTxHash: string | undefined;
        let marketplaceError: string | undefined;
        if (metadata.marketplace?.enabled) {
          try {
            if (!recordingId) {
              throw new Error('the recording id was not emitted by the save transaction');
            }
            if (!VOICE_LICENSE_MARKET_ADDRESS) {
              throw new Error('VoiceLicenseMarket contract is not configured in this deployment');
            }

            const marketplaceData = encodeFunctionData({
              abi: VoiceLicenseMarketABI,
              functionName: 'listVoice',
              args: [
                recordingId,
                parseUnits(metadata.marketplace.priceUSDC || '0', 6),
                metadata.marketplace.isExclusive,
              ],
            });
            marketplaceTxHash = await walletClient.sendTransaction({
              account: address as `0x${string}`,
              to: VOICE_LICENSE_MARKET_ADDRESS,
              data: marketplaceData,
            });
            const marketplaceReceipt = await publicClient.waitForTransactionReceipt({
              hash: marketplaceTxHash as `0x${string}`,
            });
            if (marketplaceReceipt.status !== 'success') {
              throw new Error('VoiceLicenseMarket listing transaction reverted on Base');
            }
          } catch (err) {
            console.warn('Marketplace listing failed after provenance save:', err);
            marketplaceError = err instanceof Error ? err.message : 'Marketplace listing failed';
          }
        }

        onToast(
          marketplaceError
            ? `Recording provenance saved, but marketplace listing failed: ${marketplaceError}`
            : `Recording saved! Tx: ${txHash.slice(0, 10)}...`,
          marketplaceError ? 'error' : 'success'
        );

        return {
          ipfsHash: ipfsResult.hash,
          txHash,
          recordingId,
          marketplaceTxHash,
          marketplaceError,
        };
      } finally {
        setIsSaving(false);
      }
    },
    [
      address,
      chainId,
      contractAddress,
      decodeRecordingId,
      duration,
      isConnected,
      onToast,
      walletClient,
    ]
  );

  return {
    isSaving,
    saveRecording,
    // Compatibility aliases while the remaining studio call sites are migrated.
    isDirectSaving: isSaving,
    saveRecordingWithGas: saveRecording,
  };
}
