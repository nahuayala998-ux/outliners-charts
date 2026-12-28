// BiQuote watchlist for the three requested metal symbols.
import { registerSidePanel, type WidgetContext } from '@luxalgo/vela/plugin';
import { h } from '../app/ui';
import { BIQUOTE_SYMBOLS, demand, quoteChanged, quotes, sourceChanged, sourceStates } from '../market/feed';
import * as store from './store';

export function formatPrice(value:number):string {
 const digits=value>=1000?2:value>=1?2:3;
 return value.toLocaleString('es',{minimumFractionDigits:digits,maximumFractionDigits:digits});
}
export function symbolParts(symbol:string):{name:string;venue:string} {
 const item=BIQUOTE_SYMBOLS.find(x=>x.symbol===symbol);
 return {name:symbol.replace('BIQUOTE:',''),venue:item?.description??'BiQuote'};
}
export function registerWatchlistPanel():void {
 const sync=()=>demand('watchlist',store.allSymbols());
 store.watchChanged.on(sync);sync();
 registerSidePanel({
  id:'oc.watchlist',title:'Lista de seguimiento',icon:'oc-watchlist',order:10,width:320,resizable:true,minWidth:260,maxWidth:560,
  mount(ctx:WidgetContext,body,header) {
   body.classList.add('oc-panel','oc-watch');
   const title=h('div.oc-panel-tools',{},h('div.oc-note',{text:'Cotizaciones de metales · BiQuote'}));
   const rows=h('div.oc-list.oc-watch-rows',{'data-testid':'watch-rows'});
   const foot=h('div.oc-watch-foot');
   body.append(title,rows,foot);
   const paint=()=>{
    rows.replaceChildren();
    for(const item of BIQUOTE_SYMBOLS){
     const q=quotes.get(item.symbol);
     const price=h('span.oc-price',{text:q?formatPrice(q.price):'—'});
     const dot=h('span.oc-dot'+(q?' live':''),{title:q?'Cotización recibida':'Esperando cotización'});
     const row=h('div.oc-watch-row',{'data-testid':'watch-row','data-symbol':item.symbol,title:`Abrir ${item.ticker}`},
      h('span.oc-watch-sym',{},dot,h('span.oc-watch-name',{},h('b',{text:item.ticker}),h('small',{text:item.description}))),
      price,
      h('span.oc-chg',{text:q&&q.changePct!==null?`${q.changePct.toFixed(2)}%`:'BiQuote'})
     );
     row.onclick=()=>ctx.setSymbol(item.symbol);
     rows.append(row);
    }
    const state=sourceStates().biquote;
    const labels={live:'En vivo',connecting:'Conectando',error:'Reconectando',idle:'Inactivo'};
    foot.replaceChildren(h('div.oc-sources',{},h(`span.oc-src.${state}`,{},h('span.oc-dot'),h('span',{text:`BiQuote · ${labels[state]}`})));
   };
   const offQuote=quoteChanged.on(()=>paint()),offState=sourceChanged.on(()=>paint());
   paint();
   return {onChart(){paint();},onOpen:paint,destroy(){offQuote();offState();}};
  }
 });
}
