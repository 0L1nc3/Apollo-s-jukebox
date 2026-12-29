import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NowPlayingDirective } from './now-playing.directive';

@Component({
  standalone: true,
  imports: [NowPlayingDirective],
  template: `<div style="width:100px"><span npNowPlaying class="host">short</span></div>`,
})
class HostComponent {}

describe('NowPlayingDirective', () => {
  it('creates the host with the directive without errors', async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement.querySelector('[npNowPlaying]');
    expect(el).toBeTruthy();
    expect(el.classList.contains('overflows')).toBeFalse();
  });
});
