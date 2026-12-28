// OANDA-only live quotes for the three supported precious-metal instruments.
import { Emitter } from '../app/storage';
import { instrumentOf, oandaMode, OANDA_SYMBOLS } from './oanda-mode';

export interface Quote { symbol:string; price:number; changePct:number|null; time:number; }
export type SourceId = 'oanda';
export type SourceState = 'idle'|'connecting'|'live'|'error';
export const quotes = new Map<string,Quote>();
export const quoteChanged = new Emitter<Quote>();
export const sourceChanged = new Emitter<void>();
const states: Record<SourceId,SourceState> = { oanda:'idle' };
export const sourceStates = (): Readonly<Record<SourceId,SourceState>> => states;
function setState(state:SourceState) { if(states.oanda!==state){states.oanda=state;sourceChanged.emit();} }
export function normalizeSymbol(symbol:string):string {
 const s=symbol.trim().toUpperCase();
 return s.startsWith('OANDA:')?s:`OANDA:${s}`;
}
export function parseSymbol(symbol:string):{source:SourceId;key:string}|null {
 const normalized=normalizeSymbol(symbol), instrument=instrumentOf(normalized);
 return instrument?{source:'oanda',key:instrument}:null;
}
function publish(symbol:string,price:number) {
 if(!Number.isFinite(price)||price<=0)return;
 const old=quotes.get(symbol);
 quotes.set(symbol,{symbol,price,changePct:null,time:Date.now()});
 quoteChanged.emit(quotes.get(symbol)!);
}
const streams = new Map<string,EventSource>();
function closeUnused(wanted:Set<string>) {
 for(const [symbol,stream] of streams) if(!wanted.has(symbol)){stream.close();streams.delete(symbol);}
}
function connect(symbol:string) {
 if(streams.has(symbol))return;
 const instrument=instrumentOf(symbol); if(!instrument)return;
 setState('connecting');
 const url=`/api/oanda/pricing?mode=${oandaMode()}&instrument=${encodeURIComponent(instrument)}`;
 const source=new EventSource(url); streams.set(symbol,source);
 source.onopen=()=>setState('live');
 source.onmessage=(event)=>{
  try { const row=JSON.parse(event.data) as {mid?:number;time?:string};
   if(typeof row.mid==='number')publish(symbol,row.mid);
  } catch { /* ignore malformed frames */ }
 };
 source.onerror=()=>setState('error');
}
const demands=new Map<string,Set<string>>();
export function demand(consumer:string,symbols:Iterable<string>):void {
 demands.set(consumer,new Set([...symbols].map(normalizeSymbol)));
 const wanted=new Set<string>(); for(const set of demands.values())for(const s of set)if(instrumentOf(s))wanted.add(s);
 closeUnused(wanted); for(const s of wanted)connect(s);
 if(!wanted.size)setState('idle');
}
export function publishFromChart(symbol:string,price:number):void {
 const normalized=normalizeSymbol(symbol);
 if(instrumentOf(normalized))publish(normalized,price);
}
export function resetOandaStreams():void {
 for(const stream of streams.values())stream.close();
 streams.clear(); for(const key of demands.keys())demands.set(key,new Set());
 setState('idle');
}
export const OANDA_WATCHLIST_SYMBOLS = OANDA_SYMBOLS.map((s)=>s.symbol);
