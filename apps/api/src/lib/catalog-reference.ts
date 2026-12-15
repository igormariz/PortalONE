export function compareCatalogReferenceNamesPtBr(
  left: { name: string },
  right: { name: string },
): number {
  const primary = left.name.localeCompare(right.name, 'pt-BR', {
    sensitivity: 'base',
  });

  if (primary !== 0) {
    return primary;
  }

  return left.name.localeCompare(right.name, 'pt-BR');
}

export function catalogReferenceSlugBase(
  name: string,
  fallback: string,
): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');

  return normalized || fallback;
}

export function uniqueCatalogReferenceSlug(
  base: string,
  usedSlugs: Set<string>,
): string {
  if (!usedSlugs.has(base)) {
    return base;
  }

  let suffix = 2;

  while (true) {
    const suffixText = `-${suffix}`;
    const prefix = base
      .slice(0, Math.max(1, 60 - suffixText.length))
      .replace(/-+$/g, '');
    const candidate = `${prefix}${suffixText}`;

    if (!usedSlugs.has(candidate)) {
      return candidate;
    }

    suffix += 1;
  }
}
