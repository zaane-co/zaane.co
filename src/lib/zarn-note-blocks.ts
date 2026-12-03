// A note's body is text with recordings and files placed inside it. Each one is a marker line, "[[voice:<id>]]" or "[[file:<id>]]", so it sits
// at an exact place between lines of text and moves by moving its line. The body is read as text blocks with attachments between them:
// texts[0], atts[0], texts[1], atts[1], ..., texts[n]. There is always one more text block than attachments (some may be empty).
export type AttKind='voice'|'file';
export type Att={kind:AttKind;id:string};
export type Model={texts:string[];atts:Att[]};

const MARK=/^\[\[(voice|file):([0-9a-f-]{36})\]\]$/;
export const markerOf=(a:Att)=>`[[${a.kind}:${a.id}]]`;
export const parseMarker=(line:string):Att|null=>{const m=MARK.exec(line.trim());return m?{kind:m[1] as AttKind,id:m[2]!}:null;};
export const slotLines=(t:string)=>t===''?[]:t.split('\n');

export function parseBody(body:string):Model{
 const texts:string[]=[],atts:Att[]=[];let buf:string[]=[];
 for(const l of body.split('\n')){const a=parseMarker(l);if(a){texts.push(buf.join('\n'));atts.push(a);buf=[];}else buf.push(l);}
 texts.push(buf.join('\n'));
 return {texts,atts};
}
export function buildBody(m:Model){
 const parts:string[]=[];
 m.texts.forEach((t,i)=>{if(t!=='')parts.push(t);const a=m.atts[i];if(a)parts.push(markerOf(a));});
 return parts.join('\n');
}
// The text with the markers taken out, for cards, search and tasks.
export const stripMarkers=(body:string)=>body.split('\n').filter(l=>!parseMarker(l)).join('\n');

const join2=(a:string,b:string)=>a===''?b:b===''?a:`${a}\n${b}`;
// Put an attachment inside text block `slot`, at character `offset`. The text is split there, dropping the one line break at the cut.
export function insertAt(m:Model,slot:number,offset:number,a:Att):Model{
 const s=Math.min(Math.max(slot,0),m.texts.length-1),t=m.texts[s]!,o=Math.min(Math.max(offset,0),t.length);
 const before=t.slice(0,o).replace(/\n$/,''),after=t.slice(o).replace(/^\n/,'');
 const texts=[...m.texts];texts.splice(s,1,before,after);
 const atts=[...m.atts];atts.splice(s,0,a);
 return {texts,atts};
}
export function appendAtts(m:Model,list:Att[]):Model{return {texts:[...m.texts,...list.map(()=>'')],atts:[...m.atts,...list]};}
export function removeAtt(m:Model,i:number):Model{
 if(i<0||i>=m.atts.length)return m;
 const texts=[...m.texts],merged=join2(texts[i]!,texts[i+1]!);
 texts.splice(i,2,merged);
 return {texts,atts:m.atts.filter((_,k)=>k!==i)};
}
// Move attachment `from` to just before line `line` of text block `slot` (line 0 = the top of the block, the line count = its end).
// `slot` counts the blocks as they are before the move.
export function moveAtt(m:Model,from:number,slot:number,line:number):Model{
 const a=m.atts[from];if(!a)return m;
 const above=slotLines(m.texts[from]!).length;
 const rest=removeAtt(m,from);
 let s=slot,l=line;
 if(slot===from+1){s=from;l=above+line;}else if(slot>from+1)s=slot-1;
 s=Math.min(Math.max(s,0),rest.texts.length-1);
 const lines=slotLines(rest.texts[s]!),at=Math.min(Math.max(l,0),lines.length);
 const texts=[...rest.texts];texts.splice(s,1,lines.slice(0,at).join('\n'),lines.slice(at).join('\n'));
 const atts=[...rest.atts];atts.splice(s,0,a);
 return {texts,atts};
}
// One step up or down: past the nearest line of text, or past the neighbouring attachment when none is between them. Null at the ends.
export function stepAtt(m:Model,i:number,dir:-1|1):Model|null{
 if(dir<0){
  const n=slotLines(m.texts[i]!).length;
  if(n>0)return moveAtt(m,i,i,n-1);
  return i>0?moveAtt(m,i,i-1,slotLines(m.texts[i-1]!).length):null;
 }
 const n=slotLines(m.texts[i+1]!).length;
 if(n>0)return moveAtt(m,i,i+1,1);
 return i+1<m.atts.length?moveAtt(m,i,i+2,0):null;
}
