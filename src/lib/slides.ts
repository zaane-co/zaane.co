// Slides: a deck is a list of slides on a 1600 x 900 canvas. Each slide holds text boxes, shapes and pictures,
// positioned in canvas pixels so a slide looks the same at every size.
export const W=1600,H=900;
export type ElText={id:string;t:'text';x:number;y:number;w:number;h:number;text:string;size:number;bold?:boolean;italic?:boolean;align?:'left'|'center'|'right';color?:string;font?:'sans'|'serif'|'mono';list?:boolean};
export type ElShape={id:string;t:'shape';x:number;y:number;w:number;h:number;shape:'rect'|'round'|'ellipse'|'line';fill:string};
export type ElImage={id:string;t:'image';x:number;y:number;w:number;h:number;src:string;fit?:'cover'|'contain'};
export type El=ElText|ElShape|ElImage;
export type Slide={id:string;bg?:string;els:El[];notes:string};
export type Theme={key:string;name:string;bg:string;fg:string;accent:string;font:'sans'|'serif'|'mono'};
export type Deck={v:1;theme:string;slides:Slide[]};

export const themes:Theme[]=[
 {key:'light',name:'Paper',bg:'#ffffff',fg:'#18181b',accent:'#2563eb',font:'sans'},
 {key:'dark',name:'Night',bg:'#0b0b0f',fg:'#fafafa',accent:'#a78bfa',font:'sans'},
 {key:'ink',name:'Ink',bg:'#0f172a',fg:'#e2e8f0',accent:'#38bdf8',font:'sans'},
 {key:'sand',name:'Sand',bg:'#f5efe6',fg:'#292524',accent:'#c2410c',font:'serif'},
 {key:'forest',name:'Forest',bg:'#052e16',fg:'#ecfdf5',accent:'#4ade80',font:'sans'},
 {key:'mono',name:'Mono',bg:'#fafafa',fg:'#0a0a0a',accent:'#0a0a0a',font:'mono'},
];
export const themeOf=(k:string)=>themes.find(t=>t.key===k)??themes[0];
export const fontFamily=(f?:string)=>f==='serif'?'Georgia, "Times New Roman", serif':f==='mono'?'ui-monospace, SFMono-Regular, Menlo, monospace':'Inter, system-ui, -apple-system, sans-serif';
export const sid=()=>Math.random().toString(36).slice(2,10);

export type Layout='title'|'title_body'|'section'|'two'|'image'|'blank';
export const layouts:{key:Layout;name:string}[]=[{key:'title',name:'Title'},{key:'title_body',name:'Title and text'},{key:'section',name:'Section'},{key:'two',name:'Two columns'},{key:'image',name:'Picture and text'},{key:'blank',name:'Blank'}];
const text=(p:Omit<ElText,'id'|'t'>):ElText=>({id:sid(),t:'text',...p});
export function newSlide(l:Layout):Slide{
 const els:El[]=l==='title'?[text({x:120,y:290,w:1360,h:180,text:'Presentation title',size:96,bold:true,align:'center'}),text({x:220,y:500,w:1160,h:90,text:'Subtitle or your name',size:40,align:'center'})]
  :l==='title_body'?[text({x:100,y:70,w:1400,h:130,text:'Slide title',size:64,bold:true}),text({x:100,y:230,w:1400,h:600,text:'First point\nSecond point\nThird point',size:40,list:true})]
  :l==='section'?[text({x:100,y:360,w:1400,h:180,text:'Section',size:88,bold:true}),{id:sid(),t:'shape',x:100,y:560,w:220,h:12,shape:'rect',fill:'accent'}]
  :l==='two'?[text({x:100,y:70,w:1400,h:130,text:'Slide title',size:64,bold:true}),text({x:100,y:230,w:670,h:600,text:'Left point\nAnother point',size:36,list:true}),text({x:830,y:230,w:670,h:600,text:'Right point\nAnother point',size:36,list:true})]
  :l==='image'?[text({x:100,y:90,w:640,h:150,text:'Slide title',size:60,bold:true}),text({x:100,y:270,w:640,h:560,text:'What this picture shows',size:36}),{id:sid(),t:'shape',x:820,y:90,w:680,h:720,shape:'round',fill:'#71717a'}]
  :[];
 return {id:sid(),els,notes:''};
}
export const blankDeck=():Deck=>({v:1,theme:'light',slides:[newSlide('title'),newSlide('title_body')]});
export function readDeck(raw:string|null|undefined):Deck{
 try{const d=JSON.parse(raw||'');if(d&&Array.isArray(d.slides)&&d.slides.length)return {v:1,theme:typeof d.theme==='string'?d.theme:'light',slides:d.slides};}catch{}
 return blankDeck();
}
// A shape's fill may be "accent", which follows the deck's theme.
export const fillOf=(f:string,t:Theme)=>f==='accent'?t.accent:f==='fg'?t.fg:f;
export const plain=(s:Slide)=>s.els.filter((e):e is ElText=>e.t==='text').map(e=>e.text).join(' ').trim();
