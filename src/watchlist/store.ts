// Watchlists limited to the three OANDA metals requested.
import { Emitter, load, save, uid } from '../app/storage';
import { normalizeSymbol } from '../market/feed';
import { BIQUOTE_WATCHLIST_SYMBOLS } from '../market/feed';
export interface WatchList { id:string; name:string; symbols:string[]; }
export type SortMode='manual'|'name'|'change'|'price';
interface State { lists:WatchList[]; activeId:string; favorites:string[]; sort:SortMode; }
const ALLOWED=new Set<string>(BIQUOTE_WATCHLIST_SYMBOLS);
const DEFAULTS=():State=>({lists:[{id:'biquote-metals',name:'Metales',symbols:[...BIQUOTE_WATCHLIST_SYMBOLS]}],activeId:'biquote-metals',favorites:[...BIQUOTE_WATCHLIST_SYMBOLS],sort:'manual'});
export const watchChanged=new Emitter<void>();
let state:State|null=null;
function get():State {
 if(!state){
  const saved=load<State|null>('watchlists',null), defaults=DEFAULTS();
  if(saved&&Array.isArray(saved.lists)){
   const symbols=[...new Set(saved.lists.flatMap(l=>Array.isArray(l.symbols)?l.symbols.map(normalizeSymbol):[]).filter(s=>ALLOWED.has(s)))];
   state={lists:[{id:'biquote-metals',name:'Metales',symbols:symbols.length?symbols:[...BIQUOTE_WATCHLIST_SYMBOLS]}],
    activeId:'biquote-metals',favorites:(saved.favorites??[]).map(normalizeSymbol).filter(s=>ALLOWED.has(s)),sort:saved.sort??'manual'};
  } else state=defaults;
 }
 return state;
}
function commit(){save('watchlists',state);watchChanged.emit();}
export const lists=():WatchList[]=>get().lists;
export const activeList=():WatchList=>get().lists[0]!;
export const sortMode=():SortMode=>get().sort;
export const favorites=():Set<string>=>new Set(get().favorites);
export const labelOf=(symbol:string):string|undefined=>BIQUOTE_WATCHLIST_SYMBOLS.includes(symbol as typeof BIQUOTE_WATCHLIST_SYMBOLS[number])?symbol.split(':')[1]:undefined;
export function allSymbols():string[]{return [...new Set([...get().favorites,...get().lists.flatMap(l=>l.symbols)])];}
export function setActive(_id:string):void{}
export function setSort(mode:SortMode):void{get().sort=mode;commit();}
export function addSymbol(symbol:string):boolean{const s=normalizeSymbol(symbol);if(!ALLOWED.has(s)||activeList().symbols.includes(s))return false;activeList().symbols.push(s);commit();return true;}
export function removeSymbol(symbol:string):void{activeList().symbols=activeList().symbols.filter(s=>s!==symbol);commit();}
export function moveSymbol(symbol:string,delta:number):void{const a=activeList().symbols,i=a.indexOf(symbol),j=i+delta;if(i<0||j<0||j>=a.length)return;[a[i],a[j]]=[a[j]!,a[i]!];commit();}
export function toggleFavorite(symbol:string):void{const f=new Set(get().favorites);if(f.has(symbol))f.delete(symbol);else if(ALLOWED.has(symbol))f.add(symbol);get().favorites=[...f];commit();}
export function createList(_name:string):WatchList{return activeList();}
export function renameList(_id:string,_name:string):void{}
export function deleteList(_id:string):void{}
export const exportWatchlists=():State=>JSON.parse(JSON.stringify(get())) as State;
export function importWatchlists(raw:unknown):boolean{
 const s=raw as State|null;if(!s||!Array.isArray(s.lists))return false;
 const allowed=s.lists.flatMap(l=>Array.isArray(l.symbols)?l.symbols.map(normalizeSymbol):[]).filter(x=>ALLOWED.has(x));
 get().lists=[{id:'biquote-metals',name:'Metales',symbols:[...new Set(allowed)]}];
 get().favorites=(s.favorites??[]).map(normalizeSymbol).filter(x=>ALLOWED.has(x));commit();return true;
}
