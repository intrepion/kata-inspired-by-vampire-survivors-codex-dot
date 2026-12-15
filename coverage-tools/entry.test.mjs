import assert from 'node:assert/strict';
import test from 'node:test';
class Node extends EventTarget {
  dataset={}; style={}; attrs={}; hidden=false; firstElementChild={style:{}}; tags=new Set();
  classList={add:n=>this.tags.add(n),remove:n=>this.tags.delete(n),toggle:(n,v)=>v?this.tags.add(n):this.tags.delete(n)};
  closest(type){return type==='button'?this:null}
  setAttribute(k,v){this.attrs[k]=v} hasAttribute(k){return Object.hasOwn(this.attrs,k)}
  focus(){document.activeElement=this} querySelector(){return this.buttons?.[0]} querySelectorAll(){return this.buttons||[]}
  setPointerCapture(id){this.pointerCapture=id}
}
function setup({gold=0,bad=false,rendererError=false,writeError=false}={}){
  Date.now=()=>42; const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,Object.assign(new Node(),{id}));return nodes.get(id)};
  const win=new EventTarget(), doc=new EventTarget(), frames=[], saves=[],classic=get('classic'),quick=get('quick');
  Object.assign(doc,{getElementById:get,body:get('body'),querySelectorAll:()=>[classic,quick]});
  classic.dataset.mode='classic';quick.dataset.mode='quick';
  Object.assign(globalThis,{document:doc,window:win,requestAnimationFrame:cb=>frames.push(cb),localStorage:{getItem:()=>bad?'not json':JSON.stringify({gold}),setItem:(k,v)=>{if(writeError)throw Error('storage denied');saves.push([k,JSON.parse(v)])}}});
  globalThis.fixture={rendererError,state:null};
  const click=(id,data={},attrs={})=>{
    const b=get(id);Object.assign(b.dataset,data);Object.assign(b.attrs,attrs);
    const e=new Event('click');Object.defineProperty(e,'target',{value:b});get('app').dispatchEvent(e);
  };
  const emit=(who,type,props={})=>{const e=Object.assign(new Event(type,{cancelable:true}),props);who.dispatchEvent(e);return e;};
  let now=100; Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  const frame=(elapsed=120)=>{assert.equal(frames.length,1);frames.shift()(now+=elapsed);};
  return {get,win,doc,saves,click,emit,frame};
}
test('powerup purchase, keyboard focus and retirement persist correctly',async()=>{
  const t=setup({gold:200});await import('../src/main.js?power');
  const {get,click,emit,win,frame,saves}=t;
  click('powerups');assert.match(get('overlay').innerHTML,/200 gold/);
  const first=get('first'),last=get('last');get('overlay').buttons=[first,last];
  first.focus();assert.equal(emit(win,'keydown',{key:'Tab',shiftKey:true}).defaultPrevented,true);assert.equal(document.activeElement,last);
  assert.equal(emit(win,'keydown',{key:'Tab'}).defaultPrevented,true);assert.equal(document.activeElement,first);
  click('buy',{buy:'might'});assert.equal(Number(get('bank').textContent),80);
  assert.equal(saves.at(-1)[1].powerups.might,1);assert.equal(saves.at(-1)[0],'nightfall-reliquary-v1');
  const count=saves.length;click('buy',{buy:'might'});assert.equal(saves.length,count);assert.match(get('toast').textContent,/more gold/);
  emit(win,'keydown',{key:'Escape'});assert.equal(get('overlay').hidden,true);
  click('choose',{character:'scholar'});click('quick');click('start');frame();
  assert.equal(get('menu').hidden,true);assert.match(get('mode-label').textContent,/QUICK/);assert.equal(globalThis.fixture.state.character,'scholar');
  click('help');assert.equal(globalThis.fixture.state.phase,'paused');assert.match(get('overlay').innerHTML,/FIELD GUIDE/);
  click('close',{}, {'data-close':''});assert.equal(globalThis.fixture.state.phase,'playing');
  emit(win,'blur');assert.match(get('overlay').innerHTML,/RETURN TO THE NIGHT/);
  click('retire');assert.match(get('overlay').innerHTML,/Until another night/);assert.equal(saves.at(-1)[1].runs,1);
  click('to-menu'); assert.equal(get('menu').hidden,false); assert.equal(saves.at(-1)[1].runs,1);
});
test('malformed storage and unavailable WebGL leave a clear disabled entry state',async()=>{
  const {get}=setup({bad:true,rendererError:true});await import('../src/main.js?webgl');
  assert.equal(Number(get('bank').textContent),0);assert.equal(get('start').disabled,true);
  assert.equal(get('start').textContent,'WEBGL UNAVAILABLE');assert.match(get('toast').textContent,/needs WebGL/);
});
test('pointer cancellation, visibility pause and session-only earnings preserve run state',async()=>{
  const {get,click,emit,win,doc,frame,saves}=setup({writeError:true});
  await import('../src/main.js?cancel');
  click('sound');assert.equal(get('sound').attrs['aria-label'],'Disable sound');click('sound');
  click('about');assert.match(get('overlay').innerHTML,/Familiar rules/);emit(win,'keydown',{key:'p'});
  assert.equal(get('overlay').hidden,true);
  const world=get('world');emit(world,'pointerdown',{pointerId:1,clientX:1,clientY:1});assert.equal(world.pointerCapture,undefined);
  click('start');frame();let s=globalThis.fixture.state;
  const x=s.player.x;emit(world,'pointerdown',{pointerId:4,clientX:10,clientY:12});assert.equal(world.pointerCapture,4);
  emit(world,'pointermove',{pointerId:5,clientX:90,clientY:12});
  frame();assert.equal(s.player.x,x);
  emit(world,'pointermove',{pointerId:4,clientX:90,clientY:12});
  assert.equal(get('joystick').firstElementChild.style.transform,'translate(40px,0px)');
  frame();assert.ok(s.player.x>x);
  emit(world,'pointercancel');assert.equal(get('joystick').tags.has('active'),false);
  const moved=s.player.x;frame();assert.equal(s.player.x,moved);
  doc.hidden=true;emit(doc,'visibilitychange');assert.equal(s.phase,'paused');click('resume');assert.equal(s.phase,'playing');
  s.xp=s.xpNeeded;frame();assert.equal(s.phase,'levelup');assert.equal(get('overlay').hidden,false);
  emit(win,'keydown',{key:'1'});assert.equal(s.phase,'playing');
  s.gold=17;click('pause');click('retire');
  assert.match(get('overlay').innerHTML,/Storage unavailable/);assert.equal(Number(get('bank').textContent),17);
  assert.equal(saves.length,0);
  click('retry');frame();s=globalThis.fixture.state;
  assert.equal(s.gold,0);assert.equal(s.phase,'playing');assert.equal(Number(get('bank').textContent),17);
});

