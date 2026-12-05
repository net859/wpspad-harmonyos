'use strict';
const $=id=>document.getElementById(id);
const surface=$('surface'),pad=$('pad'),board=$('keys'),trace=$('trace');
const rows=[
  ['Esc',...Array.from({length:12},(_,i)=>'F'+(i+1)),'Delete'],
  ['`','1','2','3','4','5','6','7','8','9','0','-','=','退格'],
  ['Tab','q','w','e','r','t','y','u','i','o','p','[',']','\\'],
  ['Caps Lock','a','s','d','f','g','h','j','k','l',';',"'","回车"],
  ['Shift','z','x','c','v','b','n','m',',','.','/','Shift'],
  ['Ctrl','Fn','Win','Alt','空格','Alt','Ctrl','←',['↑','↓'],'→']
];
const base="1234567890-=[];',./\\`", caps='!@#$%^&*()_+{}:"<>?|~';
const names={'退格':'⌫','回车':'Enter','空格':'空格'};
const widths={'空格':5,'回车':2.25,'退格':2,'Tab':1.5,'\\':1.5,'Caps Lock':1.75,'Ctrl':1.25,'Alt':1.25};
const modifiers=new Set(['Ctrl','Shift','Alt','Win','Fn']);
const devices=new Map(),keys=[],latched=new Set();
let mode='keyboard',capsLock=false,timer=0,msgTimer=0;
function active(k){
  return latched.has(k)||Array.from(devices.values()).some(p=>!p.pad&&!p.skip&&p.b?.dataset.key===k)
}
let sample='',mark=0,end=0,clip='',before=null;
function status(s,delay=950){
  clearTimeout(msgTimer);$('feedback').textContent=s;
  msgTimer=setTimeout(()=>$('feedback').textContent='',delay)
}
function vibrate(ms){if(typeof navigator.vibrate==='function')navigator.vibrate(ms)}
function printable(k){
  if(/^[a-z]$/.test(k))return capsLock!==active('Shift')?k.toUpperCase():k;
  const i=base.indexOf(k);return i>=0&&active('Shift')?caps[i]:k
}
function renderCaps(){
  for(const b of keys){
    const k=b.dataset.key;
    b.firstChild.textContent=names[k]||(/^[a-z]$/.test(k)?k.toUpperCase():printable(k));
    if(modifiers.has(k)||k==='Caps Lock'){
      const on=k==='Caps Lock'?capsLock:active(k);
      b.classList.toggle('latched',on);
      b.setAttribute('aria-pressed',String(on))
    }
  }
}
function makeKey(k,width){
  const b=document.createElement('button');b.className='key';b.dataset.key=k;b.setAttribute('aria-label',k);
  const l=document.createElement('span');l.className='legend';b.append(l);
  if(k.length>1||'↑↓←→'.includes(k))b.classList.add('meta');
  if(k==='回车')b.classList.add('enter');if(k==='f'||k==='j')b.classList.add('home');
  b.style.setProperty('--w',String(width??widths[k]??1));
  if(base.includes(k)||k==='空格'){const top=document.createElement('small');
    top.textContent=k==='空格'?'中央滑动唤出触控板':caps[base.indexOf(k)];b.append(top)}
  if(k==='空格')b.classList.add('space');
  b.onclick=e=>{if(e.detail===0&&mode==='keyboard')emitKey(k)};
  keys.push(b);return b
}
for(const group of rows){
  const row=document.createElement('div');row.className='row';board.append(row);
  for(const [index,k] of group.entries()){
    if(Array.isArray(k)){
      const stack=document.createElement('div');stack.className='arrow-stack';
      for(const arrow of k)stack.append(makeKey(arrow));
      row.append(stack)
    }else{
      const width=k==='Shift'?(index===0?2.25:2.75):undefined;
      row.append(makeKey(k,width))
    }
  }
}
renderCaps();
function edit(chars){
  before=[sample,mark,end];const start=Math.min(mark,end);
  sample=sample.slice(0,start)+chars+sample.slice(Math.max(mark,end));mark=end=start+chars.length
}
function emitKey(k){
  if(modifiers.has(k)){
    if(latched.has(k))latched.delete(k);else latched.add(k);
    renderCaps();status(k+(active(k)?' 已按下':' 已松开'));return
  }
  if(k==='Caps Lock'){capsLock=!capsLock;renderCaps();status(capsLock?'大写锁定':'小写输入');return}
  const ctrl=active('Ctrl'),shift=active('Shift');
  const chord=Array.from(modifiers).filter(active);
  const shortcut=ctrl?({a:'全选',c:'复制',v:'粘贴',z:'撤销'}[k]||k):k;
  const shown=[...chord,k].join(' + ');
  for(const p of devices.values())if(modifiers.has(p.b?.dataset.key))p.used=true;
  switch(shortcut){
    case '全选':mark=0;end=sample.length;break;
    case '复制':clip=sample.slice(Math.min(mark,end),Math.max(mark,end));break;
    case '粘贴':if(clip)edit(clip);break;
    case '撤销':if(before){[sample,mark,end]=before;before=null}break;
    case 'Delete':if(mark===end)end=Math.min(sample.length,end+1);edit('');break;
    case '退格':if(mark===end)mark=Math.max(0,end-1);edit('');break;
    case '←':case '→':case '↑':case '↓':{
      if(shortcut==='←')end=Math.max(0,end-1);if(shortcut==='→')end=Math.min(sample.length,end+1);
      if(shortcut==='↑')end=0;if(shortcut==='↓')end=sample.length;if(!shift)mark=end;break
    }
    case 'Esc':mark=end;break;
    default:if(!ctrl&&!active('Alt')&&!active('Win')&&!active('Fn')&&(k.length===1||['空格','回车','Tab'].includes(k)))edit(k==='空格'?' ':k==='回车'?'\n':k==='Tab'?'\t':printable(k));
  }
  status(chord.length?shown:(k.length===1?printable(k):k));latched.clear();renderCaps()
}
function setMode(m){
  mode=m;clearTimeout(timer);$('device').dataset.mode=m;pad.hidden=m==='keyboard';
  $('keyboard').setAttribute('aria-pressed',String(m==='keyboard'));
  $('touchpad').setAttribute('aria-pressed',String(m!=='keyboard'));
  $('padName').textContent=m==='pinned'?'触控板':'临时触控板';
  board.inert=m==='pinned';
  if(m==='keyboard')resetTrace()
}
function resetTrace(){trace.hidden=true;pad.classList.remove('dragging')}
function indicate(x,y,drag=false){
  const r=pad.getBoundingClientRect();trace.hidden=false;
  trace.style.left=Math.max(0,Math.min(r.width,x-r.left))+'px';
  trace.style.top=Math.max(0,Math.min(r.height,y-r.top))+'px';pad.classList.toggle('dragging',drag)
}
function later(){
  clearTimeout(timer);if(!devices.size&&mode==='temporary')timer=setTimeout(()=>setMode('keyboard'),2000)
}
function resetTouches(){
  for(const p of devices.values())p.b?.classList.remove('pressed');
  devices.clear();latched.clear();renderCaps();resetTrace()
}
function manual(m){resetTouches();setMode(m);vibrate(8);status(m==='keyboard'?'键盘':'常驻触控板')}
$('keyboard').onclick=()=>manual('keyboard');$('touchpad').onclick=()=>manual('pinned');
surface.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;e.preventDefault();surface.setPointerCapture(e.pointerId);clearTimeout(timer);
  const r=surface.getBoundingClientRect(),u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height;
  const center=u>=.22&&u<=.78&&v>=.15&&v<=.85,padStart=mode==='pinned'||mode==='temporary'&&center;
  if(mode==='temporary'&&!padStart&&!devices.size)setMode('keyboard');
  const b=e.target.closest('.key');
  const p={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,at:performance.now(),center,b,pad:padStart,moved:false,skip:false,multi:false,fromKey:false,drag:false};
  devices.set(e.pointerId,p);
  if(!padStart&&modifiers.has(b?.dataset.key))renderCaps();
  if(p.pad){
    indicate(p.x,p.y);const pads=[...devices.values()].filter(a=>a.pad);
    if(pads.length>1){pads.forEach(a=>{a.multi=true;a.drag=false});status('双指触控')}
  }else if(b){b.classList.add('pressed');vibrate(6)}
});
function motion(e){
  const p=devices.get(e.pointerId);if(!p||p.skip)return;
  const x=e.clientX,y=e.clientY,d=Math.hypot(x-p.sx,y-p.sy);
  if(!p.pad){
    if(d<12)return;p.b?.classList.remove('pressed');
    if(!p.center||devices.size>1){p.skip=true;return}
    p.pad=true;p.fromKey=true;setMode('temporary');vibrate(12)
  }
  if(!p.moved&&d<4)return;
  if(!p.moved&&!p.fromKey&&!p.multi&&performance.now()-p.at>=350)p.drag=true;
  p.moved=true;indicate(x,y,p.drag);
  if(p.multi){if([...devices.values()].filter(a=>a.pad).length>1)status('双指滚动')}
  else if(p.drag)status('拖动');else status('指针移动');
  p.x=x;p.y=y
}
surface.onpointermove=motion;
surface.onpointerup=e=>{
  const p=devices.get(e.pointerId);if(!p)return;motion(e);devices.delete(e.pointerId);p.b?.classList.remove('pressed');
  if(!p.skip&&!p.pad&&p.b&&!p.used)emitKey(p.b.dataset.key);
  if(modifiers.has(p.b?.dataset.key))renderCaps();
  if(p.pad&&!p.moved&&!p.multi){vibrate(9);status('左键单击')}
  if(p.drag)status('拖动结束');
  if(!devices.size)resetTrace();later()
};
function cancel(e){const p=devices.get(e.pointerId);if(!p)return;p.b?.classList.remove('pressed');devices.delete(e.pointerId);renderCaps();if(!devices.size)resetTrace();later()}
surface.onpointercancel=cancel;surface.onlostpointercapture=cancel;surface.oncontextmenu=e=>e.preventDefault();
window.addEventListener('blur',()=>{resetTouches();later()});
const fs=$('fullscreen');
function fsState(){const on=!!(document.fullscreenElement||document.webkitFullscreenElement);
  const t=on?'退出全屏':'全屏';fs.querySelector('span').textContent=t;fs.setAttribute('aria-label',t)}
fs.onclick=async()=>{
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement){const exit=document.exitFullscreen||document.webkitExitFullscreen;await exit.call(document)}
    else{const el=document.documentElement,enter=el.requestFullscreen||el.webkitRequestFullscreen;
      if(!enter){status('此浏览器仅支持铺满页面',2600);return}await enter.call(el)}
  }catch{status('浏览器未允许全屏',2600)}
  fsState()
};
document.addEventListener('fullscreenchange',fsState);document.addEventListener('webkitfullscreenchange',fsState);setMode('keyboard');
