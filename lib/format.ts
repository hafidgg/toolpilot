const numberFormat = new Intl.NumberFormat("en-US");

/**
 * Formats a number with a fixed en-US locale ("2,200") so server-rendered and
 * client-rendered output always match, whatever the visitor's browser locale.
 */
export function formatNumber(n: number): string {
  return numberFormat.format(n);
}
