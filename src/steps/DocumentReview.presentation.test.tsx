import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DocumentReview } from './DocumentReview';

// The ID review (user, 2026-12-09): one card with a Front / Back tab above it,
// not the sides stacked; retake under it for the side shown.

const noop = () => undefined;
const review = (props: Partial<React.ComponentProps<typeof DocumentReview>> = {}) =>
  renderToStaticMarkup(
    <DocumentReview front="data:image/png;base64,AA==" back="data:image/png;base64,AB==" isBusy={false} onRetakeFront={noop} onRetakeBack={noop} {...props}>
      <button type="button">Continue</button>
    </DocumentReview>,
  );

describe('the document review', () => {
  it('shows a two-sided document as one card under a Front / Back tab, on the front', () => {
    const html = review();
    expect(html.match(/data-document-tile-ring/g)).toHaveLength(1);
    expect(html).toMatch(/role="tab" aria-selected="true"[^>]*><span[^>]*>Front<\/span>/);
    expect(html).toMatch(/role="tabpanel" aria-labelledby="[^"]+-front"/);
    expect(html).toContain('Both sides captured');
  });

  it('names the side its retake is for', () => {
    expect(review()).toContain('Retake front');
    expect(review({ source: 'upload' })).toContain('Replace front');
  });

  it('draws Retake and Replace with the mobile SDKs’ refresh glyph, 14 px', () => {
    for (const html of [review(), review({ source: 'upload' })]) {
      expect(html).toMatch(/<svg[^>]*class="h-3.5 w-3.5"[^>]*data-icon="RefreshCw"[^>]*>(?:(?!<\/button>).)*(Retake|Replace) front<\/button>/);
    }
  });

  it('opens on a side with a problem, its tab marked', () => {
    const html = review({ problemSides: ['back'] });
    expect(html).toMatch(/role="tab" aria-selected="true" aria-label="Back, needs a new photo"[^>]*><span[^>]*>Back<\/span><span aria-hidden="true" data-side-tabs-attention/);
    expect(html).toContain('Retake back');
  });

  it('keeps a one-sided document’s plain caption, with no tab', () => {
    const html = review({ back: null });
    expect(html).not.toContain('role="tablist"');
    expect(html).toMatch(/<figcaption[^>]*><span[^>]*>Front<\/span>/);
    expect(html).toMatch(/<button[^>]*>.*Retake<\/button>/);
  });
});
