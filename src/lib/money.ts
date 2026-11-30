/** Money is always integer paise. */
export function formatINR(paise: number, opts: { decimals?: boolean } = {}): string {
  const showDecimals = opts.decimals ?? paise % 100 !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0, maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(paise / 100);
}
export const rupees = (r: number) => Math.round(r * 100);
