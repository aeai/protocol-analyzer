export function moveItem<T>(
  items: readonly T[],
  from: number,
  to: number,
): T[] {
  const result = [...items];
  const [removed] = result.splice(from, 1);
  result.splice(to, 0, removed);
  return result;
}

export function getHeaderCellAtX(
  header: HTMLElement | null,
  clientX: number,
): HTMLElement | null {
  if (!header) {
    return null;
  }

  const cells = Array.from(
    header.querySelectorAll<HTMLElement>(".table-header-cell"),
  );

  for (const cell of cells) {
    const rect = cell.getBoundingClientRect();

    if (clientX >= rect.left && clientX <= rect.right) {
      return cell;
    }
  }

  return null;
}

export function computeInsertX(
  headerRect: DOMRect,
  cellRect: DOMRect,
  clientX: number,
): number {
  const isAfter = clientX > cellRect.left + cellRect.width / 2;
  return isAfter
    ? cellRect.right - headerRect.left
    : cellRect.left - headerRect.left;
}
