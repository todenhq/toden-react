import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { Field, FieldGroup, fieldControlProps } from './field';
import { BusinessContactEmailField } from '../BusinessContactEmailField';

const render = (props: Partial<Parameters<typeof Field>[0]>) =>
  renderToStaticMarkup(
    <Field id="f" label="Website" {...props}>
      {(control) => <input {...control} />}
    </Field>,
  );

describe('a form field', () => {
  it('ties the label, the control and the line under it together', () => {
    const html = render({ hint: 'Where customers find you' });
    expect(html).toContain('for="f"');
    expect(html).toContain('<input id="f" aria-describedby="f-hint"/>');
    expect(html).toContain('<p id="f-hint"');
  });

  it('shows the error in place of the hint, with an icon, and marks the control invalid', () => {
    const html = render({ hint: 'Where customers find you', error: 'Enter a website like example.com' });
    expect(html).toContain('<input id="f" aria-describedby="f-error" aria-invalid="true"/>');
    expect(html).toContain('id="f-error"');
    expect(html).not.toContain('f-hint');
    // Not colour alone: the icon travels with the words.
    expect(html).toMatch(/id="f-error"[^>]*><svg[^>]*aria-hidden="true"/);
    // Announced as it appears, without interrupting.
    expect(html).toContain('aria-live="polite"');
  });

  it('tags an optional field "Optional" inside its label, and marks a required one aria-required, never with an asterisk', () => {
    expect(render({ optional: 'Optional' })).toMatch(/<label[^>]*for="f"[^>]*>Website<span class="[^"]*rounded-full border border-border bg-secondary[^"]*text-secondary-foreground[^"]*">Optional<\/span><\/label>/);
    const required = render({ required: true });
    expect(required).toContain('aria-required="true"');
    expect(required).not.toContain('*');
  });

  it('describes nothing when there is nothing under the field', () => {
    expect(fieldControlProps('f', {})).toEqual({ id: 'f' });
  });
});

describe("a field's box", () => {
  const boxed = (error?: string) =>
    renderToStaticMarkup(
      <FieldGroup title="Company details" description="As the register has them">
        <Field id="e" label="Business email" error={error}>
          {(control) => <input {...control} />}
        </Field>
      </FieldGroup>,
    );

  it('is the bordered box under the label, with the control first and no decorative icon', () => {
    const html = boxed();
    expect(html).toMatch(/role="group" aria-labelledby="([^"]+)".*<p id="\1"[^>]*>Company details<\/p>/);
    expect(html).toMatch(/<label[^>]*for="e"[^>]*>Business email<\/label><div[^>]*class="verification-field-box[^"]*border border-input bg-background/);
    // User decision 2026-12-11: the label names the field; no icon at the box's start.
    expect(html).toMatch(/verification-field-box[^>]*><div class="min-w-0 flex-1"><input/);
    expect(html).not.toContain('<svg');
  });

  it('draws the error edge when the field is in error', () => {
    const html = boxed('Enter a valid email address.');
    expect(html).toContain('data-invalid="true"');
    expect(html).toContain('data-[invalid]:border-destructive');
    expect(html).toContain('aria-invalid="true"');
  });

  it('takes the box off the control inside it', () => {
    const css = readFileSync(join(new URL('.', import.meta.url).pathname, '../../globals.css'), 'utf8');
    expect(css).toContain('.verification-root .verification-field-box .verification-field {');
  });

  it("keeps a control's own glyph showing inside the box (the date's calendar)", () => {
    const css = readFileSync(join(new URL('.', import.meta.url).pathname, '../../globals.css'), 'utf8');
    expect(css).not.toMatch(/verification-field-box[^{]*svg[^{]*\{\s*display:\s*none/);
    expect(css).not.toContain('data-field-glyph');
  });
});

describe('an email error', () => {
  it('shows at once for a value already there, and not for an empty box', () => {
    const shown = renderToStaticMarkup(<BusinessContactEmailField value="not-an-email" valid={false} onChange={() => undefined} />);
    expect(shown).toContain('aria-invalid="true"');
    expect(shown).toContain('id="contactEmail-error"');
    const empty = renderToStaticMarkup(<BusinessContactEmailField value="" valid onChange={() => undefined} />);
    expect(empty).not.toContain('aria-invalid="true"');
    expect(empty).toContain('id="contactEmail-hint"');
  });
});
