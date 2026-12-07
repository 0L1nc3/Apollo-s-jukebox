import { TestBed, ComponentFixture } from '@angular/core/testing';
import { ThemeCustomizerComponent } from './theme-customizer.component';
import {
  BACKGROUND_SERVICE,
  CUSTOM_THEME_SERVICE,
  PREFERENCES_SERVICE,
  UI_I18N,
} from '../../interfaces/tokens';
import { DEFAULT_CUSTOM_THEME } from '../../models/custom-theme.model';
import { DEFAULT_BACKGROUND_CONFIG } from '../../models/background.model';

describe('ThemeCustomizerComponent', () => {
  let fixture: ComponentFixture<ThemeCustomizerComponent>;
  let component: ThemeCustomizerComponent;
  let customTheme: any;
  let bg: any;
  let prefs: any;
  let stored: any;

  beforeEach(async () => {
    stored = { ...DEFAULT_CUSTOM_THEME };
    customTheme = {
      loadStored: jasmine.createSpy('loadStored').and.callFake(() => ({ ...stored })),
      apply: jasmine.createSpy('apply'),
      save: jasmine.createSpy('save'),
      toDataUrl: jasmine.createSpy('toDataUrl').and.resolveTo('data:image/png;base64,abc'),
    };
    bg = { apply: jasmine.createSpy('apply') };
    prefs = {
      loadBackgroundConfig: jasmine.createSpy('loadBackgroundConfig').and.returnValue({ ...DEFAULT_BACKGROUND_CONFIG }),
      saveBackgroundConfig: jasmine.createSpy('saveBackgroundConfig'),
    };

    await TestBed.configureTestingModule({
      imports: [ThemeCustomizerComponent],
      providers: [
        { provide: CUSTOM_THEME_SERVICE, useValue: customTheme },
        { provide: BACKGROUND_SERVICE, useValue: bg },
        { provide: PREFERENCES_SERVICE, useValue: prefs },
        { provide: UI_I18N, useValue: { t: (k: string) => k } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ThemeCustomizerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('openModal carga draft/bg guardados y aplica', () => {
    stored.background = '#112233';
    prefs.loadBackgroundConfig.and.returnValue({ enabled: true, opacity: 0.5, image: 'x' });
    fixture.componentRef.setInput('activeTheme', 'custom');
    component.openModal();
    expect((component as any).open()).toBeTrue();
    expect((component as any).draft().background).toBe('#112233');
    expect((component as any).bgDraft().opacity).toBe(0.5);
    expect(customTheme.apply).toHaveBeenCalled();
    expect(bg.apply).toHaveBeenCalled();
  });

  it('closeModal restaura tema guardado y cierra', () => {
    component.openModal();
    (component as any).draft.set({ ...DEFAULT_CUSTOM_THEME, background: '#000000' });
    component.closeModal();
    expect((component as any).open()).toBeFalse();
    expect(customTheme.loadStored).toHaveBeenCalled();
    expect(bg.apply).toHaveBeenCalled();
  });

  it('onKeydown Escape cierra solo cuando está abierto', () => {
    const closeSpy = spyOn(component, 'closeModal').and.callThrough();
    component.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(closeSpy).not.toHaveBeenCalled();
    component.openModal();
    component.onKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closeSpy).toHaveBeenCalled();
  });

  it('onColor actualiza draft y aplica', () => {
    component.openModal();
    const ev = { target: { value: '#ff0000' } } as unknown as Event;
    component.onColor('background' as any, ev);
    expect((component as any).draft().background).toBe('#ff0000');
    expect(customTheme.apply).toHaveBeenCalled();
    expect(bg.apply).toHaveBeenCalled();
  });

  it('onGradient aplica gradiente válido e ignora inválido', () => {
    component.openModal();
    customTheme.apply.calls.reset();
    component.onGradient('solid');
    expect((component as any).draft().gradientKind).toBe('solid');
    expect(customTheme.apply).toHaveBeenCalled();

    customTheme.apply.calls.reset();
    component.onGradient('nope' as any);
    expect(customTheme.apply).not.toHaveBeenCalled();
  });

  it('applyPreset y resetDraft actualizan y aplican', () => {
    component.openModal();
    const preset = { name: 'p', theme: { ...DEFAULT_CUSTOM_THEME, background: '#abcdef' } } as any;
    component.applyPreset(preset);
    expect((component as any).draft().background).toBe('#abcdef');

    component.resetDraft();
    expect((component as any).draft()).toEqual(DEFAULT_CUSTOM_THEME);
    expect(customTheme.apply).toHaveBeenCalled();
  });

  it('removeImage y onImageOpacity actualizan bgDraft y aplican', () => {
    component.openModal();
    (component as any).bgDraft.set({ enabled: true, image: 'x', opacity: 1 });
    component.removeImage();
    expect((component as any).bgDraft().enabled).toBeFalse();
    expect((component as any).bgDraft().image).toBeUndefined();
    expect(bg.apply).toHaveBeenCalled();

    component.onImageOpacity({ target: { value: '0.4' } } as unknown as Event);
    expect((component as any).bgDraft().opacity).toBeCloseTo(0.4, 2);
  });

  it('onImageOpacity acota valores inválidos', () => {
    component.openModal();
    component.onImageOpacity({ target: { value: '2' } } as unknown as Event);
    expect((component as any).bgDraft().opacity).toBe(1);
    component.onImageOpacity({ target: { value: '-1' } } as unknown as Event);
    expect((component as any).bgDraft().opacity).toBe(0);
    component.onImageOpacity({ target: { value: 'nope' } } as unknown as Event);
    expect((component as any).bgDraft().opacity).toBe(1);
  });

  it('saveModal persiste y cierra; muestra error si falla', () => {
    fixture.componentRef.setInput('activeTheme', 'custom');
    component.openModal();
    component.saveModal();
    expect(customTheme.save).toHaveBeenCalled();
    expect(prefs.saveBackgroundConfig).toHaveBeenCalled();
    expect((component as any).open()).toBeFalse();

    component.openModal();
    customTheme.save.and.throwError('boom');
    component.saveModal();
    expect((component as any).errorMsg()).toBe('themeCustom.saveError');
  });

  it('onFileSelected carga imagen válida y maneja errores', async () => {
    component.openModal();
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    const input = { files: [file], value: 'x' } as unknown as HTMLInputElement;
    await component.onFileSelected({ target: input } as unknown as Event);
    expect(customTheme.toDataUrl).toHaveBeenCalled();
    expect((component as any).bgDraft().image).toBe('data:image/png;base64,abc');
    expect((component as any).bgDraft().enabled).toBeTrue();
    expect(input.value).toBe('');

    customTheme.toDataUrl.and.rejectWith({ code: 'too-large' });
    const input2 = { files: [file], value: 'y' } as unknown as HTMLInputElement;
    await component.onFileSelected({ target: input2 } as unknown as Event);
    expect((component as any).errorMsg()).toBe('themeCustom.tooLarge');

    customTheme.toDataUrl.and.rejectWith(new Error('bad'));
    const input3 = { files: [file], value: 'z' } as unknown as HTMLInputElement;
    await component.onFileSelected({ target: input3 } as unknown as Event);
    expect((component as any).errorMsg()).toBe('themeCustom.invalidImage');
  });

  it('onFileSelected ignora cuando no hay archivo', async () => {
    component.openModal();
    customTheme.toDataUrl.calls.reset();
    const input = { files: [], value: '' } as unknown as HTMLInputElement;
    await component.onFileSelected({ target: input } as unknown as Event);
    expect(customTheme.toDataUrl).not.toHaveBeenCalled();
  });

  it('calcula modalTitle/customizeIcon/contrastAdjusted', () => {
    expect((component as any).customizeIcon()).toBe('image');
    fixture.componentRef.setInput('activeTheme', 'custom');
    fixture.detectChanges();
    expect((component as any).customizeIcon()).toBe('palette');
    expect((component as any).modalTitle()).toBe('themeCustom.title');
    // contrastAdjusted is a boolean computed
    expect(typeof (component as any).contrastAdjusted()).toBe('boolean');
  });
});
