import {notFound,redirect} from 'next/navigation';
import {zarnMember} from '@/lib/zarn-server';
import {canManageTeams,canSeeInvoices,clientAccess,clientGuestAccess} from '@/lib/zarn-clients';
import {lagosToday} from '@/lib/zarn-care';
import ClientSpace,{ClientGuestSpace,type SpaceData} from '@/components/zarn/ClientSpace';
export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// One client's space. Only its team and Studio admins get past the access check; everyone else gets a 404.
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!uuid.test(id))notFound();
 const me=await zarnMember();if(!me)redirect('/zarn/login');
 // The client's own people (guests) only get the shared chat, nothing we track internally.
 if(me.account_type==='guest'){const g=await clientGuestAccess(me,id);if(!g)notFound();return <ClientGuestSpace key={id} name={g.name} channelId={g.channelId}/>;}
 const {db,channel,allowed}=await clientAccess(me,id);
 if(!channel||!allowed)notFound();
 const [{data:lead},{data:stages},{data:team},{data:tasks},{data:materials},{data:activities},invoices,{data:staff},{data:files},{data:reminders},{data:deliverables}]=await Promise.all([
  db.from('leads').select('id,name,company,email,phone,website,service_interested,brief_html,budget_range,message,project_description,status,deal_value,currency,categories,owner_id,created_at,last_activity_at').eq('id',id).single(),
  db.from('pipeline_stages').select('key,label,color,kind,position'),
  db.from('zarn_channel_members').select('user_id').eq('channel_id',channel.id),
  // The client's tasks now live in the same task system as everything else (shown on the Tasks tab); the Overview summarises them.
  (async()=>{
   const {data:t}=await db.from('zarn_tasks').select('id,title,due_at,status,created_at').eq('lead_id',id).order('due_at',{nullsFirst:false});
   const ids=(t??[]).map(x=>x.id);
   const {data:a}=ids.length?await db.from('zarn_task_assignees').select('task_id,user_id').in('task_id',ids):{data:[]};
   const first=new Map<string,string>();for(const r of (a??[]) as {task_id:string;user_id:string}[])if(!first.has(r.task_id))first.set(r.task_id,r.user_id);
   return {data:(t??[]).map(x=>({id:x.id,title:x.title,due_at:x.due_at,done_at:x.status==='done'?x.created_at:null,assignee_id:first.get(x.id)??null,created_at:x.created_at}))};
  })(),
  db.from('lead_materials').select('id,title,note,link,file_key,file_name,received_at').eq('lead_id',id).order('position'),
  db.from('lead_activities').select('id,kind,body,meta,author_id,created_at').eq('lead_id',id).order('created_at',{ascending:false}).limit(60),
  canSeeInvoices(me)?db.from('invoices').select('id,number,status,total,amount_paid,currency,due_date').eq('lead_id',id).order('created_at',{ascending:false}):Promise.resolve({data:null}),
  db.from('users').select('id,name,email'),
  db.from('lead_files').select('id,name,size,type,uploaded_by,created_at').eq('lead_id',id).order('created_at',{ascending:false}),
  // What's coming up, for the Overview card and the tab badges. "Only me" reminders are only counted for their owner.
  db.from('zarn_client_reminders').select('id,title,next_on,audience,created_by').eq('lead_id',id).not('next_on','is',null).order('next_on').limit(50),
  db.from('zarn_client_deliverables').select('id,title,next_on').eq('lead_id',id).not('next_on','is',null).order('next_on').limit(50),
 ]);
 if(!lead)notFound();
 const data:SpaceData={care:{reminders:(reminders??[]).filter(r=>r.audience==='team'||r.created_by===me.user_id).map(({id,title,next_on})=>({id,title,next_on})),deliverables:deliverables??[],today:lagosToday()},files:files??[],me:me.user_id,lead,channelId:channel.id,stages:(stages??[]).sort((a,b)=>(a.kind==='lost'?1:0)-(b.kind==='lost'?1:0)||a.position-b.position),team:(team??[]).map(t=>t.user_id),tasks:tasks??[],materials:materials??[],activities:activities??[],invoices:invoices.data,names:Object.fromEntries((staff??[]).map(u=>[u.id,u.name||u.email])),archived:!!channel.archived_at,canDelete:me.zarnAdmin,canManage:canManageTeams(me),canStudio:me.zarnAdmin||me.staffRole==='sales'};
 // Amounts are for admins only: blank them out before they reach the browser.
 if(!me.zarnAdmin){data.lead={...data.lead,deal_value:null};if(data.invoices)data.invoices=data.invoices.map(i=>({...i,total:0,amount_paid:0}));}
 return <ClientSpace key={id} data={data}/>;
}
