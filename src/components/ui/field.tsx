'use client';

// One form field: its label, the control, and one line under it (the error, or
// else the hint). The control is the caller's (a text box, a picker, a date
// button), handed the ids and states it must carry so assistive technology
// reads the label, the line under it and the error as one field:
//   id                the label's target
//   aria-describedby  the line under the field, when there is one
//   aria-invalid      while an error shows
//   aria-required     when the field is required (a plain label says nothing)
//
// The label convention (user decision 2026-12-10): a required field has a
// plain label, an optional one an "Optional" tag beside it. No asterisks.
// The error carries an icon as well as its colour, so it does not rest on
// colour alone, and sits in a polite live region so it is announced when it
// appears without interrupting the person typing.
import React from 'react';
import { CircleAlert } from '../icons';
import { cn } from '../../lib/utils';
import { Label } from './label';

/**
 * Related fields under one title and line of why: the company's details, read
 * as one named group. Only a heading and spacing.
 */
export function FieldGroup({
  title,
  description,
  className,
  children,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const titleId = React.useId();
  return (
    <div role={title ? 'group' : undefined} aria-labelledby={title ? titleId : undefined} className={cn('space-y-4', className)}>
      {title ? (
        <div className="space-y-1">
          <p id={titleId} className="text-sm font-medium">
            {title}
          </p>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/**
 * The tag beside an optional field's label (user decision 2026-12-10): a
 * small pill in the text colour on the soft surface, with a hairline edge, so
 * it reads clearly in both themes. Inside the <label>, so a screen reader
 * reads it with the field's name. The label is a flex row so the pill sits in
 * the layout and keeps its distance from the field below.
 */
export function OptionalTag({ children }: { children: React.ReactNode }) {
  return (
    <span className="ms-2 inline-flex items-center rounded-full border border-border bg-secondary px-1.5 py-px align-middle text-[11px] font-medium leading-4 text-secondary-foreground">
      {children}
    </span>
  );
}

/**
 * A field's label on its own, for a control laid out without <Field> (a
 * sheet's text box, a questionnaire answer): the same flex row, so the
 * "Optional" tag sits beside the words and keeps its distance from the field.
 * A required field passes no `optional` and marks its control `aria-required`
 * instead; the label never carries an asterisk.
 */
export function FieldLabel({
  htmlFor,
  optional,
  className,
  children,
}: {
  htmlFor?: string;
  /** The tag's text for an optional field ("Optional"), or nothing when required. */
  optional?: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Label htmlFor={htmlFor} className={cn('flex flex-wrap items-center', className)}>
      {children}
      {optional ? <OptionalTag>{optional}</OptionalTag> : null}
    </Label>
  );
}

/**
 * The field's box, for a picker inside it to open its menu from: the menu
 * spans the whole box, not just the picker's own button.
 * Null outside a <Field>.
 */
const FieldBox = React.createContext<React.RefObject<HTMLDivElement | null> | null>(null);
export function useFieldBox(): React.RefObject<HTMLDivElement | null> | null {
  return React.useContext(FieldBox);
}

export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  'aria-required'?: true;
}

export interface FieldProps {
  id: string;
  label: React.ReactNode;
  /** The tag's text for an optional field ("Optional"), or nothing when required. */
  optional?: string | null;
  /** Marks the control `aria-required`. */
  required?: boolean;
  /** Shown under the control while there is no error. */
  hint?: React.ReactNode;
  /** Shown under the control, in place of the hint; marks the control invalid. */
  error?: React.ReactNode;
  /** Replaces the plain label (a label with an info tip beside it). */
  labelSlot?: React.ReactNode;
  className?: string;
  children: (control: FieldControlProps) => React.ReactNode;
}

/** The ids a field's control carries; exported for controls built without <Field>. */
export function fieldControlProps(
  id: string,
  { required, hint, error }: { required?: boolean; hint?: unknown; error?: unknown },
): FieldControlProps {
  const line = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return {
    id,
    ...(line ? { 'aria-describedby': line } : {}),
    ...(error ? { 'aria-invalid': true as const } : {}),
    ...(required ? { 'aria-required': true as const } : {}),
  };
}

/**
 * The label above, then the field's box: the bordered box every field in the
 * SDK has, with the control inside it and no box of its own
 * (.verification-field-box in globals.css). No decorative icon at its start
 * (user decision 2026-12-11): the label names the field, and an icon there
 * left the fields without one looking bare; only glyphs that say what a
 * control does stay (the date's calendar, a picker's chevron, a flag). The box carries the states: the
 * focus ring and the error edge. The hint or the error sits under the box.
 */
export function Field({ id, label, optional, required, hint, error, labelSlot, className, children }: FieldProps) {
  const boxRef = React.useRef<HTMLDivElement>(null);
  return (
    <div className={cn('space-y-2.5', className)}>
      {labelSlot ?? (
        <FieldLabel htmlFor={id} optional={optional}>
          {label}
        </FieldLabel>
      )}
      {/* The whole box is the target: a tap on the box's padding
          reaches the field. The box itself is not focusable; the control is,
          and the box shows its focus. */}
      <div
        ref={boxRef}
        data-invalid={error ? true : undefined}
        className={cn(
          'verification-field-box flex min-h-12 cursor-text items-center gap-2.5 rounded-xl border border-input bg-background px-3 py-2 text-base ring-offset-background',
          'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2',
          'has-[[aria-invalid=true]]:border-destructive data-[invalid]:border-destructive',
          'has-[button.verification-field]:cursor-pointer has-[button.verification-field]:hover:bg-accent/40',
        )}
        onClick={(e) => {
          const target = e.target as Element;
          if (target.closest('button, input, textarea, a, label, [role="combobox"]')) return;
          const field = boxRef.current?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
          if (!field) return;
          if (field.tagName === 'BUTTON') field.click();
          else field.focus();
        }}
      >
        <div className="min-w-0 flex-1">
          <FieldBox.Provider value={boxRef}>{children(fieldControlProps(id, { required, hint, error }))}</FieldBox.Provider>
        </div>
      </div>
      <div aria-live="polite">
        {error ? (
          <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm text-destructive">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * When to show a field's error: not while the person is still typing their
 * first answer, only once they leave the field; from then on it follows every
 * edit, so a fix clears it at once. A value already there when the field
 * appeared (the register's, a resumed session's) is judged straight away.
 */
export function useErrorAfterBlur(prefilled: boolean): { shown: boolean; onBlur: () => void } {
  const [shown, setShown] = React.useState(prefilled);
  return { shown, onBlur: () => setShown(true) };
}
