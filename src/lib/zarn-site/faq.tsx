// Question sets shared by the home page, inner pages and /faq.
export type QA=[string,React.ReactNode];
export const groups:{id:string;title:string;qs:QA[]}[]=[
 {id:'licence',title:'The licence',qs:[
  ['What exactly am I buying?',<p key="a">A licence to use ZARN for your own company, installed for you on accounts your company owns. It covers your team’s internal work. It isn’t a resale licence.</p>],
  ['Is this a monthly subscription?',<p key="a">No. You pay us a licence and setup fee. Updates and support are optional plans. The only monthly bills are from the hosting providers, and they go to you directly.</p>],
  ['Do we get the source code?',<p key="a">No. We install the finished app on your accounts. You get the running product, your data and every account, but not the code.</p>],
  ['Can we use it for more than one company?',<p key="a">Each licence covers one company or brand. A sister company or a client would need its own licence.</p>],
 ]},
 {id:'setup',title:'Setup and running',qs:[
  ['How long does the install take?',<p key="a">Most of the time goes into you opening the four accounts and verifying your email domain. Once we have access, we install, brand and test on your web address before handing over.</p>],
  ['Who pays for hosting?',<p key="a">Your company pays each provider directly, on your own card, so the bills and logins stay with you. We go through the plans you need in the demo.</p>],
  ['Do we need a developer on staff?',<p key="a">No. Your admin manages people, channels, roles and branding from inside ZARN. The setup itself is done by us.</p>],
  ['Does it work on phones?',<p key="a">Yes. ZARN installs as an app on iPhone, Android and desktop straight from the browser, with push notifications for messages and calls.</p>],
 ]},
 {id:'data',title:'Data and access',qs:[
  ['Where does our data live?',<p key="a">In your own Supabase database and Cloudflare storage. We don’t keep a copy, and after handover we have no access.</p>],
  ['Who can see money and invoices?',<p key="a">Only the owner and admins. Deal values, invoices, receipts and finance are hidden from everyone else by the database itself.</p>],
  ['What happens if the licence ends?',<p key="a">You stop using ZARN and have time to export your data, as set out in the licence agreement. The data was always on your accounts.</p>],
 ]},
 {id:'admin',title:'Branding and admin',qs:[
  ['Can we call it something other than ZARN?',<p key="a">Yes. Your admin can rename the app, upload your logo and add your own sign-in pictures in the Workspace settings. The new name shows on every screen, email and the installed app.</p>],
  ['How do we reset passwords once you’ve handed over?',<><p key="a">Anyone can use “Forgot password?” on the sign-in page to get a reset link by email. Admins can send a new password to any teammate.</p><p key="b">If the owner is ever locked out, whoever holds your Supabase login can reset it from the Supabase dashboard. No need to call us.</p></>],
  ['Can we add clients or freelancers?',<p key="a">Yes, as guests. Guests only see the channels you choose and can have an end date.</p>],
 ]},
 {id:'updates',title:'Updates and support',qs:[
  ['Will ZARN get new features?',<p key="a">Yes. On the update plan we install new versions for you. Without it, you keep using the version you have.</p>],
  ['What if something breaks after handover?',<p key="a">We fix defects you report during the free fix period after handover. After that, help comes with the support plan.</p>],
 ]},
];
const all=Object.fromEntries(groups.flatMap(g=>g.qs).map(q=>[q[0],q]));
export const pick=(...qs:string[]):QA[]=>qs.map(q=>all[q]).filter(Boolean);
export const homeFaq=pick('What exactly am I buying?','Is this a monthly subscription?','Where does our data live?','Who pays for hosting?','Can we call it something other than ZARN?','How do we reset passwords once you’ve handed over?');
