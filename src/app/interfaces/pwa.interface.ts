import { Observable } from 'rxjs';

export interface IPwaService {
  /** Observable: true cuando el navegador permite instalar la app (beforeinstallprompt). */
  readonly canInstall$: Observable<boolean>;
  /** Observable: true cuando hay una nueva versión del service worker lista para activar. */
  readonly updateAvailable$: Observable<boolean>;
  /** true en iOS Safari (no dispara beforeinstallprompt); se muestra hint de instalación manual. */
  readonly iosInstallHint: boolean;
  /** Muestra el diálogo nativo de instalación. */
  install(): Promise<void>;
  /** Activa la nueva versión del SW y recarga la app. */
  applyUpdate(): Promise<void>;
}
