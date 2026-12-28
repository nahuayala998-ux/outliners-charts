// BiQuote public quotes. No OANDA account, token, or server secret is required.
import { Emitter } from '../app/storage';

export interface Quote { symbol:string; price:number; changePct:number|null; time:number; }
export type SourceId = 'biquote';
export type SourceState = 'idle'|'connecting'|'live'|'error';
export const BIQUOTE_SYMBOLS = [
 { symbol:'BIQUOTE:XAUUSD', ticker:'XAUUSD', description:'Oro / dólar estadounidense' },
 { symbol:'BIQUOTE:XAGUSD', ticker:'XAGUSD', description:'Plata / dólar estadounidense' },
 { symbol:'BIQUOTE:XAUEUR', ticker:'XAUEUR', description:'Oro / euro' },
] as const;
export const quotes = new Map<string,Quote>();
export const quoteChanged = new Emitter<Quote>();
export const sourceChanged = new Emitter<void>();
const states:Record<SourceId,SourceState>={biquote:'idle'};
export const sourceStates=():Readonly<Record<SourceId,SourceState>>=>states;
function setState(state:SourceState){if(states.biquote!==state){states.biquote=state;sourceChanged.emit();}}
export function normalizeSymbol(symbol:string):string {
 const s=symbol.trim().toUpperCase();
 return s.startsWith('BIQUOTE:')?s:`BIQUOTE:${s.replace(/^OANDA:/,'')}`;
}
export function parseSymbol(symbol:string):{source:SourceId;key:string}|null {
 const normalized=normalizeSymbol(symbol);
 return BIQUOTE_SYMBOLS.some(x=>x.symbol===normalized)?{source:'biquote',key:normalized.slice(8)}:null;
}
function publish(ticker:string,row:Record<string,unknown>){
 const symbol=normalizeSymbol(ticker);
 const price=Number(row.mid);
 if(!Number.isFinite(price)||price<=0)return;
 const parsed=typeof row.timestamp==='string'?Date.parse(row.timestamp):Number(row.timestamp);
 const time=Number.isFinite(parsed)&&parsed>0?parsed:Date.now();
 const old=quotes.get(symbol);
 if(old&&time<old.time)return;
 const q={symbol,price,changePct:Number.isFinite(Number(row.dayDiffPercent))?Number(row.dayDiffPercent):null,time};
 quotes.set(symbol,q);quoteChanged.emit(q);
}
const demands=new Map<string,Set<string>>();
let timer:number|undefined;
let busy=false;
async function poll(){
 if(busy)return;
 const wanted=[...new Set([...demands.values()].flatMap(x=>[...x]))].map(s=>s.slice(8));
 if(!wanted.length){setState('idle');return;}
 busy=true;setState('connecting');
 try{
  const params=new URLSearchParams();for(const s of wanted)params.append('symbols',s);
  const res=await fetch(`https://biquote.io/api/latest?${params.toString()}`,{cache:'no-store'});
  if(!res.ok)throw new Error(`BiQuote HTTP ${res.status}`);
  const data=await res.json() as Record<string,Record<string,unknown>>;
  for(const ticker of wanted){const row=data[ticker];if(row)publish(ticker,row);}
  setState('live');
 }catch{setState('error');}
 finally{busy=false;}
}
function refreshTimer(){
 const has=[...demands.values()].some(s=>s.size>0);
 if(has&&timer===undefined){void poll();timer=window.setInterval(()=>void poll(),1000);}
 if(!has&&timer!==undefined){window.clearInterval(timer);timer=undefined;setState('idle');}
}
export function demand(consumer:string,symbols:Iterable<string>):void{
 demands.set(consumer,new Set([...symbols].map(normalizeSymbol).filter(s=>!!parseSymbol(s))));
 refreshTimer();
}
export function publishFromChart(symbol:string,price:number):void{
 const normalized=normalizeSymbol(symbol);if(!parseSymbol(normalized)||!Number.isFinite(price))return;
 const q={symbol:normalized,price,changePct:null,time:Date.now()};quotes.set(normalized,q);quoteChanged.emit(q);
}
export const BIQUOTE_WATCHLIST_SYMBOLS=BIQUOTE_SYMBOLS.map(s=>s.symbol);
