import type { Plugin, ViteDevServer } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Load local .env without exposing credentials to Vite's client-side env bundle.
const envPath=resolve(process.cwd(),'.env');
if(existsSync(envPath)) for(const line of readFileSync(envPath,'utf8').split(/\\r?\\n/)) { const m=/^\\s*([A-Z0-9_]+)\\s*=\\s*(.*?)\\s*$/.exec(line); if(m && !process.env[m[1]!]) process.env[m[1]!]=m[2]!.replace(/^['\"]|['\"]$/g,''); }

const ALLOWED = new Set(['XAU_USD','XAG_USD','XAU_EUR']);
const API = { practice:'https://api-fxpractice.oanda.com', live:'https://api-fxtrade.oanda.com' } as const;
const STREAM = { practice:'https://stream-fxpractice.oanda.com', live:'https://stream-fxtrade.oanda.com' } as const;
function credentials(mode: string) {
  const key = mode === 'live' ? 'LIVE' : 'PRACTICE';
  return { token:process.env[`OANDA_${key}_TOKEN`], account:process.env[`OANDA_${key}_ACCOUNT_ID`], mode:key.toLowerCase() as 'practice'|'live' };
}
function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode=status; res.setHeader('Content-Type','application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
async function handle(req: IncomingMessage, res: ServerResponse, next: (err?: Error)=>void) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith('/api/oanda/')) return next();
  const mode = url.searchParams.get('mode') === 'live' ? 'live' : 'practice';
  const auth = credentials(mode);
  if (!auth.token) return json(res, 503, { error:`Falta OANDA_${auth.mode.toUpperCase()}_TOKEN en .env` });
  const instrument = url.searchParams.get('instrument') ?? '';
  if (!ALLOWED.has(instrument)) return json(res, 400, { error:'Instrumento no habilitado en esta aplicación.' });
  const headers = { Authorization:`Bearer ${auth.token}`, Accept:'application/json' };
  if (url.pathname === '/api/oanda/candles') {
    const granularity = url.searchParams.get('granularity') ?? 'H1';
    const allowedGranularities = new Set(['M1','M3','M5','M15','M30','H1','H2','H4','H6','H8','H12','D','W','M']);
    if (!allowedGranularities.has(granularity)) return json(res,400,{error:'Temporalidad inválida.'});
    const query = new URLSearchParams({ price:'M', granularity });
    for (const key of ['count','from','to']) {
      const value=url.searchParams.get(key); if(value) query.set(key,value);
    }
    try {
      const upstream=await fetch(`${API[mode]}/v3/instruments/${instrument}/candles?${query}`,{headers});
      const body=await upstream.json();
      return json(res,upstream.status,body);
    } catch (error) { return json(res,502,{error:error instanceof Error?error.message:'No se pudo conectar con OANDA.'}); }
  }
  if (url.pathname === '/api/oanda/pricing') {
    if (!auth.account) return json(res,503,{error:`Falta OANDA_${auth.mode.toUpperCase()}_ACCOUNT_ID en .env`});
    const abort=new AbortController();
    res.on('close',()=>abort.abort());
    try {
      const upstream=await fetch(`${STREAM[mode]}/v3/accounts/${encodeURIComponent(auth.account)}/pricing/stream?instruments=${instrument}`,{headers,signal:abort.signal});
      if (!upstream.ok || !upstream.body) return json(res,upstream.status,{error:`OANDA stream HTTP ${upstream.status}`});
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});
      const reader=upstream.body.getReader(), decoder=new TextDecoder();
      let buffer='';
      while(true) {
        const {done,value}=await reader.read(); if(done) break;
        buffer+=decoder.decode(value,{stream:true});
        const lines=buffer.split('\\n'); buffer=lines.pop() ?? '';
        for(const line of lines) {
          if(!line.trim()) continue;
          try {
            const msg=JSON.parse(line) as { type?:string; instrument?:string; bids?:Array<{price:string}>; asks?:Array<{price:string}>; time?:string };
            if(msg.type!=='PRICE' || msg.instrument!==instrument || !msg.bids?.length || !msg.asks?.length) continue;
            const bid=Number(msg.bids[0]!.price), ask=Number(msg.asks[0]!.price);
            res.write(`data: ${JSON.stringify({instrument,bid,ask,mid:(bid+ask)/2,time:msg.time})}\\n\\n`);
          } catch { /* ignore heartbeat or malformed frame */ }
        }
      }
      res.end();
    } catch(error) { if(!abort.signal.aborted) { if(!res.headersSent) json(res,502,{error:error instanceof Error?error.message:'Error de streaming OANDA.'}); else res.end(); } }
    return;
  }
  return json(res,404,{error:'Endpoint OANDA desconocido.'});
}
export function oandaData(): Plugin {
  return { name:'oc-oanda-api', configureServer(server:ViteDevServer) { server.middlewares.use((req,res,next)=>{ void handle(req,res,next); }); },
    configurePreviewServer(server:ViteDevServer) { server.middlewares.use((req,res,next)=>{ void handle(req,res,next); }); } };
}
