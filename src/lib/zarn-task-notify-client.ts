'use client';
type Pair={task_id:string;user_id:string};
const WINDOW_MS=4000,MAX=300;
let buffer:Pair[]=[],timer:ReturnType<typeof setTimeout>|null=null;
function flush(){
 if(timer){clearTimeout(timer);timer=null;}
 while(buffer.length){
  const pairs=buffer.slice(0,MAX);buffer=buffer.slice(MAX);
  try{void fetch('/api/zarn/tasks/notify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pairs}),keepalive:true}).catch(()=>{});}catch{}
 }
}
if(typeof window!=='undefined')window.addEventListener('pagehide',flush);
// Call after people were assigned to tasks. Everything assigned within a few seconds goes out as one request, and the server sends
// each person a single push. If someone is un-assigned before it goes out, the server sees they're no longer on the task and skips them.
export function queueAssignNotify(pairs:Pair[]){
 if(!pairs.length)return;
 buffer.push(...pairs);
 if(buffer.length>=MAX)flush();else if(!timer)timer=setTimeout(flush,WINDOW_MS);
}
