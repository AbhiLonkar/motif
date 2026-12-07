/**
 * Safe-area ("safe triangle") geometry for hover-driven surfaces: hover cards and submenus.
 * When the pointer leaves a trigger, the triangle from the exit point to the facing edge of the
 * floating surface is "safe": moving diagonally inside it towards the surface must not close it
 * (or, in a menu, must not open a sibling's submenu). Pure functions, no DOM.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function isPointInBox(point: Point, box: Box) {
  return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
}

/** Ray-casting point-in-polygon (polygon given as ordered vertices). */
export function isPointInPolygon(point: Point, polygon: readonly Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    const crosses =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * The "safe" triangle from the point where the pointer left the trigger to the edge of the
 * surface that faces it. Returns an empty polygon when the exit point overlaps the surface.
 */
export function getSafePolygon(exit: Point, surface: Box): Point[] {
  if (exit.y <= surface.top) {
    // Surface below the exit point: aim at its top edge.
    return [exit, { x: surface.left, y: surface.top }, { x: surface.right, y: surface.top }];
  }
  if (exit.y >= surface.bottom) {
    return [exit, { x: surface.right, y: surface.bottom }, { x: surface.left, y: surface.bottom }];
  }
  if (exit.x <= surface.left) {
    return [exit, { x: surface.left, y: surface.bottom }, { x: surface.left, y: surface.top }];
  }
  if (exit.x >= surface.right) {
    return [exit, { x: surface.right, y: surface.top }, { x: surface.right, y: surface.bottom }];
  }
  return [];
}

/** True when `point` is on the surface or inside the safe triangle towards it. */
export function isPointInSafeArea(point: Point, exit: Point, surface: Box) {
  return isPointInBox(point, surface) || isPointInPolygon(point, getSafePolygon(exit, surface));
}

/** A DOMRect (or any rect) as a Box. */
export function toBox(rect: { left: number; top: number; right: number; bottom: number }): Box {
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
}
