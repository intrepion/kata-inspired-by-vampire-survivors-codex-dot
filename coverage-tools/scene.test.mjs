import test from 'node:test';
import assert from 'node:assert/strict';
import {createScene} from '../src/scene.js';
import {Color,Matrix4} from '../src/three.js';
test('scene pools cull distant objects, clear old instances, and respond to portrait and zero-size layout',()=>{
  const calls=[],gradient=[],observer={};
  globalThis.window={devicePixelRatio:3};
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop:(...args)=>gradient.push(args)}),fillRect(){}})})};
  globalThis.ResizeObserver=class {constructor(cb){observer.callback=cb} observe(o){observer.target=o} disconnect(){observer.closed=true}};
  globalThis.renderLog=calls;
  const target={clientWidth:800,clientHeight:400,appendChild(canvas){this.canvas=canvas}};
  const app=createScene(target);assert.equal(observer.target,target);assert.equal(target.canvas,app.canvas);
  assert.deepEqual(calls.slice(0,2),[['ratio',1.75],['size',800,400,false]]);
  assert.equal(app.camera.right,24);assert.equal(gradient.length,3);
  target.clientWidth=300;target.clientHeight=600;observer.callback();assert.equal(app.camera.right,6.25);assert.equal(app.camera.top,12.5);
  target.clientWidth=0;target.clientHeight=0;observer.callback();assert.deepEqual(calls.at(-1),['size',1,1,false]);
  const origin={x:1,y:1};
  const frame={player:{...origin,facingX:1,auraRadius:2},evolved:{garlic:true,bible:true,whip:true},
    enemies:[{x:4,y:0,kind:'bat',radius:.4,hitFlash:1},{x:5,y:0,type:'skeleton'},{x:6,y:0,kind:'golem',elite:true},{x:99,y:99,kind:'bat'}],
    gems:[{x:4,y:0,value:20},{x:5,y:0,xp:5},{x:6,y:0},{x:99,y:0,value:40}],
    loot:[{x:4,y:1},{x:5,y:1,type:'chicken'},{x:6,y:1,kind:'coin'}],
    projectiles:['axe','book','knife','fire','wand'].map((type,i)=>({type,x:i+4,y:2})),
    zones:[{weapon:'book'},{weapon:'slash',x:0,life:.1},{kind:'nova'},{kind:'book',delay:1}],
    effects:[{type:'slash'},{type:'hit'},{weapon:'level'}]};
  const instances=(color)=>{
    const rows=[];app.scene.traverse(o=>{if(!o.isInstancedMesh||!o.instanceColor)return;
      const m=new Matrix4(),c=new Color();for(let j=0;j<o.count;j++){o.getColorAt(j,c);if(c.getHex()===color){o.getMatrixAt(j,m);rows.push(m.elements[12]);}}});return rows;
  };
  app.render(frame,.1);
  assert.ok(app.camera.position.x>0&&app.camera.position.x<1);
  assert.deepEqual(instances(0xf08886).sort(),[4,4]); // gem and its glow
  assert.deepEqual(instances(0x74cda1).sort(),[5,5]);
  assert.deepEqual(instances(0x75cde1).sort(),[6,6]);
  for(const tint of [0xf0ac79,0xe3cd74,0xffba73,0xc3d9ff,0xc2efdc,0x7976b5,0xf38c98,0xb15c5c])assert.equal(instances(tint).length,1);
  app.render();assert.deepEqual(instances(0xf08886),[]);assert.deepEqual(instances(0xffba73),[]);
  let disposed=0;app.scene.traverse(o=>{if(o.isInstancedMesh)o.addEventListener('dispose',()=>disposed++);});app.dispose();
  assert.ok(disposed>0);assert.equal(observer.closed,true);assert.equal(app.canvas.removed,true);assert.deepEqual(calls.at(-1),['disposed']);
});

test('renderer handles ordinary weapon art, instance saturation and a missing GPU',()=>{
  const calls=[];
  globalThis.renderLog=calls;
  globalThis.window={};
  const target={clientWidth:800,clientHeight:600,appendChild(){}};
  globalThis.failRenderer=true;
  try{
    assert.throws(()=>createScene(target),/enable hardware acceleration/);
  }finally{globalThis.failRenderer=false;}
  const app=createScene(target);
  assert.deepEqual(calls[0],['ratio',1]);
  const colored=(hex)=>{
    let count=0;
    app.scene.traverse(o=>{
      if(!o.isInstancedMesh||!o.instanceColor)return;
      const c=new Color();
      for(let i=0;i<o.count;i++){o.getColorAt(i,c);if(c.getHex()===hex)count++;}
    });
    return count;
  };
  try{
    app.render({phase:'dead',player:{x:0,y:0,auraRadius:2,horizontalFacing:-1},
      enemies:[{x:1,y:0,kind:'bat'},{x:2,y:0,kind:'golem',flash:1},{x:3,y:0}],
      projectiles:[{x:0,y:0,weapon:'wand'},{x:1,y:0}],
      zones:[{kind:'slash',x:0,life:.1},{kind:'book',x:3},{}],
      effects:[{type:'slash'},{type:'unknown'},{}]},0);
    assert.equal(colored(0x555264),1);
    assert.equal(colored(0xeeeecc),1);
    assert.equal(colored(0x526950),1);
    assert.equal(colored(0x85987a),1);
    assert.equal(colored(0xc3d9ff),2);
    assert.equal(colored(0xa4bc81),1);
    assert.equal(colored(0x94414d),1);
    assert.equal(colored(0xffd29c),2);
    app.render({player:{x:0,y:0},zones:[{kind:'slash',x:0,life:.1}]});
    assert.equal(colored(0xffd29c),1);
    app.render({enemies:Array.from({length:3001},(_,id)=>({id,x:1,y:1,kind:'bat'}))});
    assert.equal(colored(0x555264),1800);
  }finally{app.dispose();}
});
