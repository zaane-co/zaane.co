// "Powered by" strip with the real logos of the services ZARN runs on (simple-icons, monochrome).
const logos:[string,string][]=[['nextdotjs','Next.js'],['supabase','Supabase'],['vercel','Vercel'],['cloudflare','Cloudflare'],['resend','Resend'],['zoho','Zoho']];
export default function PoweredBy(){
 return <section className="sec"><div className="wrap strip powered">
  <span>Powered by</span>
  {logos.map(([f,n])=><b key={f}><img src={`/zarn-site/logos/${f}.svg`} alt="" width={24} height={24}/>{n}</b>)}
 </div></section>;
}
