"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useListeningRoom, useListeningPlayback } from "@/contexts/ListeningRoomContext";
import type { ListeningTrack } from "@/lib/listening-player";
import {
  X,
  Play,
  Pause,
  Check,
  Shield,
  Loader2,
  Wallet,
  ExternalLink,
} from "lucide-react";
import { useAccount, useConnect, usePublicClient, useSwitchChain, useWriteContract } from "wagmi";
import { base } from "viem/chains";
import { formatUnits, type Address } from "viem";
import { USDC_ADDRESS } from "@voisss/shared";
import { VoiceLicenseMarketABI, VOICE_LICENSE_MARKET_ADDRESS } from "@/contracts/VoiceLicenseMarketABI";
import { pulseVoice } from "@/lib/terrain-bus";

type LicenseTier = "non-exclusive" | "exclusive";

interface LicensePurchaseModalProps {
  visible: boolean;
  onClose: () => void;
  /** Numeric VoiceLicenseMarket voice id. */
  voiceId: string;
  voiceName: string;
  voicePreviewUrl?: string;
  licenseType: LicenseTier;
  /** Contract listing price in USDC base units (6 decimals). */
  priceUsdcAtomic: string;
}

const usdcAbi = [
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

/**
 * LicensePurchaseModal — direct VoiceLicenseMarket checkout.
 *
 * This intentionally does not use the retired Stripe/x402 activation APIs.
 * The connected wallet approves the exact listing price and then executes
 * purchaseLicense; the transaction signer becomes the on-chain licensee and
 * the contract splits the purchase price 70/30 at settlement time.
 */
export function LicensePurchaseModal({
  visible,
  onClose,
  voiceId,
  voiceName,
  voicePreviewUrl,
  licenseType,
  priceUsdcAtomic,
}: LicensePurchaseModalProps) {
  const [step, setStep] = useState<"confirm" | "checkout" | "approving" | "purchasing" | "done">("confirm");
  const [error, setError] = useState<string | null>(null);
  const [purchaseTxHash, setPurchaseTxHash] = useState<`0x${string}` | null>(null);
  const [allowance, setAllowance] = useState<bigint | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<bigint | null>(null);
  const [readingChain, setReadingChain] = useState(false);

  const { player } = useListeningRoom();
  const playback = useListeningPlayback();
  const { address, isConnected, chainId } = useAccount();
  const { connectAsync, connectors, isPending: isConnecting } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: base.id });

  const priceAtomic = useMemo(() => {
    try {
      return BigInt(priceUsdcAtomic || "0");
    } catch {
      return 0n;
    }
  }, [priceUsdcAtomic]);
  const voiceIdAtomic = useMemo(() => {
    try {
      return /^\d+$/.test(voiceId) ? BigInt(voiceId) : null;
    } catch {
      return null;
    }
  }, [voiceId]);
  const priceUsd = priceAtomic > 0n ? formatUnits(priceAtomic, 6) : "0.00";
  const wrongChain = isConnected && chainId !== base.id;
  const needsApproval = allowance === null || allowance < priceAtomic;
  const insufficientUsdc = usdcBalance !== null && usdcBalance < priceAtomic;

  const previewTrack: ListeningTrack | null = voicePreviewUrl
    ? {
        id: `sample:${voiceId}`,
        url: voicePreviewUrl,
        title: voiceName,
        subtitle: `Preview · ${licenseType}`,
        kind: "sample",
      }
    : null;
  const isCurrent = previewTrack !== null && playback.track?.id === previewTrack.id;
  const isPlaying = isCurrent && playback.status === "playing";
  const isLoading = isCurrent && playback.status === "loading";

  const reset = () => {
    setStep("confirm");
    setError(null);
    setPurchaseTxHash(null);
  };

  useEffect(() => {
    if (!visible) reset();
  }, [visible]);

  useEffect(() => {
    if (!visible || !address || !publicClient || !VOICE_LICENSE_MARKET_ADDRESS || priceAtomic <= 0n) return;
    let cancelled = false;
    setReadingChain(true);
    Promise.all([
      publicClient.readContract({
        address: USDC_ADDRESS.base as Address,
        abi: usdcAbi,
        functionName: "allowance",
        args: [address, VOICE_LICENSE_MARKET_ADDRESS],
      }),
      publicClient.readContract({
        address: USDC_ADDRESS.base as Address,
        abi: usdcAbi,
        functionName: "balanceOf",
        args: [address],
      }),
    ])
      .then(([nextAllowance, nextBalance]) => {
        if (cancelled) return;
        setAllowance(nextAllowance);
        setUsdcBalance(nextBalance);
      })
      .catch((readError) => {
        if (!cancelled) {
          console.warn("Unable to read USDC allowance/balance:", readError);
          setAllowance(null);
          setUsdcBalance(null);
        }
      })
      .finally(() => {
        if (!cancelled) setReadingChain(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, address, publicClient, priceAtomic]);

  const handlePlayPreview = () => {
    if (!previewTrack) return;
    void player.toggle(previewTrack).catch(() => {});
  };

  const connectWallet = async () => {
    setError(null);
    const connector = connectors.find((candidate) => candidate.id.includes("coinbase")) ?? connectors[0];
    if (!connector) {
      setError("No wallet connector is available in this browser.");
      return;
    }
    try {
      await connectAsync({ connector });
    } catch (connectError) {
      setError(connectError instanceof Error ? connectError.message : "Wallet connection failed");
    }
  };

  const handlePurchase = async () => {
    setError(null);

    if (!VOICE_LICENSE_MARKET_ADDRESS) {
      setError("VoiceLicenseMarket is not configured for this deployment.");
      return;
    }
    if (!voiceIdAtomic || priceAtomic <= 0n) {
      setError("This voice is not an active numeric on-chain listing.");
      return;
    }
    if (!isConnected || !address) {
      await connectWallet();
      return;
    }
    if (!publicClient) {
      setError("Base RPC client is unavailable.");
      return;
    }

    try {
      if (chainId !== base.id) {
        await switchChainAsync({ chainId: base.id });
      }

      if (insufficientUsdc) {
        throw new Error(`Insufficient USDC on Base. Required: ${priceUsd} USDC.`);
      }

      if (needsApproval) {
        setStep("approving");
        const approvalHash = await writeContractAsync({
          address: USDC_ADDRESS.base as Address,
          abi: usdcAbi,
          functionName: "approve",
          args: [VOICE_LICENSE_MARKET_ADDRESS, priceAtomic],
          chainId: base.id,
        });
        const approvalReceipt = await publicClient.waitForTransactionReceipt({ hash: approvalHash });
        if (approvalReceipt.status !== 'success') {
          throw new Error('USDC approval transaction reverted on Base.');
        }
        setAllowance(priceAtomic);
      }

      setStep("purchasing");
      const hash = await writeContractAsync({
        address: VOICE_LICENSE_MARKET_ADDRESS,
        abi: VoiceLicenseMarketABI,
        functionName: "purchaseLicense",
        args: [voiceIdAtomic],
        chainId: base.id,
      });
      const purchaseReceipt = await publicClient.waitForTransactionReceipt({ hash });
      if (purchaseReceipt.status !== 'success') {
        throw new Error('License purchase transaction reverted on Base.');
      }

      pulseVoice("settle");
      setPurchaseTxHash(hash);
      setStep("done");
    } catch (purchaseError) {
      const message = purchaseError instanceof Error ? purchaseError.message : "Purchase failed";
      setError(message.includes("User rejected") || message.includes("denied") ? "Wallet signature was rejected." : message);
      setStep("checkout");
    }
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  if (!visible) return null;

  const busy = step === "approving" || step === "purchasing";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={(e) => e.target === e.currentTarget && !busy && handleClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Purchase license for ${voiceName}`}
    >
      <div className="w-full max-w-lg bg-[#0F0F0F] border border-[#2A2A2A] rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="relative p-6 pb-4 border-b border-[#2A2A2A] bg-gradient-to-r from-purple-900/20 to-blue-900/20">
          <button
            onClick={handleClose}
            disabled={busy}
            className="absolute right-4 top-4 p-2 text-gray-400 hover:text-white rounded-lg hover:bg-white/10 transition-all disabled:opacity-40"
            aria-label="Close license checkout"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-xl flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">License {voiceName}</h3>
              <p className="text-sm text-gray-400">{licenseType} · {priceUsd} USDC · one-time</p>
            </div>
          </div>
        </div>

        <div className="p-6">
          <div className="flex items-center gap-3 p-3 bg-[#1A1A1A] rounded-xl border border-[#2A2A2A] mb-5">
            <button
              onClick={handlePlayPreview}
              disabled={!previewTrack}
              className="w-10 h-10 bg-purple-500/20 rounded-lg flex items-center justify-center hover:bg-purple-500/30 transition-all"
              aria-label={
                !previewTrack
                  ? `${voiceName} — sample unavailable`
                  : isLoading
                    ? `Cancel loading ${voiceName}`
                    : isPlaying
                      ? `Pause ${voiceName}`
                      : `Play ${voiceName}`
              }
              title={!previewTrack ? "Sample unavailable" : undefined}
            >
              {isPlaying || isLoading ? (
                <Pause className="w-4 h-4 text-purple-400" />
              ) : (
                <Play className="w-4 h-4 text-purple-400" />
              )}
            </button>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-white truncate">{voiceName}</p>
              <p className="text-xs text-gray-500">Preview · {licenseType}</p>
            </div>
          </div>

          <div className="space-y-2 mb-5">
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">License purchase price</span>
              <span className="text-white font-medium">{priceUsd} USDC</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Contributor share enforced by contract</span>
              <span className="text-green-400 font-medium">70%</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Protocol share</span>
              <span className="text-gray-300 font-medium">30%</span>
            </div>
          </div>

          <div className="mb-5 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs leading-relaxed text-gray-400">
            This checkout executes <span className="text-gray-200">VoiceLicenseMarket.purchaseLicense</span> on Base.
            It proves payment and license state on-chain. Review the voice manifest for rights scope and consent evidence before relying on the output.
            <a
              href={`/api/licenses/manifest?voiceId=${encodeURIComponent(voiceId)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-purple-300 hover:text-purple-200"
            >
              Inspect license manifest <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
              {error}
            </div>
          )}

          {step === "confirm" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-gray-400">
                <Check className="w-4 h-4 text-green-400" />
                <span>Exact-amount USDC approval, then license purchase</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-400">
                <Check className="w-4 h-4 text-green-400" />
                <span>Your wallet becomes the on-chain licensee</span>
              </div>
              <button
                onClick={() => setStep("checkout")}
                className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2"
              >
                <Wallet className="w-4 h-4" />
                Continue to wallet checkout
              </button>
            </div>
          )}

          {step === "checkout" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#111] p-3 text-xs text-gray-400 space-y-1">
                <p>Wallet: {isConnected && address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "not connected"}</p>
                <p>Chain: {wrongChain ? "switch to Base required" : "Base"}</p>
                <p>USDC balance: {readingChain ? "reading…" : usdcBalance !== null ? `${formatUnits(usdcBalance, 6)} USDC` : "unknown"}</p>
                <p>Approval: {readingChain ? "reading…" : needsApproval ? "needed for this purchase" : "already sufficient"}</p>
              </div>

              {insufficientUsdc && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-300 text-sm">
                  This wallet does not hold enough USDC on Base for the listing price.
                </div>
              )}

              {!isConnected ? (
                <button
                  onClick={() => void connectWallet()}
                  disabled={isConnecting}
                  className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isConnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
                  Connect wallet
                </button>
              ) : (
                <button
                  onClick={() => void handlePurchase()}
                  disabled={busy || insufficientUsdc || priceAtomic <= 0n || !voiceIdAtomic}
                  className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
                  {wrongChain ? "Switch to Base and continue" : needsApproval ? `Approve and pay ${priceUsd} USDC` : `Pay ${priceUsd} USDC`}
                </button>
              )}

              <button
                onClick={() => setStep("confirm")}
                disabled={busy}
                className="w-full py-2 text-gray-400 hover:text-white text-sm transition-all disabled:opacity-40"
              >
                ← Back
              </button>
            </div>
          )}

          {(step === "approving" || step === "purchasing") && (
            <div className="py-8 text-center">
              <Loader2 className="w-8 h-8 text-purple-400 animate-spin mx-auto mb-4" />
              <p className="text-white font-medium">
                {step === "approving" ? "Approving exact USDC amount…" : "Purchasing license on Base…"}
              </p>
              <p className="text-sm text-gray-400 mt-1">Confirm the transaction in your wallet.</p>
            </div>
          )}

          {step === "done" && (
            <div className="py-4 text-center">
              <div className="w-12 h-12 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <Check className="w-6 h-6 text-green-400" />
              </div>
              <h4 className="text-lg font-bold text-white mb-2">License transaction confirmed</h4>
              <p className="text-gray-400 text-sm mb-4">
                <strong>{voiceName}</strong> is licensed to the wallet that signed the transaction.
              </p>
              {purchaseTxHash && (
                <a
                  href={`https://basescan.org/tx/${purchaseTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mb-4 inline-flex items-center gap-1 text-sm text-purple-300 hover:text-purple-200"
                >
                  View purchase on Basescan <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <button
                onClick={handleClose}
                className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-semibold rounded-xl transition-all"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
