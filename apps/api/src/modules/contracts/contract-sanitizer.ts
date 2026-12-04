import sanitizeHtml from 'sanitize-html';

const STYLE_VALUE_PATTERNS: Record<string, RegExp[]> = {
  'text-align': [/^(left|center|right|justify)$/i],
  color: [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i],
  'background-color': [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i],
  'font-family': [/^[a-z0-9\s,'"_-]+$/i],
  'font-size': [/^\d+(?:\.\d+)?(?:pt|px|em|rem|%)$/i],
  'font-weight': [/^(normal|bold|bolder|lighter|[1-9]00)$/i],
  'font-style': [/^(normal|italic|oblique)$/i],
  'text-decoration': [/^(none|underline|line-through|overline)(\s+(underline|line-through|overline))*$/i],
  'line-height': [/^\d+(?:\.\d+)?(?:pt|px|em|rem|%)?$/i],
  'margin-left': [/^\d+(?:\.\d+)?(?:mm|cm|pt|px|em|rem|%)$/i],
  'margin-right': [/^\d+(?:\.\d+)?(?:mm|cm|pt|px|em|rem|%)$/i],
  'margin-top': [/^\d+(?:\.\d+)?(?:mm|cm|pt|px|em|rem|%)$/i],
  'margin-bottom': [/^\d+(?:\.\d+)?(?:mm|cm|pt|px|em|rem|%)$/i],
  'padding-left': [/^\d+(?:\.\d+)?(?:mm|cm|pt|px|em|rem|%)$/i],
  'text-indent': [/^\d+(?:\.\d+)?(?:mm|cm|pt|px|em|rem|%)$/i],
  width: [/^\d+(?:\.\d+)?(?:mm|cm|pt|px|em|rem|%)$/i, /^auto$/i],
  height: [/^\d+(?:\.\d+)?(?:mm|cm|pt|px|em|rem|%)$/i, /^auto$/i],
  'max-width': [/^\d+(?:\.\d+)?(?:mm|cm|pt|px|em|rem|%)$/i],
  float: [/^(left|right|none)$/i],
  'vertical-align': [/^(top|middle|bottom|baseline)$/i],
  display: [/^(inline|inline-block|block|none)$/i],
  'border-collapse': [/^(collapse|separate)$/i],
  border: [/^\d+(?:\.\d+)?(?:pt|px)?\s+(solid|dashed|dotted)\s+#[0-9a-f]{3,8}$/i, /^none$/i],
  'page-break-before': [/^always$/i],
  'break-before': [/^page$/i],
};

export function sanitizeContractHtml(html: string): string {
  return sanitizeHtml(html ?? '', {
    allowedTags: [
      'p',
      'br',
      'div',
      'span',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'strike',
      'h1',
      'h2',
      'h3',
      'h4',
      'ul',
      'ol',
      'li',
      'blockquote',
      'table',
      'thead',
      'tbody',
      'tfoot',
      'tr',
      'th',
      'td',
      'colgroup',
      'col',
      'img',
      'hr',
      'a',
    ],
    allowedAttributes: {
      '*': ['style', 'class'],
      a: ['href', 'target', 'rel'],
      img: [
        'src',
        'alt',
        'width',
        'height',
        'data-asset-id',
        'data-asset-width',
        'data-asset-align',
        'data-asset-float',
        'data-asset-caption',
        'data-contract-qr',
        'data-qr-content',
        'data-qr-size',
        'data-qr-align',
        'data-qr-caption',
      ],
      hr: ['data-page-break'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan'],
      col: ['span', 'width'],
    },
    allowedStyles: {
      '*': STYLE_VALUE_PATTERNS,
    },
    allowedSchemes: ['data'],
    allowedSchemesByTag: {
      img: ['data'],
      a: ['http', 'https', 'mailto'],
    },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    exclusiveFilter: (frame) => {
      if (frame.tag === 'img') {
        const hasAsset = Boolean(frame.attribs['data-asset-id']);
        const hasQr = frame.attribs['data-contract-qr'] === 'true';
        const hasDataSource = /^data:image\/(png|jpeg);base64,/i.test(
          frame.attribs.src ?? '',
        );
        return !hasAsset && !hasQr && !hasDataSource;
      }

      return false;
    },
  });
}
