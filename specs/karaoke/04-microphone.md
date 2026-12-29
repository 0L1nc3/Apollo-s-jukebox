# 04. Microphone service

## Files
`interfaces/mic-input.interface.ts`, token `MIC_INPUT`, `services/mic-input.service.ts`, binding
in `app.config.ts`.

## Contract
```ts
export type MicError = 'denied' | 'not-found' | 'unsupported' | 'unknown';
export interface IMicInput {
  start(): Promise<MicError | null>;
  level(): number;   // current RMS; 0 when off
  stop(): void;      // idempotent
}
```

## Rules
- `getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } })`.
- Uses its **own** `AudioContext`, created before the first `await` (inside the gesture) and with `resume()`;
  it does not reuse `AudioService`'s.
- The analyzer **does not** connect to `destination` (avoids feedback). Source connects only to the
  analyzer. `fftSize` is 2048 and `level()` reads the time-domain buffer with the `rms` helper.
- `stop()` is idempotent: stops all tracks, disconnects, closes the `AudioContext`, and resets level to 0.
- If `stop()` arrives while `start()` is waiting for permission, the stream that arrives is closed immediately.
  The stopped `start()` resolves `null`, and must not affect a newer `start()`.
- Two consecutive `start()` calls do not open two streams: while pending they share the same promise; when
  already active they resolve `null` immediately without requesting permission again.
- Missing `mediaDevices`/`getUserMedia` returns `unsupported` before creating a context. Any failure after
  creating it cleans up the stream and context.

## Required tests (`mic-input.service.browser-api.spec.ts`, restored globals)
Success; `NotAllowedError` -> `denied`; `NotFoundError` -> `not-found`; no `mediaDevices` -> `unsupported`;
other error -> `unknown`; `stop` twice; `stop` during `start`; double `start`; the analyzer never reaches
`destination`.
