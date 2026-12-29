import { Injectable, OnDestroy } from '@angular/core';
import { IMicInput, MicError } from '../interfaces/mic-input.interface';
import { rms } from '../utils/voice-detector';

const ANALYSER_FFT_SIZE = 2048;

function mapMicError(error: unknown): MicError {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError') return 'denied';
  if (name === 'NotFoundError') return 'not-found';
  return 'unknown';
}

@Injectable({ providedIn: 'root' })
export class MicInputService implements IMicInput, OnDestroy {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buffer: Float32Array | null = null;
  private active = false;
  private generation = 0;
  private pending: Promise<MicError | null> | null = null;

  start(): Promise<MicError | null> {
    if (this.active) return Promise.resolve(null);
    if (this.pending) return this.pending;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return Promise.resolve('unsupported');
    }

    let context: AudioContext;
    try {
      context = new AudioContext();
    } catch {
      return Promise.resolve('unknown');
    }

    const generation = ++this.generation;
    this.context = context;
    try {
      void Promise.resolve(context.resume()).catch(() => {});
    } catch {
      /* resume is best-effort */
    }

    const promise = this.open(generation, context);
    this.pending = promise;
    return promise;
  }

  level(): number {
    if (!this.active || !this.analyser || !this.buffer) return 0;
    this.analyser.getFloatTimeDomainData(this.buffer);
    return rms(this.buffer);
  }

  stop(): void {
    this.generation++;
    this.cleanup();
  }

  ngOnDestroy(): void {
    this.stop();
  }

  private async open(
    generation: number,
    context: AudioContext,
  ): Promise<MicError | null> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });

      if (generation !== this.generation) {
        this.stopTracks(stream);
        this.closeContext(context);
        return null;
      }

      this.stream = stream;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = ANALYSER_FFT_SIZE;
      source.connect(analyser);
      this.source = source;
      this.analyser = analyser;
      this.buffer = new Float32Array(ANALYSER_FFT_SIZE);
      this.active = true;
      this.pending = null;
      return null;
    } catch (error) {
      if (generation === this.generation) {
        this.cleanup();
        this.pending = null;
      } else {
        this.closeContext(context);
      }
      return mapMicError(error);
    }
  }

  private cleanup(): void {
    this.pending = null;
    this.active = false;
    this.analyser = null;
    this.buffer = null;

    const source = this.source;
    this.source = null;
    if (source) {
      try {
        source.disconnect();
      } catch {
        /* already disconnected */
      }
    }

    const stream = this.stream;
    this.stream = null;
    if (stream) this.stopTracks(stream);

    const context = this.context;
    this.context = null;
    this.closeContext(context);
  }

  private stopTracks(stream: MediaStream): void {
    for (const track of stream.getTracks()) track.stop();
  }

  private closeContext(context: AudioContext | null): void {
    if (!context) return;
    try {
      void Promise.resolve(context.close()).catch(() => {});
    } catch {
      /* already closed */
    }
  }
}
