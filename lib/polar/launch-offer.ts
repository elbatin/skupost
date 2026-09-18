export const LAUNCH_DISCOUNT_CODE = "LAUNCH20";
export const LAUNCH_DISCOUNT_PERCENT = 20;
export const LIST_PRICE_STARTER = 29;
export const LIST_PRICE_PRO = 79;

export function launchAmount(list: number): string {
  const value = list * (1 - LAUNCH_DISCOUNT_PERCENT / 100);
  return value.toFixed(2).replace(/\.00$/, "");
}
