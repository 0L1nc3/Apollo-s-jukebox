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
- The analyzer **does not** connect to `destination` (avoids feedback).
- `stop()` stops all tracks and closes the `AudioContext`.
- If `stop()` arrives while `start()` is waiting for permission, the stream that arrives is closed immediately.
- Two consecutive `start()` calls do not open two streams.

## Required tests (`mic-input.service.browser-api.spec.ts`, restored globals)
Success; `NotAllowedError` -> `denied`; `NotFoundError` -> `not-found`; no `mediaDevices` -> `unsupported`;
other error -> `unknown`; `stop` twice; `stop` during `start`; double `start`; the analyzer never reaches
`destination`.
