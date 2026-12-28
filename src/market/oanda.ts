import type { BarRange, DataProvider, OHLCV, ProviderInfo, SymbolDescriptor, SymbolInfo } from '@luxalgo/vela';
import { demand, quoteChanged, BIQUOTE_SYMBOLS } from './feed';

const INTERVAL:Record<string,string>={'1':'1m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h','D':'1d'};
const MS:Record<string,number>={'5S':5000,'15S':15000,'1':60000,'5':300000,'15':900000,'30':1800000,'60':3600000,'240':14400000,D:86400000};
type ApiBar={openTime?:string;time?:string;open:number|string;high:number|string;low:number|string;close:number|string;tickVolume?:number;volume?:number};
export class BiQuoteProvider implements DataProvider {
 info():ProviderInfo{return{name:'biquote',displayName:'BiQuote',capabilities:{enumerate:true,stream:true,symbolInfo:true}};}
 async listSymbols():Promise<SymbolDescriptor[]>{return BIQUOTE_SYMBOLS.map(s=>({ticker:s.ticker,description:s.description,type:'forex'}));}
 async getSymbolInfo(ticker:string):Promise<SymbolInfo|undefined>{
  const symbol=ticker.includes(':')?ticker.toUpperCase():`BIQUOTE:${ticker.toUpperCase()}`;
  const item=BIQUOTE_SYMBOLS.find(s=>s.symbol===symbol);if(!item)return undefined;
  return{ticker:item.ticker,description:item.description,type:'forex',timezone:'Etc/UTC',session:'24x5',ohlc:true,volume:true,mintick:item.ticker==='XAGUSD'?0.001:0.01,currency_code:item.ticker==='XAUEUR'?'EUR':'USD',timeframes:{finest:item.ticker==='XAUUSD'?'5S':'1',default:'60'}};
 }
 async getBars(ticker:string,timeframe:string,range:BarRange):Promise<OHLCV[]>{
  const symbol=ticker.includes(':')?ticker.toUpperCase():`BIQUOTE:${ticker.toUpperCase()}`;
  const item=BIQUOTE_SYMBOLS.find(s=>s.symbol===symbol);if(!item)throw new Error(`Símbolo BiQuote no disponible: ${ticker}`);
  if(timeframe==='5S'||timeframe==='15S'){
   if(item.ticker!=='XAUUSD')throw new Error('Las temporalidades 5s y 15s están disponibles solo para XAUUSD.');
   return [];
  }
  const interval=INTERVAL[timeframe];if(!interval)throw new Error(`Temporalidad ${timeframe} no disponible en BiQuote.`);
  const limit=Math.min(Math.max(range.limit??500,1),1000);
  const res=await fetch(`https://biquote.io/api/${item.ticker}/ohlc?interval=${interval}&limit=${limit}`,{cache:'no-store'});
  const body=await res.json() as {bars?:ApiBar[];message?:string};
  if(!res.ok)throw new Error(body.message??`BiQuote HTTP ${res.status}`);
  return(body.bars??[]).map(b=>({time:Date.parse(b.openTime??b.time??''),open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close),volume:Number(b.tickVolume??b.volume??0)}))
   .filter(b=>Number.isFinite(b.time)&&Number.isFinite(b.close))
   .filter(b=>(!range.from||b.time>=range.from)&&(!range.to||b.time<=range.to)).sort((a,b)=>a.time-b.time);
 }
 subscribe(ticker:string,timeframe:string,onBar:(bar:OHLCV)=>void):()=>void{
  const symbol=ticker.includes(':')?ticker.toUpperCase():`BIQUOTE:${ticker.toUpperCase()}`;
  const item=BIQUOTE_SYMBOLS.find(s=>s.symbol===symbol);if(!item)return()=>undefined;
  if((timeframe==='5S'||timeframe==='15S')&&item.ticker!=='XAUUSD')return()=>undefined;
  const step=MS[timeframe]??60000;
  const consumer=`chart:${symbol}:${timeframe}`;demand(consumer,[symbol]);
  let current:OHLCV|null=null;
  const off=quoteChanged.on(q=>{
   if(q.symbol!==symbol)return;
   const time=Math.floor(q.time/step)*step;
   if(!current||current.time!==time)current={time,open:q.price,high:q.price,low:q.price,close:q.price,volume:0};
   else{current.high=Math.max(current.high,q.price);current.low=Math.min(current.low,q.price);current.close=q.price;}
   onBar({...current});
  });
  return()=>{off();demand(consumer,[]);};
 }
}
