import { DESIGN_HEIGHT, DESIGN_WIDTH } from "@/config/design";

/** A media area in design px (as in Figma), relative to the template, not the screen. */
export interface ZoneRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The rect as percent of the page, the units `createCustomZone` takes. Counts in the bars
 * AspectRatioContainer adds when the screen's aspect differs from the design's (the same math:
 * the template fitted to the page and centred), so the zone lands on the slot the template draws.
 * Works out the box from the page size, not from the DOM, so it can be called at any time.
 */
export function zonePercent(rect: ZoneRect): ZoneRect {
  const pageWidth = window.innerWidth;
  const pageHeight = window.innerHeight;
  const scale = Math.min(pageWidth / DESIGN_WIDTH, pageHeight / DESIGN_HEIGHT);
  const left = (pageWidth - DESIGN_WIDTH * scale) / 2;
  const top = (pageHeight - DESIGN_HEIGHT * scale) / 2;
  return {
    left: ((left + rect.left * scale) / pageWidth) * 100,
    top: ((top + rect.top * scale) / pageHeight) * 100,
    width: ((rect.width * scale) / pageWidth) * 100,
    height: ((rect.height * scale) / pageHeight) * 100,
  };
}
