import { Observable } from 'rxjs';

export interface IPwaService {
  /** Observable: true when the browser allows installing the app (beforeinstallprompt). */
  readonly canInstall$: Observable<boolean>;
  /** Observable: true when a new service worker version is ready to activate. */
  readonly updateAvailable$: Observable<boolean>;
  /** true on iOS Safari (does not fire beforeinstallprompt); a manual install hint is shown. */
  readonly iosInstallHint: boolean;
  /** Shows the native install dialog. */
  install(): Promise<void>;
  /** Activates the new SW version and reloads the app. */
  applyUpdate(): Promise<void>;
}
