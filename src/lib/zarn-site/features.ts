import {Clock,FileText,FolderKanban,Lock,MessagesSquare,Palette,Phone,ShieldCheck,Smartphone,Sparkles,Users,Wallet} from 'lucide-react';
// Every feature area of licensed ZARN, used by /features.
type Item=[string,string];
export const sections:{id:string;icon:typeof MessagesSquare;title:string;text:string;tag?:string;items:Item[]}[]=[
 {id:'chat',icon:MessagesSquare,title:'Chat',text:'A full team chat, built around how agencies actually talk: by channel, by client and by project.',items:[
  ['Channels and DMs','Public channels, invite-only private channels, one-to-one and small group messages.'],
  ['Threads','Side conversations with their own unread counts, typing and notifications.'],
  ['Voice notes','Hold to record up to 15 minutes, with a waveform player and playback speed.'],
  ['Files up to 5 GB','Images, video, PDFs and slides preview in the chat. Drag and drop anywhere.'],
  ['Read ticks and presence','Sent, delivered and seen, plus who is online and who is typing.'],
  ['Mentions, pins, saved','Find what matters later, including drafts and messages to yourself.'],
 ]},
 {id:'calls',icon:Phone,title:'Calls',text:'Talk without leaving the conversation. Start a call from a DM, a channel, the People page or a profile.',items:[
  ['Voice and video','One-to-one, group calls and calls inside a channel.'],
  ['Screen sharing','Share your screen, go full screen, add people mid-call.'],
  ['Lobby','Pick camera, microphone and speaker before joining.'],
  ['Works on mobile data','Optional relay servers so calls connect on strict networks.'],
 ]},
 {id:'projects',icon:FolderKanban,title:'Projects and tasks',text:'Every project gets its own chat and five ways to see the work.',items:[
  ['Five views','Chat, List, Kanban, Timeline and Brief for each project.'],
  ['Tasks with detail','Assignees, priority, dates, estimates, promise dates, statuses and comments.'],
  ['From anything to a task','Turn a message, voice note, file, note or pipeline card into a task.'],
  ['Templates','Task templates, and save any project as a template for the next one.'],
  ['Groups and archive','Organise projects into groups, archive and restore.'],
  ['Custom statuses','Add your own on top of To-do, In progress, In review and Done.'],
 ]},
 {id:'clients',icon:Users,title:'Client spaces',text:'One private space per client, visible only to the people on that client’s team and to admins.',items:[
  ['Overview and chat','Contacts, owner, team, stage, open tasks and a private client chat.'],
  ['Brief and materials','A rich brief with pictures, and a checklist of what the client still owes you.'],
  ['Reminders','Once, daily, weekly, monthly, yearly or every N days, with optional email.'],
  ['Deliverables','Recurring or one-off. Mark delivered with a file and roll to the next date.'],
  ['Receipts','Money in from the client and money out on their behalf (admins).'],
  ['Morning alerts','A pop-up on the day and a morning email for what is due.'],
 ]},
 {id:'vault',icon:Lock,title:'Vault',text:'Stop pasting passwords into chat. Keep every client login, key and secret file encrypted.',items:[
  ['Encrypted storage','Logins, API keys, environment variables and files, per client, with AES-256-GCM.'],
  ['Every view logged','See who opened what, and when.'],
  ['Secure share links','Send items to a client with a password, an expiry and optional view-once.'],
  ['No client account needed','Clients open the link; you can turn it off at any time.'],
 ]},
 {id:'docs',icon:FileText,title:'Drive, docs, sheets and forms',text:'The documents your agency produces, written and shared inside the same app.',items:[
  ['Docs','Real pages, live co-editing, comments, templates and letterheads with your details.'],
  ['Sheets','Formulas, charts, pivot tables, protected ranges, Excel import and export.'],
  ['Forms','Many question types, file uploads, one response limits; answers can become leads.'],
  ['Drive','Team, personal and client drives, folders, stars, trash and Drive-style sharing.'],
  ['Export','Docs to PDF or Word, sheets to Excel, form answers to CSV.'],
  ['Password links','Share a proposal with a client through a protected link with an expiry date.'],
 ]},
 {id:'business',icon:Wallet,title:'CRM and finance',text:'Leads, deals and money in one place, and only the owner and admins can see the numbers.',tag:'Admins',items:[
  ['Contacts and companies','Import from Excel or CSV, tags, owners, priority and a full timeline.'],
  ['Deals board','Contract type, dates, renewals and services. A won deal becomes a customer.'],
  ['Invoices','Line items, tax and discount, multiple currencies, online invoice page and payments.'],
  ['Books and statements','Bank and cash books, transfers, and bank statement import from PDF, CSV or Excel.'],
  ['Bills and receipts','Repeating bills with reminders, receipts and money in and out.'],
  ['Reports','Cash flow, spending by category, trends, and VAT and withholding tax.'],
 ]},
 {id:'time',icon:Clock,title:'Clock-in, time and performance',text:'Know who is working on what, without watching anyone’s screen.',items:[
  ['Plan before clocking in','Each person picks the day’s tasks before their first clock-in.'],
  ['Wrap-up at clock-out','Every planned task is marked done, moved or not done with a reason.'],
  ['Work hours','Start time, end time and grace minutes; early, on time and late are tagged.'],
  ['Team view and approvals','Who is in now, everyone’s hours, approvals and CSV export for payroll.'],
  ['Performance','Tasks, projects, messages, calls and attendance per person, by period.'],
  ['Location only at clock-in','Optional, and only at that moment. Nobody is tracked in between.'],
 ]},
 {id:'assistant',icon:Sparkles,title:'AI assistant',text:'An assistant that can read what you can read in the workspace, and nothing more.',items:[
  ['Catch up','A summary of what you missed, and search across months of chats.'],
  ['Act after you confirm','Send or forward messages and create or update tasks, only after you say yes.'],
  ['Documents into tasks','Paste a brief and it plans the tasks with dates and people.'],
  ['Memory you control','Facts it remembers about you, which you can review and delete.'],
 ]},
 {id:'phones',icon:Smartphone,title:'Phones and desktops',text:'ZARN installs straight from the browser, no app store needed.',items:[
  ['Installs as an app','On iPhone, Android and desktop, with its own icon.'],
  ['Push notifications','For messages and calls, with an unread badge on the icon.'],
  ['Share into ZARN','Send photos, files and links from other apps into a chat, note or Drive.'],
  ['Light, dark and colours','Each person picks light or dark and their own accent colour.'],
 ]},
 {id:'brand',icon:Palette,title:'Your brand',text:'Your team should see your company, not ours.',items:[
  ['Rename the app','Replace “ZARN” with your own name on every screen and email.'],
  ['Your logo','Upload a square logo; the app icon is made from it automatically.'],
  ['Sign-in pictures','Your own photos on the sign-in page and phone welcome screen.'],
  ['Company details','Your name and contact details on invoices, letterheads and shared pages.'],
 ]},
 {id:'admin',icon:ShieldCheck,title:'Admin and access',text:'Invite-only by design, with roles that decide who sees what.',items:[
  ['Roles','Owner, Admin, Sales, Finance, Member and Guest, plus your own operational roles.'],
  ['Guests with end dates','Guests only see the channels you pick, and can expire automatically.'],
  ['Protected owner','The owner account can’t be deleted, demoted or deactivated.'],
  ['Members and channels','Invite, set access, resend invites, send new passwords, deactivate or remove.'],
 ]},
];
