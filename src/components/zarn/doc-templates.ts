// Starting points for new documents. A template is plain document HTML, so everything in it can be edited like any other text.
// The pictures (Zaane logo and the coloured shapes) are files in /public, so they load the same everywhere.
export type DocTemplate={id:string;name:string;description:string;title:string;html:()=>string};

const today=()=>new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
const red=(t:string)=>`<span style="color: #c40a3a"><strong>${t}</strong></span>`;
const grey=(t:string)=>`<span style="color: #52525b">${t}</span>`;
const img=(src:string,width:number)=>`<p><img src="${src}" width="${width}"></p>`;

export const DOC_TEMPLATES:DocTemplate[]=[
 {id:'letterhead-bold',name:'Letterhead: Bold',title:'Letterhead',description:'Zaane logo, a red band at the top and coloured shapes at the foot.',
  html:()=>[
   img('/letterhead/bold-top.svg',624),
   img('/zaane-logo.svg',190),
   `<p style="text-align: right">${red('hello@zaane.co')}<br>${red('www.zaane.co')}</p>`,
   '<p></p>',
   `<p>${red('Dear [Name],')}</p>`,
   '<p></p>',
   '<p>Start your letter here. Say what it is about in the first line, give the details in the middle, and close with what you would like the reader to do next.</p>',
   '<p>Add as many paragraphs as you need. Everything on this page can be changed, moved or deleted.</p>',
   '<p></p>',
   `<p>${red('Kind regards,')}</p>`,
   `<p>${red('[Your name]')}<br>${grey('[Your role], Zaane')}</p>`,
   '<p></p>',
   `<p style="text-align: right">${red('+234 903 232 4838')}<br>${red('Plot 3, Fasasi Ogundipe Layout off NNPC Road,')}<br>${red('beside Top Crown Petrol Station, Apata, Oyo State, Nigeria')}</p>`,
   img('/letterhead/bold-bottom.svg',624),
  ].join('')},
 {id:'letterhead-classic',name:'Letterhead: Classic',title:'Letterhead',description:'Zaane logo, a clean recipient block, a date and a dark bar at the foot.',
  html:()=>[
   img('/zaane-logo.svg',170),
   `<p style="text-align: right">${grey('hello@zaane.co · www.zaane.co · +234 903 232 4838')}</p>`,
   '<hr>',
   `<p style="text-align: right">${grey(`Date: ${today()}`)}</p>`,
   `<p>To,<br><strong>[Recipient name]</strong><br>${grey('[Their role or company]')}<br>${grey('[Address]')}</p>`,
   '<p></p>',
   '<p><strong>Subject: [What this letter is about]</strong></p>',
   '<p>Dear [Name],</p>',
   '<p>Start your letter here. Keep the first paragraph short and clear, then explain the details below it.</p>',
   '<p>Add as many paragraphs as you need. Everything on this page can be changed, moved or deleted.</p>',
   '<p></p>',
   '<p>Yours sincerely,</p>',
   '<p></p>',
   `<p><strong>[Your name]</strong><br>${grey('[Your role], Zaane')}</p>`,
   '<p></p>',
   img('/letterhead/classic-bar.svg',624),
   `<p style="text-align: right">${grey('Plot 3, Fasasi Ogundipe Layout off NNPC Road, beside Top Crown Petrol Station, Apata, Oyo State, Nigeria · www.zaane.co')}</p>`,
  ].join('')},
];
