import type { Color } from '@rook-and-roll/engine';

/**
 * Territory owner flag: a small pennant in the bottom-left corner of a 100×100 square, white or
 * black, so ownership reads without relying on the tint colour.
 */
export function Flag({ x, y, color }: { x: number; y: number; color: Color }) {
  const fill = color === 'w' ? '#ffffff' : '#1c1917';
  const edge = color === 'w' ? '#1c1917' : '#ffffff';
  return (
    <g pointerEvents="none">
      <line x1={x + 11} y1={y + 95} x2={x + 11} y2={y + 63} stroke={edge} strokeWidth={6} strokeLinecap="round" />
      <line x1={x + 11} y1={y + 95} x2={x + 11} y2={y + 63} stroke={fill} strokeWidth={3} strokeLinecap="round" />
      <path d={`M${x + 12} ${y + 63} L${x + 33} ${y + 70.5} L${x + 12} ${y + 78} Z`} fill={fill} stroke={edge} strokeWidth={2.5} strokeLinejoin="round" />
    </g>
  );
}