test('opening a late reliquary evolves the wand and the final report credits gold once',async()=>{
  const {get,click,frame,saves}=setup({gold:10});
  await import('../src/main.js?reliquary');
  click('start');frame();
  const state=globalThis.fixture.state;
  state.time=610;
  state.weapons={wand:8};state.passives={tome:1};
  state.xpNeeded=1000;
  state.loot.push({id:482,kind:'chest',x:state.player.x,y:state.player.y,spawnTime:600});
  frame();
  assert.equal(state.phase,'chest');
  assert.match(get('overlay').innerHTML,/OPEN THE RELIQUARY/);
  click('open-chest');frame();
  assert.equal(state.phase,'playing');
  assert.equal(state.evolved.wand,true);
  assert.equal(get('overlay').hidden,true);
  assert.match(get('weapons').innerHTML,/slot evolved/);
  assert.equal(get('toast').textContent,state.lastReward);
  state.gold=37;state.deathReached=true;state.player.hp=0;
  frame();
  assert.match(get('overlay').innerHTML,/You reached the dawn/);
  assert.equal(Number(get('bank').textContent),47);
  assert.equal(saves.at(-1)[1].runs,1);
  click('to-menu');
  assert.equal(Number(get('bank').textContent),47);
  assert.equal(saves.at(-1)[1].runs,1);
});

test('early treasure upgrades a weapon without evolving it, and normal defeat saves the run',async()=>{
  const {get,click,frame,saves}=setup({gold:6});
  await import('../src/main.js?early-reliquary');
  click('start');frame();
  const state=globalThis.fixture.state;
  state.time=120;state.weapons={wand:7};state.passives={};state.xpNeeded=1000;
  state.loot.push({id:483,kind:'chest',x:state.player.x,y:state.player.y,spawnTime:120});
  frame();assert.equal(state.phase,'chest');
  click('open-chest');frame();
  assert.equal(state.phase,'playing');
  assert.equal(state.weapons.wand,8);
  assert.notEqual(state.evolved.wand,true);
  assert.ok(state.gold>=25);
  assert.equal(get('overlay').hidden,true);
  state.player.hp=0;frame();
  assert.match(get('overlay').innerHTML,/A light extinguished/);
  assert.equal(saves.at(-1)[1].runs,1);
  assert.equal(saves.at(-1)[1].gold,6+Math.floor(state.gold));
});

test('leaving during a live run preserves gold without counting a completed run',async()=>{
  const {click,frame,saves,win,emit}=setup({gold:8});
  await import('../src/main.js?unload');
  emit(win,'beforeunload');
  assert.equal(saves.length,0,'leaving the menu does not write a run');
  click('start');frame();
  globalThis.fixture.state.gold=12.75;
  const n=saves.length;
  emit(win,'beforeunload');
  assert.equal(saves.length,n+1);
  assert.equal(saves.at(-1)[1].gold,20);
  assert.equal(saves.at(-1)[1].runs,0);
});

