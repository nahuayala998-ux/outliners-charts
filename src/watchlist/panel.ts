// Watchlist side panel: lists, favorites, sorting, live price and 24 h change, click to chart.
import { registerSidePanel, type WidgetContext } from '@luxalgo/vela/plugin';
import { btn, h } from '../app/ui';
import { oandaMode, setOandaMode } from '../market/oanda-mode';
import { demand, normalizeSymbol, parseSymbol, quoteChanged, quotes, sourceChanged, sourceStates, type Quote } from '../market/feed';
import * as store from '../watchlist/store';

const STALE_MS = 90_000;

export function formatPrice(p: number): string {
    const abs = Math.abs(p);
    const digits = abs >= 1000 ? 2 : abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8;
    return p.toLocaleString('es', { minimumFractionDigits: abs >= 1000 ? 2 : Math.min(2, digits), maximumFractionDigits: digits });
}

export function symbolParts(symbol: string): { name: string; venue: string } {
    const ticker = normalizeSymbol(symbol).replace('OANDA:', '');
    const names: Record<string,string> = { XAUUSD:'Oro / dólar', XAGUSD:'Plata / dólar', XAUEUR:'Oro / euro' };
    return { name: ticker, venue: names[ticker] ?? 'OANDA' };
}
function symbolIndex(_ctx: WidgetContext): Suggestion[] {
    return ['OANDA:XAUUSD','OANDA:XAGUSD','OANDA:XAUEUR'].map(symbol=>({symbol,text:symbol.toLowerCase()}));
}
            const paintFoot = (): void => {
                const st = sourceStates();
                const label: Record<string,string> = { live:'en vivo', connecting:'conectando', error:'reconectando', idle:'inactivo' };
                foot.replaceChildren(h('div.oc-sources',{},
                    h(`span.oc-src.${st.oanda}`,{title:`OANDA: ${label[st.oanda]}`},h('span.oc-dot'),h('span',{text:`OANDA · ${label[st.oanda]}`})),
                    h('span.oc-note',{text:oandaMode()==='live'?'Cuenta real':'Cuenta demo'})
                ));
            };

