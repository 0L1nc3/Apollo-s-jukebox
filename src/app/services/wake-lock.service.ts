import { Injectable } from '@angular/core';
import { IWakeLockService } from '../interfaces/wake-lock.interface';

@Injectable({ providedIn: 'root' })
export class WakeLockService implements IWakeLockService {
  private sentinel: WakeLockSentinel | null = null;
  private pending: { id: number; promise: Promise<void> } | null = null;
  private requestId = 0;

  request(): Promise<void> {
    if (this.sentinel) return Promise.resolve();
    if (this.pending && this.pending.id === this.requestId) {
      return this.pending.promise;
    }
    const wakeLock = this.getWakeLock();
    if (!wakeLock || typeof wakeLock.request !== 'function') {
      return Promise.resolve();
    }
    const id = this.requestId;
    const promise = this.acquire(wakeLock, id).finally(() => {
      if (this.pending?.promise === promise) this.pending = null;
    });
    this.pending = { id, promise };
    return promise;
  }

  async release(): Promise<void> {
    this.requestId += 1;
    const sentinel = this.sentinel;
    this.sentinel = null;
    if (sentinel) await this.releaseSentinel(sentinel);
  }

  private getWakeLock(): WakeLock | null {
    const nav = navigator as unknown as { wakeLock?: WakeLock };
    return nav.wakeLock ?? null;
  }

  private async acquire(wakeLock: WakeLock, id: number): Promise<void> {
    try {
      const sentinel = await wakeLock.request('screen');
      if (id !== this.requestId) {
        await this.releaseSentinel(sentinel);
        return;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (this.sentinel === sentinel) this.sentinel = null;
      });
    } catch {
      // Unsupported, rejected or interrupted requests are ignored silently.
    }
  }

  private async releaseSentinel(sentinel: WakeLockSentinel): Promise<void> {
    try {
      await sentinel.release();
    } catch {
      // Releasing an already released or invalid sentinel is ignored.
    }
  }
}
