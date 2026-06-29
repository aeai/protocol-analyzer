export interface GlobOptions {
  caseInsensitive?: boolean;
}

function matchGlob(pattern: string, text: string): boolean {
  let p = 0;
  let t = 0;
  let star = -1;
  let mark = 0;

  while (t < text.length) {
    if (p < pattern.length && pattern[p] === "*") {
      star = p;
      mark = t;
      p++;
    } else if (
      p < pattern.length &&
      (pattern[p] === "?" || pattern[p] === text[t])
    ) {
      p++;
      t++;
    } else if (star !== -1) {
      p = star + 1;
      mark++;
      t = mark;
    } else {
      return false;
    }
  }

  while (p < pattern.length && pattern[p] === "*") {
    p++;
  }
  return p === pattern.length;
}

export function compileGlob(
  pattern: string,
  options?: GlobOptions,
): (text: string) => boolean {
  const caseInsensitive = options?.caseInsensitive ?? false;
  const pat = caseInsensitive ? pattern.toLowerCase() : pattern;

  if (!pat.includes("*") && !pat.includes("?")) {
    if (caseInsensitive) {
      return (text: string): boolean => text.toLowerCase() === pat;
    }
    return (text: string): boolean => text === pat;
  }

  return (text: string): boolean =>
    matchGlob(pat, caseInsensitive ? text.toLowerCase() : text);
}
