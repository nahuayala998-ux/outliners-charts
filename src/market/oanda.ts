import type { BarRange, DataProvider, OHLCV, ProviderInfo, SymbolDescriptor, SymbolInfo } from '@luxalgo/vela';
import { demand, quoteChanged } from './feed';
import { instrumentOf, oandaMode, OANDA_SYMBOLS } from './oanda-mode';

const GRANULARITY: Record<string, string> = {
  '1':'M1','3':'M3','5':'M5','15':'M15','30':'M30',
  '60':'H1','120':'H2','240':'H4','360':'H6','480':'H8','720':'H12',
  D:'D', W:'W', M:'M',
};
const PRICE_DIGITS: Record<string, number> = { XAU_USD: 2, XAG_USD: 3, XAU_EUR: 2 };
const TIMEFRAME_MS: Record<string, number> = {
  '1':60_000,'3':180_000,'5':300_000,'15':900_000,'30':1_800_000,
  '60':3_600_000,'120':7_200_000,'240':14_400_000,'360':21_600_000,
  '480':28_800_000,'720':43_200_000,D:86_400_000,W:604_800_000,M:2_678_400_000,
};
type Candle = { time: string; volume: number; complete: boolean; mid?: { o:string; h:string; l:string; c:string } };
type CandleResponse = { candles?: Candle[]; errorMessage?: string; error?: string };

export class OandaProvider implements DataProvider {
  info(): ProviderInfo {
    return { name:'oanda', displayName:'OANDA', capabilities:{ enumerate:true, stream:true, symbolInfo:true } };
  }
  async listSymbols(): Promise<SymbolDescriptor[]> {
    return OANDA_SYMBOLS.map((s) => ({ ticker:s.symbol.split(':')[1], description:s.description, type:'forex' }));
  }
  async getSymbolInfo(ticker: string): Promise<SymbolInfo | undefined> {
    const symbol = ticker.includes(':') ? ticker.toUpperCase() : `OANDA:${ticker.toUpperCase()}`;
    const instrument = instrumentOf(symbol);
    if (!instrument) return undefined;
    return {
      ticker:symbol.split(':')[1], description:OANDA_SYMBOLS.find((s)=>s.instrument===instrument)!.description,
      type:'forex', timezone:'Etc/UTC', session:'24x5', ohlc:true, volume:true,
      mintick:10 ** -PRICE_DIGITS[instrument]!, currency_code:instrument.endsWith('EUR')?'EUR':'USD',
      timeframes:{ finest:'1', default:'60' },
    };
  }
  async getBars(ticker: string, timeframe: string, range: BarRange): Promise<OHLCV[]> {
    const symbol = ticker.includes(':') ? ticker.toUpperCase() : `OANDA:${ticker.toUpperCase()}`;
    const instrument = instrumentOf(symbol);
    const granularity = GRANULARITY[timeframe];
    if (!instrument) throw new Error(`Instrumento OANDA no permitido: ${ticker}`);
    if (!granularity) throw new Error(`Temporalidad ${timeframe} no disponible en OANDA.`);
    const params = new URLSearchParams({ instrument, granularity, price:'M', mode:oandaMode() });
    if (range.from && range.to) {
      params.set('from', new Date(range.from).toISOString());
      params.set('to', new Date(range.to).toISOString());
    } else {
      params.set('count', String(Math.min(Math.max(range.limit ?? 500, 1), 5000)));
      if (range.to) params.set('to', new Date(range.to).toISOString());
    }
    const response = await fetch(`/api/oanda/candles?${params}`);
    const body = await response.json() as CandleResponse;
    if (!response.ok) throw new Error(body.errorMessage ?? body.error ?? `OANDA HTTP ${response.status}`);
    return (body.candles ?? []).filter((c)=>!!c.mid).map((c)=>({
      time:Date.parse(c.time), open:Number(c.mid!.o), high:Number(c.mid!.h),
      low:Number(c.mid!.l), close:Number(c.mid!.c), volume:c.volume,
    })).filter((b)=>Number.isFinite(b.time) && Number.isFinite(b.close));
  }
  subscribe(ticker: string, timeframe: string, onBar: (bar: OHLCV)=>void): ()=>void {
    const symbol = ticker.includes(':') ? ticker.toUpperCase() : `OANDA:${ticker.toUpperCase()}`;
    const instrument = instrumentOf(symbol);
    const step = TIMEFRAME_MS[timeframe] ?? 60_000;
    if (!instrument) return ()=>undefined;
    demand('oanda-chart', [symbol]);
    let current: OHLCV | null = null;
    const off = quoteChanged.on((quote)=>{
      if (quote.symbol !== symbol) return;
      const time = Math.floor(quote.time/step)*step;
      if (!current || current.time !== time) current = { time, open:quote.price, high:quote.price, low:quote.price, close:quote.price, volume:0 };
      else { current.high=Math.max(current.high,quote.price); current.low=Math.min(current.low,quote.price); current.close=quote.price; }
      onBar({ ...current });
    });
    return ()=>{ off(); demand('oanda-chart', []); };
  }
}
