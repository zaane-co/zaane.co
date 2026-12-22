import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {iceServers,pushTo} from '@/lib/zarn-push';
import {dmWith,roomLink} from '@/lib/zarn-meetings-server';
import {sfu,sfuReady,SfuError,type SfuAnswer} from '@/lib/zarn-sfu';
// Meeting rooms on Cloudflare Realtime. Each person opens one SFU session, publishes their mic, camera and screen,
// and pulls everyone else's tracks. This route only brokers SDP and keeps the list of who is in the room.
export const runtime='nodejs';
const id=z.uuid(),sdp=z.string().min(10).max(200000),name=z.string().regex(/^[a-z0-9-]{1,80}$/);
const MAX_PEOPLE=20,LIVE_MS=45_000; // how long without a check-in before someone counts as gone (background tabs and phones check in slowly)
const fail=(error:string,status=400)=>Response.json({error},{status});
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('room_new'),title:z.string().trim().min(1).max(200).default('Meeting')}),
 z.object({action:z.literal('room'),id}),
 z.object({action:z.literal('resolve'),code:z.string().regex(/^[0-9a-f]{8}$/i)}),
 z.object({action:z.literal('history'),before:z.iso.datetime({offset:true}).optional(),everyone:z.boolean().default(false)}),
 z.object({action:z.literal('rooms'),ids:z.array(id).max(100).default([])}),
 z.object({action:z.literal('join'),id,mic:z.boolean(),cam:z.boolean()}),
 z.object({action:z.literal('push'),id,sdp,tracks:z.array(z.object({mid:z.string().max(10),name,kind:z.enum(['audio','video','screen'])})).min(1).max(4)}),
 z.object({action:z.literal('pull'),id,tracks:z.array(z.object({sessionId:z.string().max(100),name})).min(1).max(60)}),
 z.object({action:z.literal('renegotiate'),id,sdp}),
 z.object({action:z.literal('beat'),id,mic:z.boolean(),cam:z.boolean(),hand:z.boolean(),drop:z.array(name).max(4).optional()}),
 z.object({action:z.literal('leave'),id}),
 z.object({action:z.literal('settings'),id,members_can_invite:z.boolean().optional(),inviters:z.array(z.string().uuid()).max(50).optional()}),
 z.object({action:z.literal('invite'),id,user_ids:z.array(z.string().uuid()).min(1).max(50)}),
]);
type Track={name:string;kind:'audio'|'video'|'screen'};

