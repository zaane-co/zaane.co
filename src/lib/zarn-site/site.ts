// Shared navigation and links for the ZARN marketing site.
export const nav=[
 {href:'/products/zarn/features',label:'Features'},
 {href:'/products/zarn/how-it-works',label:'How it works'},
 {href:'/products/zarn/pricing',label:'Pricing'},
];
export const company=[
 {href:'/products/zarn/security',label:'Security',note:'How your data is protected'},
 {href:'/products/zarn/faq',label:'FAQ',note:'Licence, setup and running'},
 {href:'/products/zarn/contact',label:'Book a demo',note:'30 minutes with our team'},
];
export const demoUrl=process.env.NEXT_PUBLIC_DEMO_URL||'';
