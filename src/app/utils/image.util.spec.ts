import { readImageFile, ImageError } from './image.util';
import { BrowserApiMock, FakeFileReader, FakeImage } from '../testing/browser-api.mock';

describe('image.util (browser-api)', () => {
  const mock = new BrowserApiMock();
  let origCreate: typeof document.createElement;

  beforeEach(() => {
    origCreate = document.createElement.bind(document);
  });

  afterEach(() => {
    mock.restore();
  });

  function stubCanvas(dataUrl = 'data:image/jpeg;base64,QUJD') {
    const canvas: any = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: jasmine.createSpy('drawImage') }),
      toDataURL: () => dataUrl,
    };
    spyOn(document, 'createElement').and.callFake((tag: string) => {
      if (tag === 'canvas') return canvas;
      return origCreate(tag);
    });
    return canvas;
  }

  it('rejects an invalid type', async () => {
    const file = new File(['x'], 'a.gif', { type: 'image/gif' });
    await expectAsync(readImageFile(file)).toBeRejectedWithError(ImageError, 'invalid-type');
  });

  it('rejects a file that is too large', async () => {
    const big = new File([new Uint8Array(13 * 1024 * 1024)], 'a.png', { type: 'image/png' });
    await expectAsync(readImageFile(big)).toBeRejectedWithError(ImageError, 'too-large');
  });

  it('reads and scales a valid image', async () => {
    mock.define(window as any, 'FileReader', FakeFileReader);
    mock.define(window as any, 'Image', FakeImage);
    stubCanvas();
    const file = new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' });
    const res = await readImageFile(file);
    expect(res.mime).toBe('image/jpeg');
    expect(res.data instanceof Uint8Array).toBeTrue();
    expect(res.data.length).toBeGreaterThan(0);
  });

  it('fails when there is no 2d context', async () => {
    mock.define(window as any, 'FileReader', FakeFileReader);
    mock.define(window as any, 'Image', FakeImage);
    const canvas: any = { width: 0, height: 0, getContext: () => null, toDataURL: () => '' };
    spyOn(document, 'createElement').and.callFake((tag: string) => (tag === 'canvas' ? canvas : origCreate(tag)));
    const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
    await expectAsync(readImageFile(file)).toBeRejectedWithError(ImageError, 'read-failed');
  });

  it('fails when FileReader fails', async () => {
    class BadReader {
      onload: any; onerror: any; result: any;
      readAsDataURL() { Promise.resolve().then(() => this.onerror?.(new Error('x'))); }
    }
    mock.define(window as any, 'FileReader', BadReader);
    mock.define(window as any, 'Image', FakeImage);
    stubCanvas();
    const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
    await expectAsync(readImageFile(file)).toBeRejectedWithError(ImageError, 'read-failed');
  });

  it('fails when Image fails', async () => {
    class BadImage {
      onload: any; onerror: any;
      set src(_v: string) { Promise.resolve().then(() => this.onerror?.(new Error('x'))); }
    }
    mock.define(window as any, 'FileReader', FakeFileReader);
    mock.define(window as any, 'Image', BadImage);
    stubCanvas();
    const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
    await expectAsync(readImageFile(file)).toBeRejectedWithError(ImageError, 'read-failed');
  });
});
