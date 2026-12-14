import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CameraChooser } from './CameraChooser';
import { TopBar } from './ImmersiveControls';
import { BottomBar } from './ImmersiveBottomBar';
import { ImmersiveOverlay } from './ImmersiveOverlay';

const TWO = {
  cameras: [
    { deviceId: 'built-in', label: 'FaceTime HD Camera' },
    { deviceId: 'phone', label: 'Example iPhone Camera' },
  ],
  currentId: 'built-in',
  onChoose: () => undefined,
};

describe('the camera chooser button', () => {
  it('is offered with two cameras or more, named for what it does', () => {
    const html = renderToStaticMarkup(<CameraChooser choice={TWO} />);
    expect(html).toContain('aria-label="Switch camera"');
    expect(html).toContain('aria-haspopup="dialog"');
  });

  it('is not drawn with a single camera, or with none listed yet', () => {
    expect(renderToStaticMarkup(<CameraChooser choice={{ ...TWO, cameras: TWO.cameras.slice(0, 1) }} />)).toBe('');
    expect(renderToStaticMarkup(<CameraChooser choice={null} />)).toBe('');
  });

  it('keeps a 44 target when drawn smaller on the inline camera', () => {
    const html = renderToStaticMarkup(<CameraChooser choice={TWO} size={30} />);
    expect(html).toContain('width:30px');
    expect(html).toMatch(/inset:-7px/);
  });

  it('sits at the end of the scan top bar, and gives way to photo mode’s close', () => {
    const scan = renderToStaticMarkup(<TopBar onBack={() => undefined} documentLabel="Passport" cameraChoice={TWO} />);
    expect(scan).toContain('aria-label="Switch camera"');
    const photo = renderToStaticMarkup(
      <TopBar onBack={() => undefined} documentLabel="Passport" cameraChoice={TWO} onClose={() => undefined} />,
    );
    expect(photo).not.toContain('aria-label="Switch camera"');
  });

  it('carries a caption under it in the desktop bottom row, at the side buttons\' size', () => {
    const html = renderToStaticMarkup(<CameraChooser choice={TWO} size={52} caption="Switch camera" />);
    expect(html).toContain('width:52px');
    expect(html).toMatch(/top:58px[^"]*">Switch camera<\/span>/);
  });
});

describe('the desktop scan bars', () => {
  const bar = (start: React.ReactNode) =>
    renderToStaticMarkup(
      <BottomBar
        start={start}
        onUpload={() => undefined}
        onCapture={() => undefined}
        busy={false}
        progress={0}
        blockedReason={null}
        hasTorch={false}
        torch={false}
        onToggleTorch={() => undefined}
        primaryColor="#5645F5"
      />,
    );

  it('puts the chooser first, level with the shutter, and moves upload to the end', () => {
    const html = bar(<CameraChooser choice={TWO} size={52} caption="Switch camera" />);
    const chooser = html.indexOf('aria-label="Switch camera"');
    const shutter = html.indexOf('aria-label="Capture document');
    const upload = html.indexOf('aria-label="Upload a photo instead"');
    expect(chooser).toBeGreaterThan(-1);
    expect(chooser).toBeLessThan(shutter);
    expect(shutter).toBeLessThan(upload);
  });

  it('keeps upload at the end when there is only one camera to choose', () => {
    const html = bar(<CameraChooser choice={{ ...TWO, cameras: TWO.cameras.slice(0, 1) }} />);
    expect(html.indexOf('aria-label="Capture document')).toBeLessThan(html.indexOf('aria-label="Upload a photo instead"'));
  });

  it('keeps a phone\'s order with no start control: upload, shutter', () => {
    const html = bar(undefined);
    expect(html.indexOf('aria-label="Upload a photo instead"')).toBeLessThan(html.indexOf('aria-label="Capture document'));
  });

  it('names the side beside close in the top bar, with no chooser there', () => {
    const html = renderToStaticMarkup(
      <TopBar onBack={() => undefined} documentLabel="Passport" side="front" cameraChoice={null} onClose={() => undefined} />,
    );
    expect(html).toContain('· Front');
    expect(html).toContain('aria-label="Close"');
    expect(html).not.toContain('aria-label="Switch camera"');
  });

  it('lays the whole overlay out for the desktop window only when asked', () => {
    const overlay = (desktop: boolean) =>
      renderToStaticMarkup(
        <ImmersiveOverlay
          desktop={desktop}
          side="front"
          documentLabel="Passport"
          specimen={{ idType: 'passport', title: 'Passport', country: 'Nigeria', side: 'front' }}
          showSpecimen={false}
          guideAspect={1.42}
          framing="none"
          progress={0}
          hint="Too dark. Move somewhere brighter."
          hintTone="warning"
          busy={false}
          torch={false}
          hasTorch={false}
          onToggleTorch={() => undefined}
          onCapture={() => undefined}
          onBack={() => undefined}
          onUpload={() => undefined}
          onClose={() => undefined}
          primaryColor="#5645F5"
          cameraChoice={TWO}
          note={<p>NOTE</p>}
        />,
      );
    const desk = overlay(true);
    // Top: back, the document, close; the light instruction under them.
    expect(desk.indexOf('aria-label="Close"')).toBeLessThan(desk.indexOf('Too dark'));
    // Bottom: the note, then chooser, shutter, upload.
    expect(desk.indexOf('NOTE')).toBeLessThan(desk.indexOf('aria-label="Switch camera"'));
    expect(desk.indexOf('aria-label="Switch camera"')).toBeLessThan(desk.indexOf('aria-label="Capture document'));
    const phone = overlay(false);
    expect(phone).not.toContain('aria-label="Close"');
    expect(phone).not.toContain('NOTE');
    expect(phone.indexOf('aria-label="Switch camera"')).toBeLessThan(phone.indexOf('Too dark'));
  });
});

