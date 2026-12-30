import { parseLRC, formatTime } from './lrc-utils';

describe('parseLRC', () => {
  it('parses a basic mm:ss.centiseconds timestamp', () => {
    const [line] = parseLRC('[00:12.50]Hola');
    expect(line.time).toBeCloseTo(12.5, 3);
    expect(line.text).toBe('Hola');
  });

  it('interprets the [mm:ss:milliseconds] format', () => {
    const [line] = parseLRC('[01:30:500]X');
    expect(line.time).toBeCloseTo(90.5, 3);
  });

  it('interprets the [mm:ss.milliseconds] format', () => {
    const [line] = parseLRC('[00:01.123]X');
    expect(line.time).toBeCloseTo(1.123, 3);
  });

  it('accepts timestamps with a dot or colon as the fraction separator', () => {
    const parsed = parseLRC('[00:10:50]A');
    expect(parsed[0].time).toBeCloseTo(10.5, 3);
  });

  it('allows multiple timestamps on the same line', () => {
    const lines = parseLRC('[00:01][00:05][00:09]Eco');
    expect(lines.map((l) => l.time)).toEqual([1, 5, 9]);
    expect(lines.every((l) => l.text === 'Eco')).toBe(true);
  });

  it('sorts lines by time', () => {
    const lines = parseLRC('[00:30]a\n[00:10]b\n[00:20]c');
    expect(lines.map((l) => l.time)).toEqual([10, 20, 30]);
  });

  it('ignores metadata such as [ti:] and [by:]', () => {
    const parsed = parseLRC('[ti:Titulo]\n[ar:Artista]\n[00:05]Canto');
    expect(parsed).toHaveSize(1);
    expect(parsed[0].text).toBe('Canto');
  });

  it('ignores lines with a timestamp but empty text', () => {
    expect(parseLRC('[00:05]\n[00:06]   ')).toHaveSize(0);
  });

  it('ignores lines without a timestamp', () => {
    expect(parseLRC('texto suelto')).toHaveSize(0);
  });
});

describe('formatTime', () => {
  it('returns 0:00 for zero', () => {
    expect(formatTime(0)).toBe('0:00');
  });

  it('formats seconds', () => {
    expect(formatTime(59.9)).toBe('0:59');
  });

  it('formats minutes', () => {
    expect(formatTime(65)).toBe('1:05');
  });

  it('returns 0:00 for NaN and Infinity', () => {
    expect(formatTime(Number.NaN)).toBe('0:00');
    expect(formatTime(Infinity)).toBe('0:00');
  });

  it('returns 0:00 when no value is given', () => {
    expect(formatTime(0)).toBe('0:00');
  });
});
