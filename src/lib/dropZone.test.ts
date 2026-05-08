import { describe, expect, it } from 'vitest';
import { detectDropZone, type DropZone } from './dropZone';

const rect = (x: number, y: number, w: number, h: number): DOMRect =>
  ({ x, y, width: w, height: h, left: x, top: y, right: x + w, bottom: y + h }) as DOMRect;

describe('detectDropZone', () => {
  describe('center detection', () => {
    it('returns center for exact center of rect', () => {
      const r = rect(0, 0, 300, 300);
      expect(detectDropZone(150, 150, r)).toBe('center');
    });

    it('returns center for slightly off-center', () => {
      const r = rect(0, 0, 300, 300);
      // (120, 140) => x=0.4, y=0.467, inside center zone
      expect(detectDropZone(120, 140, r)).toBe('center');
      expect(detectDropZone(180, 160, r)).toBe('center');
    });
  });

  describe('edge detection', () => {
    it('returns top for point near top edge', () => {
      const r = rect(0, 0, 300, 300);
      // (150, 20) => x=0.5, y=0.067 — outside center, closer to top
      expect(detectDropZone(150, 20, r)).toBe('top');
    });

    it('returns bottom for point near bottom edge', () => {
      const r = rect(0, 0, 300, 300);
      // (150, 280) => x=0.5, y=0.933 — outside center, closer to bottom
      expect(detectDropZone(150, 280, r)).toBe('bottom');
    });

    it('returns left for point near left edge', () => {
      const r = rect(0, 0, 300, 300);
      // (20, 150) => x=0.067, y=0.5 — outside center, closer to left
      expect(detectDropZone(20, 150, r)).toBe('left');
    });

    it('returns right for point near right edge', () => {
      const r = rect(0, 0, 300, 300);
      // (280, 150) => x=0.933, y=0.5 — outside center, closer to right
      expect(detectDropZone(280, 150, r)).toBe('right');
    });
  });

  describe('corner behavior', () => {
    it('returns top for top-left corner when closer to top', () => {
      const r = rect(0, 0, 300, 300);
      // (20, 40) => x=0.067, y=0.133 — outside center; distTop=0.133, distLeft=0.067 → min is left? Wait
      // Actually distTop=0.133, distLeft=0.067 => min is left. Let's pick values where top wins.
      // (60, 20) => x=0.2, y=0.067 — distTop=0.067, distLeft=0.2 => top wins
      expect(detectDropZone(60, 20, r)).toBe('top');
    });

    it('returns left for bottom-left corner when closer to left', () => {
      const r = rect(0, 0, 300, 300);
      // (20, 280) => x=0.067, y=0.933 — distBottom=0.067, distLeft=0.067 → tie between bottom and left.
      // Since bottom checked first, returns bottom. Let's adjust.
      // (30, 260) => x=0.1, y=0.867 — distBottom=0.133, distLeft=0.1 => left wins
      expect(detectDropZone(30, 260, r)).toBe('left');
    });
  });

  describe('offset rect', () => {
    it('works with rect not at origin', () => {
      const r = rect(200, 100, 400, 300);
      // Center of offset rect: (200+200, 100+150) = (400, 250)
      expect(detectDropZone(400, 250, r)).toBe('center');

      // Slightly off-center inside center zone
      expect(detectDropZone(350, 220, r)).toBe('center');

      // Near top edge
      expect(detectDropZone(400, 120, r)).toBe('top');

      // Near bottom edge
      expect(detectDropZone(400, 380, r)).toBe('bottom');

      // Near left edge
      expect(detectDropZone(230, 250, r)).toBe('left');

      // Near right edge
      expect(detectDropZone(570, 250, r)).toBe('right');
    });
  });
});
