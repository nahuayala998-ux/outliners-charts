export type OandaMode = 'practice' | 'live';
export const OANDA_SYMBOLS = [
  { symbol: 'OANDA:XAUUSD', instrument: 'XAU_USD', description: 'Oro / dólar estadounidense' },
  { symbol: 'OANDA:XAGUSD', instrument: 'XAG_USD', description: 'Plata / dólar estadounidense' },
  { symbol: 'OANDA:XAUEUR', instrument: 'XAU_EUR', description: 'Oro / euro' },
] as const;
export function oandaMode(): OandaMode {
  try { return localStorage.getItem('oc-oanda-mode') === 'live' ? 'live' : 'practice'; }
  catch { return 'practice'; }
}
export function setOandaMode(mode: OandaMode): void {
  try { localStorage.setItem('oc-oanda-mode', mode); } catch { /* storage may be disabled */ }
}
export function instrumentOf(symbol: string): string | undefined {
  return OANDA_SYMBOLS.find((item) => item.symbol === symbol.toUpperCase())?.instrument;
}
