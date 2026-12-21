import 'server-only';
// Cloudflare Realtime SFU. The app token stays on the server; browsers send their SDP here and we pass it on.
const base=()=>`https://rtc.live.cloudflare.com/v1/apps/${process.env.CF_SFU_APP_ID}`;
export const sfuReady=()=>!!process.env.CF_SFU_APP_ID&&!!process.env.CF_SFU_APP_TOKEN;
export class SfuError extends Error{}
export async function sfu<T=Record<string,unknown>>(path:string,method:'POST'|'PUT'|'GET',body?:unknown):Promise<T>{
 const r=await fetch(`${base()}${path}`,{method,cache:'no-store',headers:{Authorization:`Bearer ${process.env.CF_SFU_APP_TOKEN}`,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const j=await r.json().catch(()=>null) as (T&{errorCode?:string;errorDescription?:string})|null;
 if(!r.ok||!j||j.errorCode)throw new SfuError(j?.errorDescription||`The call service answered ${r.status}.`);
 return j;
}
export type SfuTrack={mid?:string;trackName?:string;sessionId?:string;errorCode?:string;errorDescription?:string};
export type SfuAnswer={sessionDescription?:{type:'offer'|'answer';sdp:string};tracks?:SfuTrack[];requiresImmediateRenegotiation?:boolean};
