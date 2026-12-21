// Clock in: shared rules for time entries. Pure functions, used by the server and the screens.
export type Loc={lat:number;lng:number;acc?:number}|{status:'denied'|'unavailable'};
export type Entry={id:string;user_id:string;clock_in:string;clock_out:string|null;break_seconds:number;break_started_at:string|null;note:string;in_loc:Loc|null;out_loc:Loc|null;edited_by:string|null;edited_at:string|null;edit_reason:string|null;last_seen_at?:string|null;away_seconds?:number;wrapup?:Wrap[]|null;wrapup_skipped?:boolean;review_status?:'approved'|'queried'|null;review_note?:string|null;reviewed_at?:string|null;plan?:PlanItem[]|null;start_diff_min?:number|null;end_diff_min?:number|null};
export type PlanItem={task_id:string;title:string};
export type Wrap={task_id?:string;title:string;action:'done'|'moved'|'not_done';note?:string;date?:string;planned?:boolean};
export type DueTask={id:string;title:string;due_at:string|null;status:string;planned?:boolean};
export type ClockSettings={location_mode:'off'|'record';day_hours:number;default_hours:number;away_mode:'off'|'pause';approver_roles:string[];plan_mode:'off'|'required';plan_min:number;work_start:string;work_end:string;grace_min:number};
export const ENTRY_COLUMNS='id,user_id,clock_in,clock_out,break_seconds,break_started_at,note,in_loc,out_loc,edited_by,edited_at,edit_reason,last_seen_at,away_seconds,wrapup,wrapup_skipped,review_status,review_note,reviewed_at,plan,start_diff_min,end_diff_min';
const ZONE='Africa/Lagos',HOUR=3600e3;
// A session still open after this long is probably a forgotten clock-out: the screens ask the person to fix it.
export const STALE_HOURS=12;
export const MAX_ENTRY_HOURS=24;
// Away time: the app checks in about every minute while it is on screen. A quiet spell longer than AWAY_GRACE seconds counts as away
// (less AWAY_CREDIT, the last minute after the final check-in, which still counts as present).
export const AWAY_GRACE=150,AWAY_CREDIT=60;
export const awaySince=(lastSeenMs:number,now:number)=>{const gap=(now-lastSeenMs)/1000;return gap>AWAY_GRACE?Math.round(gap-AWAY_CREDIT):0;};

// Time worked in an entry: the time between clock in and out, minus breaks (including a break still running).
export function workedSeconds(e:Pick<Entry,'clock_in'|'clock_out'|'break_seconds'|'break_started_at'|'last_seen_at'|'away_seconds'>,now=Date.now()){
 const end=e.clock_out?Date.parse(e.clock_out):now;
 const running=e.break_started_at&&!e.clock_out?Math.max(0,now-Date.parse(e.break_started_at))/1000:0;
 // not at the app right now (nobody has checked in for a while, and they are not on a break): that stretch is not counted yet
 const awayNow=!e.clock_out&&!e.break_started_at&&e.last_seen_at?awaySince(Date.parse(e.last_seen_at),now):0;
 return Math.max(0,Math.round((end-Date.parse(e.clock_in))/1000-e.break_seconds-running-(e.away_seconds??0)-awayNow));
}
export const isStale=(e:Pick<Entry,'clock_in'|'clock_out'>,now=Date.now())=>!e.clock_out&&now-Date.parse(e.clock_in)>STALE_HOURS*HOUR;

