const ID="voice-reactive-portraits-move-anyone";
const fields=["displayNameMode","customDisplayName","idleImage","talkingImage","mutedImage"];
const drafts=new WeakMap();
const read=row=>Object.fromEntries(fields.map(k=>[k,row.querySelector('[data-field="'+k+'"]')?.value??""]));
function apply(app,row,values){
 for(const k of fields){const el=row.querySelector('[data-field="'+k+'"]');if(el)el.value=values[k]??"";}
 for(const k of fields.slice(2))app._updateImagePreview(row.dataset.userId,k,values[k]??"");
}
function attach(app){
 if(!game.user?.isGM||!app.element?.querySelectorAll)return;
 const form=app.element;
 if(form.id!=="voice-reactive-portraits-bar-user-config"&&!form.classList.contains("max-headroom-user-config"))return;
 const rows=[...form.querySelectorAll('[data-role="user-config-row"]')];
 if(!rows.length||form.querySelector(".ivp-presets"))return;
 const state=foundry.utils.deepClone(game.settings.get(ID,"portraitPresets")??{});
 drafts.set(form,state);
 for(const row of rows){
  const id=row.dataset.userId;
  const entry=state[id]??={active:"default",items:[{id:"default",name:"Default",values:read(row)}]};
  let active=entry.items.find(p=>p.id===entry.active);
  if(!active){active=entry.items[0];entry.active=active.id;}
  active.values=read(row);
  const bar=document.createElement("div");bar.className="ivp-presets";bar.style.cssText="display:flex;align-items:center;gap:6px;margin:8px 0;";
  const label=document.createElement("span");label.textContent="Portrait preset";
  const select=document.createElement("select");select.style.flex="1";
  const current=()=>entry.items.find(p=>p.id===entry.active);
  function refresh(){select.replaceChildren();for(const p of entry.items){const o=document.createElement("option");o.value=p.id;o.textContent=p.name;select.append(o);}select.value=entry.active;}
  function capture(){current().values=read(row);}
  function switchTo(id){entry.active=id;apply(app,row,current().values);refresh();}
  select.addEventListener("change",()=>{capture();switchTo(select.value);});
  function button(icon,title,fn){const b=document.createElement("button");b.type="button";b.title=title;b.setAttribute("aria-label",title);b.style.cssText="flex:0 0 32px;width:32px;";const i=document.createElement("i");i.className="fa-solid "+icon;b.append(i);b.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();fn();});return b;}
  bar.append(label,select,
   button("fa-plus","Create preset",()=>{const name=window.prompt("New portrait preset name","");if(!name?.trim())return;capture();const p={id:foundry.utils.randomID(),name:name.trim(),values:{displayNameMode:"custom",customDisplayName:"",idleImage:"",talkingImage:"",mutedImage:""}};entry.items.push(p);switchTo(p.id);}),
   button("fa-pencil","Rename preset",()=>{const name=window.prompt("Rename portrait preset",current().name);if(name?.trim()){current().name=name.trim();refresh();}}),
   button("fa-trash","Delete preset",()=>{if(entry.items.length<=1){ui.notifications.warn("Keep at least one portrait preset.");return;}if(!window.confirm("Delete preset "+current().name+"?"))return;entry.items=entry.items.filter(p=>p.id!==entry.active);switchTo(entry.items[0].id);})
  );
  const anchor=row.querySelector(".max-headroom-user-config__display-name");if(anchor)anchor.before(bar);else row.querySelector(".max-headroom-user-config__user-body")?.prepend(bar);
  refresh();
 }
 if(!app._ivpPresetSaveWrapped){
  const original=app._saveUserConfigurations;
  if(typeof original!=="function")return;
  app._saveUserConfigurations=async function(form){
   const state=drafts.get(form)??drafts.get(this.element);
   if(!state)return original.call(this,form);
   for(const row of form.querySelectorAll('[data-role="user-config-row"]')){
    const entry=state[row.dataset.userId];const p=entry?.items.find(p=>p.id===entry.active);if(p)p.values=read(row);
   }
   // Save native configuration first; its validation and Discord mapping stay intact.
   const result=await original.call(this,form);
   if(result===true){try{await game.settings.set(ID,"portraitPresets",state);await this.render({force:true});}catch(e){console.error(ID,e);ui.notifications.error("Portrait images saved, but presets could not be saved.");}}
   return result;
  };
  app._ivpPresetSaveWrapped=true;
 }
}
Hooks.once("init",()=>game.settings.register(ID,"portraitPresets",{scope:"world",config:false,type:Object,default:{}}));
Hooks.on("renderApplicationV2",attach);
