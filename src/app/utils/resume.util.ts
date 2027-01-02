export type ResumeMainView = 'player' | 'library';
export type ResumeMobilePanel = 'list' | 'lyrics' | 'viz';
export type ResumeRightPanel = 'viz' | 'karaoke';

export interface ResumeViewState {
  mainView: ResumeMainView;
  mobilePanel: ResumeMobilePanel;
  rightPanel: ResumeRightPanel;
}

export interface ResumeState {
  songId: string;
  seconds: number;
  view: ResumeViewState;
}

export const RESUME_SAVE_INTERVAL_MS = 5000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isResumeState(value: unknown): value is ResumeState {
  if (!isRecord(value)) return false;
  const songId = value['songId'];
  const seconds = value['seconds'];
  const view = value['view'];
  if (typeof songId !== 'string' || songId.length === 0) return false;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return false;
  }
  if (!isRecord(view)) return false;
  const mainView = view['mainView'];
  const mobilePanel = view['mobilePanel'];
  const rightPanel = view['rightPanel'];
  return (
    (mainView === 'player' || mainView === 'library') &&
    (mobilePanel === 'list' ||
      mobilePanel === 'lyrics' ||
      mobilePanel === 'viz') &&
    (rightPanel === 'viz' || rightPanel === 'karaoke')
  );
}
