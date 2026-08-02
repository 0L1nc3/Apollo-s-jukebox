declare module 'buffer' {
  export class Buffer extends Uint8Array {
    static from(value: string | ArrayBuffer | Uint8Array | ArrayLike<number>, encoding?: string): Buffer;
    static isBuffer(value: unknown): boolean;
    static concat(list: readonly Uint8Array[], totalLength?: number): Buffer;
    static byteLength(value: string | Uint8Array, encoding?: string): number;
    static alloc(size: number): Buffer;
    static allocUnsafe(size: number): Buffer;
  }
}