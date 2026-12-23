'use client';
import {useEffect,useRef} from 'react';

// Animated chrome ribbons drawn with a small WebGL shader (the reference's "hero shader").
// Falls back to the CSS gradient on .band when WebGL is not available or motion is reduced.
const FRAG=`precision highp float;uniform vec2 r;uniform float t;
float L(vec2 p){float a=-0.62;p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
 float w=p.x*4.2+sin(p.y*1.6+t*.22)*.8+sin(p.y*3.3-t*.15)*.3-t*.09;
 float s=.5+.5*sin(w*3.14159);float spec=pow(max(0.,sin(w*6.28318+.6)),28.)*.55;
 return clamp(mix(.32,.98,pow(s,1.6))+spec,0.,1.);}
void main(){vec2 p=(gl_FragCoord.xy-.5*r)/r.y;float o=.0045;
 float g=L(p),R=L(p+vec2(o,0)),B=L(p-vec2(o,0));
 vec3 c=vec3(R,g,B);float e=abs(R-B);c+=vec3(.95,.55,.25)*e*.9*step(R,B)+vec3(.25,.45,1.)*e*.9*step(B,R);
 gl_FragColor=vec4(c,1.);}`;
const VERT='attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

export default function ShaderBand({children,className=''}:{children?:React.ReactNode;className?:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const cv=ref.current;if(!cv||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const gl=cv.getContext('webgl',{antialias:false,premultipliedAlpha:false});if(!gl)return;
  const sh=(type:number,src:string)=>{const s=gl.createShader(type)!;gl.shaderSource(s,src);gl.compileShader(s);return s;};
  const pr=gl.createProgram()!;gl.attachShader(pr,sh(gl.VERTEX_SHADER,VERT));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(pr);
  if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return;
  gl.useProgram(pr);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(pr,'a');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const ur=gl.getUniformLocation(pr,'r'),ut=gl.getUniformLocation(pr,'t');
  let raf=0,vis=true;const t0=performance.now();
  const size=()=>{const d=Math.min(devicePixelRatio,1.5);cv.width=cv.clientWidth*d;cv.height=cv.clientHeight*d;gl.viewport(0,0,cv.width,cv.height);};
  size();const ro=new ResizeObserver(size);ro.observe(cv);
  const io=new IntersectionObserver(([e])=>{vis=e.isIntersecting;if(vis&&!raf)raf=requestAnimationFrame(draw);});io.observe(cv);
  function draw(){raf=0;if(!vis)return;gl!.uniform2f(ur,cv!.width,cv!.height);gl!.uniform1f(ut,(performance.now()-t0)/1000);gl!.drawArrays(gl!.TRIANGLES,0,3);raf=requestAnimationFrame(draw);}
  raf=requestAnimationFrame(draw);
  return()=>{cancelAnimationFrame(raf);ro.disconnect();io.disconnect();};
 },[]);
 return <div className={`band ${className}`}><canvas ref={ref} aria-hidden/>{children}</div>;
}