test('keyboard directions and modal exits never leak held movement into the next frame',async()=>{
  const {get,win,doc,click,emit,frame}=setup();
  await import('../src/main.js?keyboard');
  assert.equal(emit(win,'keydown',{key:'Tab'}).defaultPrevented,false);
  emit(win,'keydown',{key:'Escape'}); // menu has nothing to pause
  assert.notEqual(get('hud').dataset.phase,'paused');
  click('start');frame();
  const s=globalThis.fixture.state;
  const hold=(key,axis,sign)=>{
    const start=s.player[axis];
    assert.equal(emit(win,'keydown',{key}).defaultPrevented,true);
    frame();assert.ok(sign*(s.player[axis]-start)>0);
    emit(win,'keyup',{key});
    const stop=s.player[axis];frame();assert.equal(s.player[axis],stop);
  };
  hold('ArrowRight','x',1);hold('ArrowLeft','x',-1);
  hold('ArrowDown','y',1);hold('ArrowUp','y',-1);
  const x=s.player.x;
  emit(win,'keydown',{key:'ArrowRight',repeat:true});frame();assert.equal(s.player.x,x);
  doc.hidden=false;emit(doc,'visibilitychange');assert.equal(s.phase,'playing');
  emit(win,'keydown',{key:'Escape'});assert.equal(s.phase,'paused');
  emit(win,'keydown',{key:'Escape'});assert.equal(s.phase,'playing');
  click('resume');assert.equal(s.phase,'playing');
  click('help');assert.equal(s.phase,'paused');
  emit(win,'keydown',{key:'Escape'});assert.equal(s.phase,'playing');
  click('to-menu');assert.equal(get('menu').hidden,false);
});

test('max-rank vault, audio unlock and reward choices are reflected in the interface',async()=>{
  const t=setup({gold:1e6});
  const {get,win,emit,click,frame}=t;
  const tones=[];
  win.webkitAudioContext=class {
    currentTime=8;
    destination={};
    createOscillator(){return {frequency:{},connect(){},start(){tones.push(this.frequency.value)},stop(){}};}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
  };
  await import('../src/main.js?audio-reward');
  get('background').closest=()=>null;click('background');
  click('sound');assert.deepEqual(tones,[440]);
  click('powerups');
  assert.equal(emit(win,'keydown',{key:'Tab'}).defaultPrevented,false);
  for(let i=0;i<8;i++)click('buy',{buy:'might'});
  assert.match(get('overlay').innerHTML,/data-buy="might" disabled/);
  assert.match(get('overlay').innerHTML,/>MAX</);
  click('close',{}, {'data-close':''});
  click('start');frame();
  const s=globalThis.fixture.state;
  s.weapons={whip:8,wand:8,knife:8,garlic:8,axe:8,bible:8};
  s.passives={heart:5,tome:5,bracer:5,candelabrador:5,spellbinder:5,pummarola:5};
  s.xp=s.xpNeeded;
  frame();
  assert.match(get('overlay').innerHTML,/Floor Chicken/);
  assert.match(get('overlay').innerHTML,/Gold Purse/);
  emit(win,'keydown',{key:'4'});
  assert.equal(s.phase,'levelup','unavailable shortcut leaves the dialog open');
  click('unknown',{upgrade:'not-an-upgrade'});
  assert.equal(s.phase,'levelup','invalid button leaves the dialog open');
  click('claim',{upgrade:'gold'});
  assert.equal(s.phase,'playing');
  assert.equal(s.gold,50);
  assert.equal(get('overlay').hidden,true);
  assert.ok(tones.includes(220)&&tones.includes(660)&&tones.includes(440));
});

test('entry renders before starting and throttles HUD updates without slowing input',async()=>{
  const {get,click,frame,win,emit}=setup();
  await import('../src/main.js?timing');
  frame();
  assert.equal(globalThis.fixture.state.time,0);
  click('start');frame();
  const s=globalThis.fixture.state;
  const hud=get('hud').dataset.x;
  emit(win,'keydown',{key:'d'});
  frame(32);
  assert.ok(s.player.x>0);
  assert.equal(get('hud').dataset.x,hud);
  frame(90);
  assert.notEqual(get('hud').dataset.x,hud);
  const field=get('world');
  emit(field,'pointerdown',{pointerId:2,clientX:40,clientY:40});
  emit(field,'pointermove',{pointerId:2,clientX:40,clientY:40});
  assert.equal(get('joystick').firstElementChild.style.transform,'translate(0px,0px)');
  emit(field,'pointerup');
  assert.equal(get('joystick').tags.has('active'),false);
});

test('level cards escape display text and mark unranked choices as recovery',async()=>{
  const {get,click,frame}=setup();
  await import('../src/main.js?card-rendering');
  click('start');frame();
  const s=globalThis.fixture.state;
  s.phase='levelup';
  s.choices=[{id:'fixture',name:'<Relic & Light>',description:'"Good" or \'gold\'',level:0}];
  frame();
  const html=get('overlay').innerHTML;
  assert.match(html,/&lt;Relic &amp; Light&gt;/);
  assert.match(html,/&quot;Good&quot; or &#39;gold&#39;/);
  assert.match(html,/card-type">REWARD/);
  assert.match(html,/upgrade-rank">RECOVERY/);
});