// Days are Lagos days. An entry belongs to the day it started, even if it runs past midnight.
export const dayKey=(iso:string|number|Date)=>new Date(iso).toLocaleDateString('en-CA',{timeZone:ZONE});
export function weekStart(day:string){const d=new Date(`${day}T00:00:00Z`);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}
export function addDays(day:string,n:number){const d=new Date(`${day}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
// The instant a Lagos day starts (Lagos is UTC+1 all year, no daylight saving).
export const dayStartIso=(day:string)=>new Date(`${day}T00:00:00+01:00`).toISOString();
export const clockTime=(iso:string)=>new Date(iso).toLocaleTimeString('en-GB',{timeZone:ZONE,hour:'2-digit',minute:'2-digit'});
export const dayLabel=(day:string)=>new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'});

export const fmtHM=(s:number)=>{const m=Math.round(s/60),h=Math.floor(m/60);return h?`${h}h ${String(m%60).padStart(2,'0')}m`:`${m}m`;};
export const fmtTimer=(s:number)=>{const t=Math.max(0,Math.floor(s)),h=Math.floor(t/3600),m=Math.floor(t%3600/60),x=t%60;return `${h}:${String(m).padStart(2,'0')}:${String(x).padStart(2,'0')}`;};

export function sumByDay(entries:Entry[],now=Date.now()){
 const out=new Map<string,number>();
 for(const e of entries){const k=dayKey(e.clock_in);out.set(k,(out.get(k)??0)+workedSeconds(e,now));}
 return out;
}

// A location sent by a phone: only numbers in range are kept; anything else becomes "unavailable".
export function cleanLoc(x:unknown):Loc{
 const o=x as {lat?:unknown;lng?:unknown;acc?:unknown;status?:unknown}|null;
 if(o&&typeof o.lat==='number'&&typeof o.lng==='number'&&Math.abs(o.lat)<=90&&Math.abs(o.lng)<=180)return {lat:Math.round(o.lat*1e6)/1e6,lng:Math.round(o.lng*1e6)/1e6,...(typeof o.acc==='number'&&o.acc>=0&&o.acc<1e6?{acc:Math.round(o.acc)}:{})};
 return {status:o?.status==='denied'?'denied':'unavailable'};
}
export const mapLink=(l:Loc|null)=>l&&'lat' in l?`https://www.google.com/maps?q=${l.lat},${l.lng}`:null;

// Checks a corrected entry. `others` are the same person's other entries, which it must not overlap. Returns a message, or null if it is fine.
export function checkEntry(clockIn:number,clockOut:number|null,now:number,others:{clock_in:string;clock_out:string|null}[]):string|null{
 if(!Number.isFinite(clockIn)||(clockOut!==null&&!Number.isFinite(clockOut)))return 'Those times are not valid.';
 if(clockIn>now+60e3)return 'You can’t clock in for a time that hasn’t happened yet.';
 if(clockOut!==null){
  if(clockOut<=clockIn)return 'Clock-out has to be after clock-in.';
  if(clockOut>now+60e3)return 'You can’t clock out at a time that hasn’t happened yet.';
  if(clockOut-clockIn>MAX_ENTRY_HOURS*HOUR)return `One entry can’t be longer than ${MAX_ENTRY_HOURS} hours. Split it into two.`;
 }
 const end=clockOut??now;
 for(const o of others){const a=Date.parse(o.clock_in),b=o.clock_out?Date.parse(o.clock_out):now;if(clockIn<b&&end>a)return 'That overlaps another entry of yours.';}
 return null;
}

// Minutes since midnight, in Lagos time, for an instant; and for a "HH:MM" setting.
export const localMinutes=(ms:number)=>{const [h,m]=new Date(ms).toLocaleTimeString('en-GB',{timeZone:ZONE,hour:'2-digit',minute:'2-digit',hour12:false}).split(':').map(Number);return (h%24)*60+m;};
export const hmMinutes=(hm:string)=>{const [h,m]=hm.split(':').map(Number);return h*60+(m||0);};
// How the day's first clock-in compares with the work start time, allowing the grace minutes.
export function arrival(diff:number|null|undefined,grace:number):{kind:'early'|'on_time'|'late';label:string}|null{
 if(diff==null)return null;
 if(diff>grace)return {kind:'late',label:`Late ${fmtHM(diff*60)}`};
 if(diff<0)return {kind:'early',label:`Early ${fmtHM(-diff*60)}`};
 return {kind:'on_time',label:'On time'};
}
export const leftEarlyLabel=(diff:number|null|undefined)=>diff!=null&&diff>0?`Left ${fmtHM(diff*60)} early`:null;
