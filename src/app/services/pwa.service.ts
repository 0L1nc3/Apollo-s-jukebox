import { Injectable, OnDestroy } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { BehaviorSubject, Observable } from 'rxjs';
import { IPwaService } from '../interfaces/pwa.interface';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class PwaService implements IPwaService, OnDestroy {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private readonly canInstall = new BehaviorSubject<boolean>(false);
  private readonly updateAvailable = new BehaviorSubject<boolean>(false);
  private readonly updateTimer: ReturnType<typeof setInterval> | null = null;

  readonly canInstall$: Observable<boolean> = this.canInstall.asObservable();
  readonly updateAvailable$: Observable<boolean> = this.updateAvailable.asObservable();
  readonly iosInstallHint: boolean;

  constructor(private swUpdate: SwUpdate) {
    this.iosInstallHint = this.detectIos();
    this.listenInstallPrompt();
    this.listenUpdates();
    if (this.swUpdate.isEnabled) {
      this.updateTimer = setInterval(() => void this.swUpdate.checkForUpdate(), UPDATE_CHECK_INTERVAL);
    }
  }

  async install(): Promise<void> {
    if (!this.deferredPrompt) return;
    const prompt = this.deferredPrompt;
    this.deferredPrompt = null;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome !== 'accepted') {
      this.canInstall.next(true);
    }
  }

  async applyUpdate(): Promise<void> {
    try {
      await this.swUpdate.activateUpdate();
    } finally {
      document.location.reload();
    }
  }

  ngOnDestroy(): void {
    if (this.updateTimer) clearInterval(this.updateTimer);
  }

  private listenInstallPrompt(): void {
    window.addEventListener('beforeinstallprompt', (event: Event) => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      this.canInstall.next(true);
    });
    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.canInstall.next(false);
    });
  }

  private listenUpdates(): void {
    this.swUpdate.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this.updateAvailable.next(true);
      }
    });
  }

  private detectIos(): boolean {
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!isIos) return false;
    const standalone =
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
    return !standalone;
  }
}
