/**
 * Version comparison for firmware filenames and hardware revision folder names.
 *
 * Extracted verbatim from `OTAService` so that the dashboard and the device-facing `/aura` endpoints
 * cannot disagree about which artifact is "latest" — a divergence there would make the UI report a
 * different release than the one devices actually download.
 *
 * Semantics: split on any run of non-digits and compare component-by-component numerically, so
 * `1.10.0` sorts above `1.9.0` and `10` above `2`. When every component ties, fall back to a
 * locale-aware string comparison, which keeps inputs such as `revA`/`revB` ordered sensibly.
 */
export const compareVersionStrings = (a?: string | null, b?: string | null): number => {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;

  const pa = String(a)
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map(component => parseInt(component, 10));
  const pb = String(b)
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map(component => parseInt(component, 10));

  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }

  return String(a).localeCompare(String(b));
};

/** Descending comparator, matching the ordering used throughout the firmware tree. */
export const byVersionDescending = (a?: string | null, b?: string | null): number => compareVersionStrings(b, a);
