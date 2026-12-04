import { Node } from '@tiptap/core';

export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,

  parseHTML() {
    return [{ tag: 'hr[data-page-break="true"]' }];
  },

  renderHTML() {
    return ['hr', { 'data-page-break': 'true' }];
  },
});

export const FONT_FAMILIES = [
  { label: 'Arial / Sans', value: 'Arial' },
  { label: 'Times / Serif', value: 'Times New Roman' },
  { label: 'Georgia', value: 'Georgia' },
  { label: 'Courier / Mono', value: 'Courier New' },
  { label: 'Inter', value: 'Inter' },
] as const;

export const FONT_SIZES = Array.from({ length: 29 }, (_, index) => index + 8);
export const LINE_HEIGHTS = ['1', '1.15', '1.5', '2'] as const;
