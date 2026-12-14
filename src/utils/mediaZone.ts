import { DESIGN_HEIGHT, DESIGN_WIDTH } from "@/config/design";

/** A media area in design px (as in Figma), relative to the template, not the screen. */
export interface ZoneRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The rect as percent of the template, the units `createCustomZone` takes. */
export function zonePercent(rect: ZoneRect): ZoneRect {
  return {
    left: (rect.left / DESIGN_WIDTH) * 100,
    top: (rect.top / DESIGN_HEIGHT) * 100,
    width: (rect.width / DESIGN_WIDTH) * 100,
    height: (rect.height / DESIGN_HEIGHT) * 100,
  };
}
