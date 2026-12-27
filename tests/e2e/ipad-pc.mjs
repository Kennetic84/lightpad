// Two headless browsers (tablet = send, PC = recv) on their own bridge: node tests/e2e/ipad-pc.mjs <lightpad folder> <port>
import {spawn} from 'child_process';import os from 'os';import fs from 'fs';import path from 'path';
const dir=path.resolve(process.argv[2]),port=+process.argv[3],cp=port+1000;const sl=ms=>new Promise(r=>setTimeout(r,ms));
const br=spawn('node',['bridge/bridge.js','--port',port,'--bind','127.0.0.1','--quiet'],{cwd:dir,stdio:'ignore'});
const prof=path.join(os.tmpdir(),'lp-prof'+port);fs.rmSync(prof,{recursive:true,force:true});
const ch=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port='+cp,'--user-data-dir='+prof,'--no-first-run','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','about:blank'],{stdio:'ignore'});
let fail=0;const ok=(n,c,x='')=>{console.log(c?'PASS':'FAIL',n,x);if(!c)fail++};
const kill=()=>{try{ch.kill()}catch{};try{br.kill()}catch{}};
try{
await sl(2500);const v=await (await fetch(`http://127.0.0.1:${cp}/json/version`)).json();const ws=new WebSocket(v.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const P={},errs=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){P[m.id](m);delete P[m.id]}else if(m.method=='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};
const C=(method,params={},sessionId)=>new Promise((r,j)=>{const i=++id;P[i]=m=>m.error?j(new Error(method+': '+m.error.message)):r(m.result);ws.send(JSON.stringify({id:i,method,params,sessionId}))});
const page=async role=>{const {browserContextId}=await C('Target.createBrowserContext');const {targetId}=await C('Target.createTarget',{url:'about:blank',browserContextId,width:1100,height:800});const {sessionId:s}=await C('Target.attachToTarget',{targetId,flatten:true});
 await C('Runtime.enable',{},s);await C('Page.enable',{},s);
 const st={out:{remote:role,bridgeOn:true,bridgeUrl:`ws://127.0.0.1:${port}/ws`,proto:'off',dest:'127.0.0.1',ndi:{on:role=='send'}}};   // ingen lysdata paa nettet
 await C('Page.addScriptToEvaluateOnNewDocument',{source:`if(!localStorage.getItem('lightpad.v1')){localStorage.setItem('lightpad.helped','1');localStorage.setItem('lightpad.v1',${JSON.stringify(JSON.stringify(st))})}`},s);
 await C('Page.navigate',{url:`http://127.0.0.1:${port}/`},s);
 const ev=async x=>{const r=await C('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true},s);if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||x);return r.result.value};
 for(let i=0;i<60;i++){await sl(300);if(await ev("!!window.lightpad&&!!document.querySelector('#loading.off')").catch(()=>0))break}return ev};
const [A,B]=await Promise.all([page('send'),page('recv')]);await sl(3500);
ok('forbundet, ingen DMX',await A("lightpad.bridge.status=='online'&&lightpad.S.out.proto=='off'")&&await B("lightpad.bridge.status=='online'&&lightpad.S.out.proto=='off'"));
ok('NDI slukket ved start som iPad',await A('lightpad.S.out.ndi.on')===false);
await A("lightpad.showPage('output')");
const setSel=(p,v)=>`(()=>{const e=document.querySelector('[data-p="${p}"]');if(e.type=='checkbox')e.checked=${v===true};else e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`;
await A(setSel('out.remote','solo'));await A(setSel('out.ndi.on',true));const n1=await A('lightpad.S.out.ndi.on');await A(setSel('out.remote','send'));
ok('NDI slukker, naar Play from here vaelges',n1===true&&await A("lightpad.S.out.ndi.on")===false&&await A(`document.querySelector('[data-p="out.ndi.on"]').checked`)===false);
await A(setSel('out.ndi.on',true));ok('NDI kan stadig taendes i haanden',await A('lightpad.S.out.ndi.on')===true);await A(setSel('out.ndi.on',false));
ok('PCens egen NDI kan vaere taendt',await B("(()=>{lightpad.showPage('output');"+setSel('out.ndi.on',true)+";const r=lightpad.S.out.ndi.on;"+setSel('out.ndi.on',false)+";return r})()")===true);
await A("lightpad.showPage('play')");await B("lightpad.showPage('play')");await sl(3000);
// tre fingre, midterste/foerste loeftes: de andre maa ikke springe
const T=`(()=>{window.F=(t,i,x,y)=>{const c=document.querySelector('#gl'),r=c.getBoundingClientRect();c.dispatchEvent(new PointerEvent(t,{pointerId:i,bubbles:true,cancelable:true,clientX:r.left+x*r.width,clientY:r.top+(1-y)*r.height}))}})()`;
await A(T);await B(T);
const rem=`lightpad.touches.slots.map((s,i)=>({i,x:+s.rx.toFixed(2),y:+s.ry.toFixed(2),d:s.down,r:!!s.remote})).filter(s=>s.d)`;
await A("F('pointerdown',11,.2,.2);F('pointerdown',12,.5,.5);F('pointerdown',13,.8,.8)");await sl(500);const p1=await B(rem);await A("F('pointerup',11,.2,.2)");await sl(400);const p2=await B(rem);
ok('tre fingre naar PCen',p1.length==3,JSON.stringify(p1.map(s=>[s.i,s.x])));
ok('de andre bliver paa deres plads, naar en loeftes',p2.length==2&&p2.every(s=>p1.some(o=>o.i==s.i&&o.x==s.x&&o.y==s.y)),JSON.stringify(p2.map(s=>[s.i,s.x])));
await A("F('pointerup',12,.5,.5);F('pointerup',13,.8,.8)");await sl(600);ok('alle slippes',(await B(rem)).length==0);
await B('lightpad.setResolution(192,108)');await sl(1500);console.log('billeder/sek PC',await B('new Promise(r=>{let n=0;const t0=performance.now();const f=()=>{n++;performance.now()-t0<1000?requestAnimationFrame(f):r(n)};f()})'));
await B("window.LG=[];window.LI=setInterval(()=>{const s=lightpad.touches.slots.find(s=>s.remote&&s.down);if(s)LG.push(s.rx)},8);0");
await A("F('pointerdown',21,.1,.5);new Promise(r=>{let k=0;const t=setInterval(()=>{k++;F('pointermove',21,.1+.8*Math.min(1,k/20),.5);if(k>=20){clearInterval(t);r(1)}},50)})");await sl(400);
const LG=await B("clearInterval(LI),LG");const mx=Math.max(...LG.slice(1).map((x,i)=>Math.abs(x-LG[i])));ok('glat: traek i 20 spring paa 0,04 og naar helt frem',mx<.036&&Math.abs(LG.at(-1)-.9)<.01,'stoerste skridt '+mx.toFixed(3)+' slut '+LG.at(-1).toFixed(3));
await A("F('pointerup',21,.9,.5)");await sl(300);
// latch begge veje, flere gange
const click=s=>`document.querySelector('${s}').click()`,L='lightpad.S.latch';
for(const [n,X,Y] of [['iPad taender, PC slukker',A,B],['PC taender, iPad slukker',B,A],['igen: iPad taender, PC slukker',A,B],['iPad taender og slukker selv',A,A]]){
 await X(click('#latchBtn'));await sl(500);const on=[await A(L),await B(L)];await A("F('pointerdown',31,.3,.6);F('pointerup',31,.3,.6)");await B("F('pointerdown',32,.7,.4);F('pointerup',32,.7,.4)");await sl(400);const h=(await B(rem)).length;
 await Y(click('#latchBtn'));await sl(900);const off=[await A(L),await B(L)],a=await A(rem),b=await B(rem);
 ok('latch: '+n,on.every(x=>x)&&h==2&&off.every(x=>!x)&&!a.length&&!b.length,JSON.stringify({on,h,off,a:a.length,b:b.length}))}
// auto-hastighed begge veje
const sp=v=>`(()=>{const e=document.querySelector('#autoRate');e.value=${v};e.dispatchEvent(new Event('input',{bubbles:true}))})()`,q="[lightpad.S.autoRate,+document.querySelector('#autoRate').value,document.querySelector('#autoRateV').textContent]";
await A(sp(.9));await sl(400);const s1=await B(q);await B(sp(.1));await sl(400);const s2=await A(q);await A(sp(.9));await sl(400);const s3=await B(q);
ok('Auto-hastighed begge veje',s1[0]==.9&&s1[1]==.9&&s2[0]==.1&&s2[1]==.1&&s3[0]==.9,JSON.stringify([s1,s2,s3]));
// Auto paa PCen samtidig med fingre fra iPad
await B(click('#autoBtn'));await sl(300);await A("F('pointerdown',41,.15,.15);F('pointerdown',42,.85,.15);F('pointerdown',43,.15,.85)");await sl(500);
const j=await B("new Promise(r=>{const m={};let n=0;const t=setInterval(()=>{lightpad.touches.slots.forEach((s,i)=>{if(s.remote){(m[i]??=[]).push(s.rx+s.ry)}});if(++n>60){clearInterval(t);r(Object.values(m).map(a=>+(Math.max(...a)-Math.min(...a)).toFixed(3)))}},16)})");
ok('Auto paa PC flytter ikke iPad-fingrene',j.length==3&&j.every(x=>x<.005),JSON.stringify(j));
await B(click('#autoBtn'));await sl(200);ok('Auto fra: iPad-fingrene bliver',(await B(rem)).filter(s=>s.r).length==3);await A("F('pointerup',41,.1,.1);F('pointerup',42,.1,.1);F('pointerup',43,.1,.1)");await sl(600);ok('intet haenger til sidst',(await B(rem)).length==0&&(await A(rem)).length==0);
// ingen snak frem og tilbage i ro
await A("(()=>{const o=lightpad.bridge.relay.bind(lightpad.bridge);window.NL=0;lightpad.bridge.relay=m=>{if(m.look)NL++;o(m)}})()");await B("(()=>{const o=lightpad.bridge.relay.bind(lightpad.bridge);window.NL=0;lightpad.bridge.relay=m=>{if(m.look)NL++;o(m)}})()");
await A("(()=>{lightpad.S.faders.size=.77})()");await sl(1500);ok('fader foelger med uden ekko',await B('lightpad.S.faders.size')===.77&&await A('NL')+await B('NL')<=2,'beskeder '+(await A('NL')+await B('NL')));
ok('ingen fejl i browserne',!errs.length,errs.slice(0,3).join('|'));
}catch(e){console.log('AFBRUDT',e.message);fail++}
kill();console.log(fail?fail+' FEJL':'ALT OK');setTimeout(()=>process.exit(),300);
