"use client";

import { useState, useEffect, useCallback } from "react";
import { useBase } from "../contexts/BaseContext";

interface UseBaseAccountReturn {
  isConnected: boolean;
  isConnecting: boolean;
  universalAddress: string | null;
  connectionState: "idle" | "checking" | "connected" | "disconnected";
  connect: () => Promise<void>;
  disconnect: () => void;
  signTypedData: (typedData: any) => Promise<string>;
  status: string;
  error: string | null;
}

/**
 * Minimal Base Account connection helper.
 *
 * VOISSS no longer creates separate Sub Accounts for contributor recording
 * saves: provenance and marketplace license control must belong to the same
 * persistent wallet identity. Wagmi remains the primary transaction interface;
 * this helper covers the Base Account provider/session edge used by auth.
 */
export function useBaseAccount(): UseBaseAccountReturn {
  const context = useBase();
  const provider = context?.provider ?? null;

  const [connectionState, setConnectionState] = useState<
    "idle" | "checking" | "connected" | "disconnected"
  >("checking");
  const [universalAddress, setUniversalAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [status, setStatus] = useState("Checking connection...");
  const [error, setError] = useState<string | null>(null);

  const checkExistingConnection = useCallback(async () => {
    if (!provider) {
      setConnectionState("disconnected");
      setStatus("Base Account unavailable");
      return;
    }

    try {
      setConnectionState("checking");
      const accounts = (await provider.request({
        method: "eth_accounts",
        params: [],
      })) as string[];

      if (accounts.length > 0) {
        setUniversalAddress(accounts[0]);
        setConnectionState("connected");
        setStatus("Connected");
      } else {
        setUniversalAddress(null);
        setConnectionState("disconnected");
        setStatus("Not connected");
      }
    } catch (err) {
      console.warn("Error checking Base Account connection:", err);
      setUniversalAddress(null);
      setConnectionState("disconnected");
      setStatus("Not connected");
    }
  }, [provider]);

  useEffect(() => {
    checkExistingConnection();
  }, [checkExistingConnection]);

  const connect = useCallback(async () => {
    if (isConnecting || !provider) return;

    setIsConnecting(true);
    setError(null);
    setStatus("Connecting...");

    try {
      const accounts = (await provider.request({
        method: "eth_requestAccounts",
        params: [],
      })) as string[];

      if (!accounts[0]) throw new Error("No Base Account returned by wallet");
      setUniversalAddress(accounts[0]);
      setConnectionState("connected");
      setStatus("Connected");
    } catch (err) {
      console.error("Base Account connection failed:", err);
      setError(err instanceof Error ? err.message : "Connection failed");
      setStatus("Connection failed");
      setConnectionState("disconnected");
      throw err;
    } finally {
      setIsConnecting(false);
    }
  }, [isConnecting, provider]);

  const disconnect = useCallback(() => {
    setConnectionState("disconnected");
    setUniversalAddress(null);
    setStatus("Disconnected");
    setError(null);
  }, []);

  const signTypedData = useCallback(async (typedData: any): Promise<string> => {
    if (!provider || !universalAddress) {
      throw new Error("Not connected to wallet");
    }

    try {
      return await provider.request({
        method: "eth_signTypedData_v4",
        params: [universalAddress, JSON.stringify(typedData)],
      }) as string;
    } catch (err) {
      console.error("Failed to sign typed data:", err);
      throw err instanceof Error ? err : new Error("Failed to sign");
    }
  }, [provider, universalAddress]);

  return {
    isConnected: connectionState === "connected",
    isConnecting,
    universalAddress,
    connectionState,
    connect,
    disconnect,
    signTypedData,
    status,
    error,
  };
}
