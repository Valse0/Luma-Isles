/** World layout: one grid cell is 1 x 1 unit; +x is East and +z is South. */
export const Y_TOP = 0.3; // top surface of land tiles
export const Y_BOTTOM = -1.1; // bottom of tile columns (hidden below the sea)
export const WATER_Y = -0.3;
export const CAP_H = 0.14; // thickness of the coloured cap on each tile

/** Camera direction: classic isometric, looking from the south-east. */
export const CAM_DIR = [1, 1, 1] as const;
