import {redirect} from 'next/navigation';
import {zarnMember} from '@/lib/zarn-server';
import {headers} from 'next/headers';
// Open #general (or the first channel they're in).
export default async function Page(){
 const me=await zarnMember();if(!me)redirect('/zarn/login');
 // A client's own people (guests in a client space) go straight to that space.
 if(me.account_type==='guest'){
  const {data:cs}=await me.db.from('zarn_channel_members').select('zarn_channels!inner(kind,lead_id,archived_at)').eq('user_id',me.user_id).eq('zarn_channels.kind','client').is('zarn_channels.archived_at',null).limit(1);
  const lead=((cs??[]) as unknown as {zarn_channels:{lead_id:string|null}}[])[0]?.zarn_channels.lead_id;
  if(lead)redirect(`/zarn/clients/${lead}`);
 }
 // Phones start on the Home tab (like Slack); computers open #general.
 if(/iphone|ipod|android.*mobile|windows phone/i.test((await headers()).get('user-agent')??''))redirect('/zarn/home');
 const {data}=await me.db.from('zarn_channel_members').select('channel_id,zarn_channels!inner(name,kind,archived_at)').eq('user_id',me.user_id);
 const rows=(data??[]) as unknown as {channel_id:string;zarn_channels:{name:string|null;kind:string;archived_at:string|null}}[];
 const pick=rows.find(r=>r.zarn_channels.name==='general'&&!r.zarn_channels.archived_at)??rows.find(r=>r.zarn_channels.kind!=='dm'&&!r.zarn_channels.archived_at)??rows[0];
 if(pick)redirect(`/zarn/c/${pick.channel_id}`);
 return <div className="zn-empty-state"><h2>You’re not in any channels yet</h2><p>Use “Browse channels” in the sidebar to join one.</p></div>;
}
