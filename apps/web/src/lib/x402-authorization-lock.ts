/**
 * Best-effort in-process x402 authorization lock.
 *
 * This is not a distributed exactly-once primitive: serverless deployments can
 * run multiple isolates. Durable paymentNonce receipt lookup remains the
 * cross-instance recovery path. The lock prevents the common same-isolate
 * concurrent retry from paying upstream generation twice before settlement.
 */
export class X402AuthorizationLock {
  private readonly inFlight = new Set<string>();

  keyFor(payerAddress: string, paymentNonce: string): string {
    return `${payerAddress.toLowerCase()}:${paymentNonce.toLowerCase()}`;
  }

  tryAcquire(key: string): boolean {
    if (this.inFlight.has(key)) return false;
    this.inFlight.add(key);
    return true;
  }

  release(key: string): void {
    this.inFlight.delete(key);
  }

  size(): number {
    return this.inFlight.size;
  }

  clear(): void {
    this.inFlight.clear();
  }
}

export const vocalizeX402AuthorizationLock = new X402AuthorizationLock();
