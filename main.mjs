const ID="voice-reactive-portraits-move-anyone";
const ROOT=".max-headroom-portrait-bar", TILE=".max-headroom-portrait-tile[data-user-id]";
let layout={}, enabled=true, editing=false, queued=false, observer, drag=null, writeQueue=Promise.resolve(), pendingWrites=0;
const canEdit=()=>game.user?.isGM===true;
const encode=p=>({x:p.x/Math.max(1,innerWidth-p.size),y:p.y/Math.max(1,innerHeight-p.size-24),size:p.size/Math.max(1,Math.min(innerWidth,innerHeight))});
function decode(p){const size=clamp(p.size*Math.min(innerWidth,innerHeight),48,Math.min(700,innerWidth,innerHeight-28));return {size,x:p.x*Math.max(0,innerWidth-size),y:p.y*Math.max(0,innerHeight-size-24)};}
const clamp=(v,a,b)=>Math.min(Math.max(v,a),Math.max(a,b));
const root=()=>document.querySelector(ROOT);
const tiles=()=>[...(root()?.querySelectorAll(TILE)??[])];
function save(){if(!canEdit())return Promise.resolve();const snapshot=foundry.utils.deepClone(layout);pendingWrites++;writeQueue=writeQueue.catch(()=>{}).then(()=>game.settings.set(ID,"sharedLayout",snapshot)).catch(e=>{console.error(ID,e);ui.notifications.error("Could not save shared portrait layout.");}).finally(()=>{pendingWrites--;});return writeQueue;}
function clear(t){t.classList.remove("ivp-positioned");for(const k of ["--ivp-x","--ivp-y","--ivp-size"])t.style.removeProperty(k);t.querySelector(".ivp-resize")?.remove();t.querySelector(".ivp-lock")?.remove();}
function place(t,p){const size=clamp(Number(p.size)||160,48,Math.min(700,innerWidth,innerHeight-28));const x=clamp(Number(p.x)||0,0,innerWidth-size),y=clamp(Number(p.y)||0,0,innerHeight-size-24);t.style.setProperty("--ivp-x",x+"px");t.style.setProperty("--ivp-y",y+"px");t.style.setProperty("--ivp-size",size+"px");t.classList.add("ivp-positioned");}
function apply(){
 const r=root();if(!r)return;
 if(!enabled){r.classList.remove("ivp-active","ivp-editing");tiles().forEach(clear);return;}

 const ts=tiles();if(!ts.length){r.classList.remove("ivp-active","ivp-editing");return;}
 // Capture original viewport bounds before removing the original bar's transform.
 const missing=ts.filter(t=>!layout[t.dataset.userId]);
 if(missing.length){r.classList.remove("ivp-active","ivp-editing");}
 const captures=missing.map(t=>({t,rect:t.getBoundingClientRect(),size: t.querySelector(".max-headroom-portrait-tile__image-wrapper")?.getBoundingClientRect().width}));
 if(!captures.length&&!ts.some(t=>layout[t.dataset.userId]))return;r.classList.add("ivp-active");r.classList.toggle("ivp-editing",editing);
 for(const {t,rect,size} of captures){
  if(rect.width<1)continue;
  layout[t.dataset.userId]=encode({x:rect.left,y:rect.top,size:size||rect.width});
 }
 for(const t of ts){
  const p=layout[t.dataset.userId];if(!p)continue;place(t,decode(p));
  if(canEdit()&&!t.querySelector(".ivp-resize")){const h=document.createElement("span");h.className="ivp-resize";h.title="Drag to resize portrait";h.textContent="↘";t.append(h);}
 }
 const owner=ts.find(t=>t.dataset.userId===game.user.id)??ts.find(t=>game.users.get(t.dataset.userId)?.isGM)??ts[0];
 for(const t of ts){if(!canEdit()||t!==owner)t.querySelector(".ivp-lock")?.remove();}
 if(canEdit()&&owner){let lock=owner.querySelector(".ivp-lock");if(!lock){lock=document.createElement("button");lock.type="button";lock.className="ivp-lock";lock.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();toggle();});owner.append(lock);}lock.title=editing?"Lock portraits":"Unlock portraits";lock.setAttribute("aria-label",lock.title);lock.innerHTML='<i class="fas '+(editing?'fa-lock-open':'fa-lock')+'"></i>'; }
}
function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;if(!drag)apply();});}
function toggle(){if(!enabled||!canEdit()||drag)return;editing=!editing;apply();if(!editing)void save();}
function start(e){if(!enabled||!editing||!canEdit()||e.button!==0||e.target.closest?.(".ivp-lock"))return;const t=e.target.closest(TILE);if(!t||!t.closest(ROOT))return;const p=layout[t.dataset.userId];if(!p)return;e.preventDefault();e.stopImmediatePropagation();const rect=t.getBoundingClientRect();drag={id:t.dataset.userId,t,p:{x:parseFloat(t.style.getPropertyValue("--ivp-x"))||0,y:parseFloat(t.style.getPropertyValue("--ivp-y"))||0,size:parseFloat(t.style.getPropertyValue("--ivp-size"))||rect.width},x:e.clientX,y:e.clientY,resize:!!e.target.closest(".ivp-resize"),pointer:e.pointerId};}
function move(e){if(!drag||e.pointerId!==drag.pointer)return;e.preventDefault();e.stopImmediatePropagation();const d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y;let p={...d.p};if(d.resize){p.size=clamp(d.p.size+(Math.abs(dx)>Math.abs(dy)?dx:dy),48,Math.min(700,innerWidth-d.p.x,innerHeight-d.p.y-24));}else{p.x=clamp(d.p.x+dx,0,innerWidth-p.size);p.y=clamp(d.p.y+dy,0,innerHeight-p.size-24);}layout[d.id]=encode(p);place(d.t,p);}
function end(e){if(!drag||e.pointerId!==drag.pointer)return;drag=null;void save();schedule();}
async function reset(){if(!canEdit()||drag)return;const yes=await foundry.applications.api.DialogV2.confirm({window:{title:"Reset portrait layout?"},content:"<p>Restore all portraits to the original bar arrangement?</p>"});if(!yes)return;const r=root();r?.classList.remove("ivp-active","ivp-editing");tiles().forEach(clear);layout={};await save();apply();await save();}
Hooks.once("init",()=>{
 game.settings.register(ID,"layout",{scope:"client",config:false,type:Object,default:{}});
 game.settings.register(ID,"sharedLayout",{scope:"world",config:false,type:Object,default:{},onChange:v=>{if(!canEdit()||(!editing&&!drag&&!pendingWrites)){layout=foundry.utils.deepClone(v??{});schedule();}}});
 game.settings.register(ID,"enabled",{name:"Independent portrait positioning",hint:"Disable to restore the original portrait bar.",scope:"world",config:true,type:Boolean,default:true,onChange:v=>{enabled=v;editing=false;schedule();}});
});
Hooks.once("ready",async()=>{
 if(!game.modules.get("voice-reactive-portraits-bar")?.active)return;
 layout=foundry.utils.deepClone(game.settings.get(ID,"sharedLayout")??{});enabled=game.settings.get(ID,"enabled");
 if(canEdit()&&!Object.keys(layout).length){const old=game.settings.get(ID,"layout")??{};for(const [id,p] of Object.entries(old)){if(Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.size))layout[id]=encode(p);}if(Object.keys(layout).length)await save();}
 observer=new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches?.(ROOT+","+TILE)||n.querySelector?.(ROOT+","+TILE)))))schedule();});
 observer.observe(document.body,{childList:true,subtree:true});
 document.addEventListener("pointerdown",start,true);document.addEventListener("pointermove",move,true);document.addEventListener("pointerup",end,true);document.addEventListener("pointercancel",end,true);
 window.addEventListener("resize",schedule);window.addEventListener("blur",()=>{if(drag){drag=null;void save();schedule();}});
 document.addEventListener("keydown",e=>{if(canEdit()&&e.altKey&&e.shiftKey&&e.code==="KeyP"){e.preventDefault();toggle();}if(e.code==="Escape"&&editing&&!drag)toggle();});
 game.modules.get(ID).api={toggle,reset,refresh:schedule};
 schedule();
});
