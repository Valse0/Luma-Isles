// Numeric balance lives here and in level data (GDD section 5, implementation note).
// Rules in the GDD stay fixed; these numbers are tuned with prototype tests.

export interface BatteryParams {
  /** Maximum stored energy units. */
  capacity: number;
  /** Maximum units a battery can charge or discharge per tick. */
  rate: number;
  /** Charge at the start of the night. */
  initialCharge: number;
}

export const BALANCE = {
  battery: { capacity: 6, rate: 3, initialCharge: 0 } satisfies BatteryParams,
  /** Standard hotbar size (GDD section 6). Advanced levels may use 8. */
  hotbarSlots: 5,
  maxHotbarSlots: 8,
};
