// Premier rating colours. The whole app takes its accent from the tier you are in.
export type Tier = { min: number; name: string; color: string };

export const TIER_SIZE = 5000;
export const TIERS: Tier[] = [
  { min: 0, name: "Grey", color: "#b9c0d0" },
  { min: 5000, name: "Light blue", color: "#8fcaff" },
  { min: 10000, name: "Blue", color: "#7b98ff" },
  { min: 15000, name: "Purple", color: "#b98aff" },
  { min: 20000, name: "Pink", color: "#f46fdb" },
  { min: 25000, name: "Red", color: "#ff6464" },
  { min: 30000, name: "Gold", color: "#ffd24a" }
];

export const tierIndex = (rating: number) => Math.max(0, Math.min(TIERS.length - 1, Math.floor(rating / TIER_SIZE)));
export const tierOf = (rating: number) => TIERS[tierIndex(rating)];