export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me)return fail('Sign in first.',401);
 if(me.account_type==='guest')return fail('Meetings are for the team.',403);
 if(!sfuReady())return fail('Meetings aren’t set up yet (Cloudflare Realtime keys are missing).',503);
 const p=actions.safeParse(await request.json().catch(()=>null));if(!p.success)return fail(p.error.issues[0]?.message??'Invalid request');
 const b=p.data,db=serviceClient(),now=new Date().toISOString();
 try{
  if(b.action==='room_new'){
   const {data,error}=await db.from('zarn_meet_rooms').insert({title:b.title,created_by:me.user_id}).select('id').single();
   return error?fail('Could not start the meeting.',500):Response.json({id:data.id});
  }
  // The Meetings page: quick meetings I started, was invited to or joined in the last 14 days, and who is in each one right now.
  // "ids" are scheduled-meeting runs the page is showing, so they can be marked live too.
  // Meeting history: every meeting that actually took place (someone joined), newest first, 30 at a time.
  // Mine = I started it, was invited, or attended. Admins can switch to everyone's.
  // Short meeting code (first 8 characters of the room id) to the full room id.
  if(b.action==='resolve'){
   const c=b.code.toLowerCase(),lo=`${c}-0000-0000-0000-000000000000`,hi=`${c}-ffff-ffff-ffff-ffffffffffff`;
   const {data:r}=await db.from('zarn_meet_rooms').select('id').gte('id',lo).lte('id',hi).order('created_at',{ascending:false}).limit(1).maybeSingle();
   const run=r?null:(await db.from('zarn_meeting_runs').select('id').gte('id',lo).lte('id',hi).is('cancelled_at',null).limit(1).maybeSingle()).data;
   const id=r?.id??run?.id;return id?Response.json({id}):fail('This meeting doesn’t exist.',404);
  }
  if(b.action==='history'){
   if(b.everyone&&!me.zarnAdmin)return fail('Only admins can see everyone’s meetings.',403);
   let rid:string[]|null=null;
   if(!b.everyone){
    const [a,i,pe]=await Promise.all([
     db.from('zarn_meet_rooms').select('id').eq('created_by',me.user_id).order('created_at',{ascending:false}).limit(1000),
     db.from('zarn_meet_invites').select('room_id').eq('user_id',me.user_id).limit(1000),
     db.from('zarn_meet_peers').select('room_id').eq('user_id',me.user_id).limit(1000)]);
    rid=[...new Set([...(a.data??[]).map(x=>x.id as string),...(i.data??[]).map(x=>x.room_id as string),...(pe.data??[]).map(x=>x.room_id as string)])];
   }
   if(rid&&!rid.length)return Response.json({meetings:[],more:false});
   let q=db.from('zarn_meet_rooms').select('id,title,created_by,created_at,run_id').order('created_at',{ascending:false}).limit(31);
   if(rid)q=q.in('id',rid);if(b.before)q=q.lt('created_at',b.before);
   const {data:rs}=await q;
   const page=(rs??[]).slice(0,30),more=(rs??[]).length>30,ids=page.map(r=>r.id as string);
   const {data:calls}=ids.length?await db.from('zarn_calls').select('id').in('id',ids):{data:[]};
   const isCall=new Set((calls??[]).map(c=>c.id as string));
   const {data:pp}=ids.length?await db.from('zarn_meet_peers').select('room_id,user_id,joined_at,left_at,seen_at').in('room_id',ids):{data:[]};
   const {data:inv}=ids.length?await db.from('zarn_meet_invites').select('room_id').in('room_id',ids):{data:[]};
   const liveSince=Date.now()-LIVE_MS,by:Record<string,{user_id:string;joined_at:string;left_at:string|null;seen_at:string}[]>={},invN:Record<string,number>={};
   for(const x of pp??[])(by[x.room_id as string]??=[]).push({user_id:x.user_id as string,joined_at:x.joined_at as string,left_at:(x.left_at??null) as string|null,seen_at:x.seen_at as string});for(const x of inv??[])invN[x.room_id as string]=(invN[x.room_id as string]??0)+1;
   const meetings=page.filter(r=>!isCall.has(r.id as string)&&(by[r.id as string]?.length??0)>0).map(r=>{
    const ps=by[r.id as string],end=(p:{left_at:string|null;seen_at:string})=>Date.parse(p.left_at??p.seen_at);
    return {id:r.id,title:r.title,created_by:r.created_by,kind:r.run_id?'scheduled':'quick',started:new Date(Math.min(...ps.map(p=>Date.parse(p.joined_at as string)))).toISOString(),
     ended:new Date(Math.max(...ps.map(end))).toISOString(),live:ps.some(p=>!p.left_at&&Date.parse(p.seen_at as string)>=liveSince),invited:invN[r.id as string]??0,created_at:r.created_at,
     attendees:ps.map(p=>({user_id:p.user_id,joined_at:p.joined_at,left_at:p.left_at??p.seen_at})).sort((a,b2)=>String(a.joined_at).localeCompare(String(b2.joined_at)))};});
   return Response.json({meetings,more,cursor:page.length?page[page.length-1].created_at:null});
  }
  if(b.action==='rooms'){
   const since=new Date(Date.now()-14*86_400_000).toISOString();
   const [a,i,pe]=await Promise.all([
    db.from('zarn_meet_rooms').select('id').eq('created_by',me.user_id).gte('created_at',since),
    db.from('zarn_meet_invites').select('room_id').eq('user_id',me.user_id).gte('created_at',since),
    db.from('zarn_meet_peers').select('room_id').eq('user_id',me.user_id).gte('joined_at',since)]);
   const rid=[...new Set([...(a.data??[]).map(x=>x.id as string),...(i.data??[]).map(x=>x.room_id as string),...(pe.data??[]).map(x=>x.room_id as string)])].slice(0,200);
   const {data:rs}=rid.length?await db.from('zarn_meet_rooms').select('id,title,created_by,created_at,run_id').in('id',rid).is('run_id',null).order('created_at',{ascending:false}).limit(30):{data:[]};
   // Channel calls also have rooms; they belong on the Calls page, not here.
   const {data:calls}=(rs??[]).length?await db.from('zarn_calls').select('id').in('id',(rs??[]).map(r=>r.id)):{data:[]};
   const isCall=new Set((calls??[]).map(c=>c.id as string)),list=(rs??[]).filter(r=>!isCall.has(r.id));
   const all=[...new Set([...list.map(r=>r.id as string),...b.ids])];
   const {data:live}=all.length?await db.from('zarn_meet_peers').select('room_id,user_id').in('room_id',all).is('left_at',null).gte('seen_at',new Date(Date.now()-LIVE_MS).toISOString()):{data:[]};
   const inRoom:Record<string,string[]>={};for(const x of live??[])(inRoom[x.room_id as string]??=[]).push(x.user_id as string);
   return Response.json({rooms:list.map(r=>({id:r.id,title:r.title,created_by:r.created_by,created_at:r.created_at,live:inRoom[r.id as string]??[]})),live:inRoom});
  }
  // A scheduled meeting's room shares its run's id and is made the first time someone opens it.
  const room=await roomOf(db,b.id);if(!room)return fail('This meeting doesn’t exist.',404);
  if(b.action==='room'){const {data:call}=await db.from('zarn_calls').select('id').eq('id',room.id).maybeSingle();
   const {data:inv}=await db.from('zarn_meet_invites').select('user_id').eq('room_id',room.id).order('created_at'); // empty until the invites table exists
   return Response.json({room:{id:room.id,title:room.title,ended:!!room.ended_at,call:!!call,invited:(inv??[]).map(x=>x.user_id as string),host:room.created_by===me.user_id,open:!!room.members_can_invite,inviters:(room.inviters??[]) as string[]}});}
  // The host decides whether other people in the meeting may add people.
  if(b.action==='settings'){
   if(room.created_by!==me.user_id)return fail('Only the person who made this meeting can change that.',403);
   const patch:{members_can_invite?:boolean;inviters?:string[]}={};
   if(b.members_can_invite!==undefined)patch.members_can_invite=b.members_can_invite;
   if(b.inviters)patch.inviters=[...new Set(b.inviters)].filter(u=>u!==room.created_by);
   if(!Object.keys(patch).length)return fail('Nothing to change.');
   const {error}=await db.from('zarn_meet_rooms').update(patch).eq('id',room.id);
   return error?fail('Could not save that setting.',500):Response.json({ok:true});
  }
  const {data:mine}=await db.from('zarn_meet_peers').select('session_id,tracks').eq('room_id',room.id).eq('user_id',me.user_id).maybeSingle();
  // Add people to the meeting right now: each gets a message with the link from you, and a notification on their devices.
  if(b.action==='invite'){
   const host=room.created_by===me.user_id;
   if(!host&&!(mine&&(room.members_can_invite||((room.inviters??[]) as string[]).includes(me.user_id))))return fail(mine?'Only the person who made this meeting can add people.':'Join the meeting first.',403);
   // Skip people who are already in the room right now, so nobody is pinged for a meeting they are in.
   const {data:live}=await db.from('zarn_meet_peers').select('user_id').eq('room_id',room.id).is('left_at',null).gte('seen_at',new Date(Date.now()-LIVE_MS).toISOString());
   const inRoom=new Set((live??[]).map(x=>x.user_id as string));
   const ids=[...new Set(b.user_ids)].filter(u=>u!==me.user_id&&!inRoom.has(u));
   const {data:ok}=await db.from('zarn_members').select('user_id').in('user_id',ids).is('deactivated_at',null).eq('account_type','member');
   const to=(ok??[]).map(x=>x.user_id as string);
   if(!to.length)return fail('Those people are already in the meeting, or can’t be invited.');
   const text=`${me.display_name} is inviting you to join "${room.title}" now.\nJoin: ${roomLink(room.id)}`;
   await db.from('zarn_meet_invites').upsert(to.map(u=>({room_id:room.id,user_id:u,invited_by:me.user_id})),{onConflict:'room_id,user_id'});
   for(const u of to){const ch=await dmWith(me.user_id,u).catch(()=>undefined);if(ch)await db.from('zarn_messages').insert({channel_id:ch,user_id:me.user_id,body:text,attachments:[]});}
   await pushTo(to,{title:`${me.display_name} invited you to a meeting`,body:`${room.title} · tap to join`,tag:`meet-invite-${room.id}`,url:`/zarn/meet/${room.id}`}).catch(()=>0);
   return Response.json({invited:to.length});
  }
  if(b.action==='join'){
   // The Meetings page promises up to 20 people: refuse the 21st (someone rejoining their own seat is always let back in).
   const {data:seated}=await db.from('zarn_meet_peers').select('user_id').eq('room_id',room.id).is('left_at',null).gte('seen_at',new Date(Date.now()-LIVE_MS).toISOString());
   if((seated??[]).length>=MAX_PEOPLE&&!(seated??[]).some(x=>x.user_id===me.user_id))return fail(`This meeting is full (${MAX_PEOPLE} people).`,409);
   const s=await sfu<{sessionId:string}>('/sessions/new','POST');
   await db.from('zarn_meet_peers').upsert({room_id:room.id,user_id:me.user_id,session_id:s.sessionId,tracks:[],mic:b.mic,cam:b.cam,hand:false,joined_at:now,seen_at:now,left_at:null},{onConflict:'room_id,user_id'});
   if(room.ended_at)await db.from('zarn_meet_rooms').update({ended_at:null}).eq('id',room.id);
   const turn=await iceServers().catch(()=>[]);
   return Response.json({sessionId:s.sessionId,iceServers:[{urls:'stun:stun.cloudflare.com:3478'},...turn.filter(x=>JSON.stringify(x.urls).includes('turn'))],room:{id:room.id,title:room.title}});
  }
  if(!mine)return fail('Join the meeting first.',409);
  const sid=mine.session_id as string;
  if(b.action==='push'){
   const r=await sfu<SfuAnswer>(`/sessions/${sid}/tracks/new`,'POST',{sessionDescription:{type:'offer',sdp:b.sdp},tracks:b.tracks.map(t=>({location:'local',mid:t.mid,trackName:t.name}))});
   const had=(mine.tracks??[]) as Track[],add=b.tracks.map(t=>({name:t.name,kind:t.kind}));
   await db.from('zarn_meet_peers').update({tracks:[...had.filter(h=>!add.some(a=>a.name===h.name)),...add],seen_at:now}).eq('room_id',room.id).eq('user_id',me.user_id);
   return Response.json({sdp:r.sessionDescription?.sdp??null,type:r.sessionDescription?.type??null});
  }
  if(b.action==='pull'){
   // Only tracks published by people in this room can be pulled.
   const {data:peers}=await db.from('zarn_meet_peers').select('session_id,tracks').eq('room_id',room.id).is('left_at',null);
   const ok=new Set((peers??[]).flatMap(x=>((x.tracks??[]) as Track[]).map(t=>`${x.session_id}:${t.name}`)));
   const want=b.tracks.filter(t=>ok.has(`${t.sessionId}:${t.name}`)&&t.sessionId!==sid);
   if(!want.length)return Response.json({tracks:[],sdp:null});
   const r=await sfu<SfuAnswer>(`/sessions/${sid}/tracks/new`,'POST',{tracks:want.map(t=>({location:'remote',sessionId:t.sessionId,trackName:t.name}))});
   return Response.json({tracks:(r.tracks??[]).map(t=>({mid:t.mid??null,name:t.trackName,sessionId:t.sessionId,error:t.errorCode??null})),sdp:r.requiresImmediateRenegotiation?r.sessionDescription?.sdp??null:null});
  }
  if(b.action==='renegotiate'){
   await sfu(`/sessions/${sid}/renegotiate`,'PUT',{sessionDescription:{type:'answer',sdp:b.sdp}});
   return Response.json({ok:true});
  }
  if(b.action==='beat'){
   const tracks=b.drop?.length?((mine.tracks??[]) as Track[]).filter(t=>!b.drop!.includes(t.name)):undefined;
   await db.from('zarn_meet_peers').update({mic:b.mic,cam:b.cam,hand:b.hand,seen_at:now,left_at:null,...(tracks?{tracks}:{})}).eq('room_id',room.id).eq('user_id',me.user_id);
   const {data:peers}=await db.from('zarn_meet_peers').select('user_id,session_id,tracks,mic,cam,hand,joined_at').eq('room_id',room.id).is('left_at',null).gte('seen_at',new Date(Date.now()-LIVE_MS).toISOString()).order('joined_at');
   const ids=(peers??[]).map(x=>x.user_id);
   const {data:people}=ids.length?await db.from('zarn_members').select('user_id,display_name,avatar_url').in('user_id',ids):{data:[]};
   const nm=new Map((people??[]).map(x=>[x.user_id,x]));
   return Response.json({peers:(peers??[]).map(x=>({...x,name:nm.get(x.user_id)?.display_name??'Someone',avatar:nm.get(x.user_id)?.avatar_url??null})),open:!!room.members_can_invite,inviters:(room.inviters??[]) as string[]});
  }
  if(b.action==='leave'){
   await db.from('zarn_meet_peers').update({left_at:now}).eq('room_id',room.id).eq('user_id',me.user_id);
   const {count}=await db.from('zarn_meet_peers').select('user_id',{count:'exact',head:true}).eq('room_id',room.id).is('left_at',null).gte('seen_at',new Date(Date.now()-LIVE_MS).toISOString());
   if(!count)await db.from('zarn_meet_rooms').update({ended_at:now}).eq('id',room.id);
   return Response.json({ok:true});
  }
 }catch(e){return fail(e instanceof SfuError?e.message:'The meeting service didn’t respond. Try again.',502);}
 return fail('Invalid request');
}
async function roomOf(db:ReturnType<typeof serviceClient>,rid:string){
 const {data:r}=await db.from('zarn_meet_rooms').select('*').eq('id',rid).maybeSingle();
 if(r)return r;
 const {data:run}=await db.from('zarn_meeting_runs').select('id,cancelled_at,meeting:zarn_meetings(title,organizer_id)').eq('id',rid).maybeSingle();
 if(!run){
  // A call started from a channel runs in a room with the call's id.
  const {data:call}=await db.from('zarn_calls').select('id,caller_id,status,channel:zarn_channels(name,kind)').eq('id',rid).maybeSingle();
  const ch=call?.channel as unknown as {name:string|null;kind:string}|null;
  if(!call||!['ringing','active'].includes(call.status)||!ch||!['public','private','project'].includes(ch.kind))return null;
  await db.from('zarn_meet_rooms').upsert({id:call.id,title:ch.name?`Call in #${ch.name}`:'Team call',created_by:call.caller_id},{onConflict:'id',ignoreDuplicates:true});
  const {data:made}=await db.from('zarn_meet_rooms').select('*').eq('id',rid).maybeSingle();
  return made;
 }
 if(run.cancelled_at)return null;
 const m=run.meeting as unknown as {title:string;organizer_id:string}|null;
 await db.from('zarn_meet_rooms').upsert({id:run.id,title:m?.title??'Meeting',run_id:run.id,created_by:m?.organizer_id??null},{onConflict:'id',ignoreDuplicates:true});
 const {data:made}=await db.from('zarn_meet_rooms').select('*').eq('id',rid).maybeSingle();
 return made;
}
