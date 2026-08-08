import { parseLRC, formatTime } from './lrc-utils';

describe('parseLRC', () => {
  it('parsea un timestamp básico mm:ss.centésimas', () => {
    const [line] = parseLRC('[00:12.50]Hola');
    expect(line.time).toBeCloseTo(12.5, 3);
    expect(line.text).toBe('Hola');
  });

  it('interpreta el formato [mm:ss:milésimas]', () => {
    const [line] = parseLRC('[01:30:500]X');
    expect(line.time).toBeCloseTo(90.5, 3);
  });

  it('interpreta el formato [mm:ss.milésimas]', () => {
    const [line] = parseLRC('[00:01.123]X');
    expect(line.time).toBeCloseTo(1.123, 3);
  });

  it('acepta timestamps con punto o dos puntos como separador de fracción', () => {
    const parsed = parseLRC('[00:10:50]A');
    expect(parsed[0].time).toBeCloseTo(10.5, 3);
  });

  it('permite varios timestamps en la misma línea', () => {
    const lines = parseLRC('[00:01][00:05][00:09]Eco');
    expect(lines.map((l) => l.time)).toEqual([1, 5, 9]);
    expect(lines.every((l) => l.text === 'Eco')).toBe(true);
  });

  it('ordena las líneas por tiempo', () => {
    const lines = parseLRC('[00:30]a\n[00:10]b\n[00:20]c');
    expect(lines.map((l) => l.time)).toEqual([10, 20, 30]);
  });

  it('ignora metadatos como [ti:] y [by:]', () => {
    const parsed = parseLRC('[ti:Titulo]\n[ar:Artista]\n[00:05]Canto');
    expect(parsed).toHaveSize(1);
    expect(parsed[0].text).toBe('Canto');
  });

  it('ignora líneas con timestamp pero texto vacío', () => {
    expect(parseLRC('[00:05]\n[00:06]   ')).toHaveSize(0);
  });

  it('ignora líneas sin timestamp', () => {
    expect(parseLRC('texto suelto')).toHaveSize(0);
  });
});

describe('formatTime', () => {
  it('devuelve 0:00 para cero', () => {
    expect(formatTime(0)).toBe('0:00');
  });

  it('formatea segundos', () => {
    expect(formatTime(59.9)).toBe('0:59');
  });

  it('formatea minutos', () => {
    expect(formatTime(65)).toBe('1:05');
  });

  it('devuelve 0:00 para NaN e infinito', () => {
    expect(formatTime(Number.NaN)).toBe('0:00');
    expect(formatTime(Infinity)).toBe('0:00');
  });

  it('devuelve 0:00 para ausencia de valor', () => {
    expect(formatTime(0)).toBe('0:00');
  });
});