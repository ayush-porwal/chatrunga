/** Reading HTTP range and length headers, for downloads that resume (puzzle and game databases). */

/** The full length a 416 reports (`Content-Range: bytes` + `*` + `/N`); null when absent or malformed. */
export function rangeTotal(value: string | null): number | null {
  const match = /^bytes \*\/(\d+)$/.exec(value?.trim() ?? "");
  return match ? Number(match[1]) : null;
}

/** The full size a 206 reports (`Content-Range: bytes START-END/TOTAL`); null when absent or `*`. */
export function rangeSize(value: string | null): number | null {
  const match = /^bytes \d+-\d+\/(\d+)$/.exec(value?.trim() ?? "");
  return match ? Number(match[1]) : null;
}

/** Where a 206 continues (`Content-Range: bytes START-END/TOTAL`); null when absent or malformed. */
export function rangeStart(value: string | null): number | null {
  const match = /^bytes (\d+)-\d+\/(\d+|\*)$/.exec(value?.trim() ?? "");
  return match ? Number(match[1]) : null;
}

export function parseContentLength(value: string | null): number | null {
  const parsed = Number(value);
  return value && Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
