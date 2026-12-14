// Letterheads: the foot (shapes or bar, plus the address) repeats at the bottom of every page, like a Word footer.
// `margin` is how far up from the bottom edge of the page (96 dpi, US Letter 1056px tall) the text must stop so it never runs into the foot.
export type Letterhead='bold'|'classic';
export const LETTERHEADS:{key:Letterhead;name:string;margin:number;page:string}[]=[
 {key:'bold',name:'Bold',margin:284,page:'/letterhead/bold-page.svg'},
 {key:'classic',name:'Classic',margin:124,page:'/letterhead/classic-page.svg'},
];
export const letterheadOf=(v:unknown):Letterhead|null=>v==='bold'||v==='classic'?v:null;
export const letterheadInfo=(k:Letterhead|null|undefined)=>LETTERHEADS.find(l=>l.key===k)??null;
// The same address as plain text, for the Word footer (Word can't take the picture).
export const FOOT_LINES:Record<Letterhead,string[]>={
 bold:['+234 903 232 4838','Plot 3, Fasasi Ogundipe Layout off NNPC Road,','beside Top Crown Petrol Station, Apata, Oyo State, Nigeria'],
 classic:['Plot 3, Fasasi Ogundipe Layout off NNPC Road, beside Top Crown Petrol Station,','Apata, Oyo State, Nigeria · www.zaane.co'],
};
