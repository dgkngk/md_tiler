export type DropZone = 'top' | 'right' | 'bottom' | 'left' | 'center';

export function detectDropZone(clientX: number, clientY: number, rect: DOMRect): DropZone {
  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;

  if (x > 0.33 && x < 0.67 && y > 0.33 && y < 0.67) {
    return 'center';
  }

  const distTop = y;
  const distRight = 1 - x;
  const distBottom = 1 - y;
  const distLeft = x;
  const min = Math.min(distTop, distRight, distBottom, distLeft);

  if (min === distTop) return 'top';
  if (min === distRight) return 'right';
  if (min === distBottom) return 'bottom';
  return 'left';
}
