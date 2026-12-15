import {POWERUPS} from '../src/game.js';
import * as inventory from '../src/game.js';
test('metaprogression leaves the save unchanged when funds are short or rank is capped',()=>{
  const poor=createMeta();poor.gold=119;
  const poorBefore=structuredClone(poor);
  assert.equal(buyPowerup(poor,'might'),false);
  assert.deepEqual(poor,poorBefore);
  const capped=createMeta();capped.gold=10000;capped.powerups.might=POWERUPS.might.maxLevel;
  const cappedBefore=structuredClone(capped);
  assert.equal(buyPowerup(capped,'might'),false);
  assert.deepEqual(capped,cappedBefore);
});
test('upgrade and chest actions outside their modal phases leave the run unchanged',()=>{
  const s=createGame();
  const before=structuredClone(s);
  assert.equal(chooseUpgrade(s,'gold'),false);
  assert.equal(collectChest(s),false);
  assert.deepEqual(s,before);
});

test('ranged boss kill drops a collectible chest that evolves a paired late weapon',()=>{
  const s=createGame({character:'scholar',mode:'classic'});
  s.spawnTimer=100; s.nextProp=100; s.nextBoss=1000;
  s.time=600; s.weapons={wand:8}; s.passives={tome:1};
  const boss=spawnEnemy(s,'boss',2,0);
  boss.hp=1; boss.speed=0;
  for(let i=0;i<60&&!s.kills;i++)tick(s);
  assert.equal(s.kills,1);
  assert.ok(!s.enemies.includes(boss));
  assert.equal(s.gems[0].value,15);
  const chest=s.loot.find(l=>l.kind==='chest');
  assert.equal(chest.spawnTime,600);
  assert.equal(s.pendingChest,null);
  // Movement takes the player into contact with the actual drop.
  // Keep pickup of the boss gem from opening an intervening level-up.
  s.xpNeeded=1000;
  for(let i=0;i<60&&s.phase==='playing';i++)tick(s,{x:1,y:0});
  assert.equal(s.phase,'chest');
  assert.equal(s.pendingChest,chest);
  assert.ok(!s.loot.includes(chest));
  assert.equal(collectChest(s),true);
  assert.equal(s.evolved.wand,true);
  assert.equal(s.lastReward,WEAPONS.wand.evolution);
  assert.equal(s.pendingChest,null);
  assert.equal(s.phase,'playing');
});

test('a fully maxed inventory turns a chest into gold without changing equipment',()=>{
  const s=createGame();
  s.weapons=Object.fromEntries(Object.keys(WEAPONS).map(k=>[k,8]));
  s.passives=Object.fromEntries(Object.keys(PASSIVES).map(k=>[k,5]));
  s.evolved=Object.fromEntries(Object.keys(WEAPONS).map(k=>[k,true]));
  const equipment=structuredClone([s.weapons,s.passives,s.evolved]);
  s.loot.push({id:482,kind:'chest',x:0,y:0,spawnTime:650});
  tick(s);
  assert.equal(s.phase,'chest');
  assert.equal(collectChest(s),true);
  assert.equal(s.lastReward,'Gold cache');
  assert.ok(s.gold>=25&&s.gold<=50);
  assert.deepEqual([s.weapons,s.passives,s.evolved],equipment);
  assert.equal(s.phase,'playing');
});

test('capped gems merge into the closest gem when an evolved whip defeats a foe',()=>{
  const state=createGame({character:'scholar'});
  state.spawnTimer=100;
  state.weapons={whip:1};
  state.evolved={whip:true};
  state.player.x=8;
  state.player.horizontalFacing=0;
  state.player.hp=20;
  const gems=Array.from({length:240},(_,i)=>({id:1000+i,x:i===42?9.75:14+i,y:0,value:1}));
  state.gems=gems;
  const enemy=spawnEnemy(state,'golem',10,0);
  enemy.speed=0;enemy.hp=1;
  const hp=state.player.hp;
  tick(state);
  assert.equal(state.kills,1);
  assert.ok(state.player.hp>=hp+.15);
  assert.equal(state.gems.length,240);
  assert.equal(gems[42].value,4);
  assert.equal(gems[0].value,1);
});

test('a full loadout offers health and gold rather than impossible upgrades',()=>{
  const state=createGame({character:'scholar'});
  state.weapons=Object.fromEntries(Object.keys(WEAPONS).map(key=>[key,8]));
  const {PASSIVES}=inventory;
  state.passives=Object.fromEntries(Object.keys(PASSIVES).slice(0,6).map(key=>[key,5]));
  state.player.hp=5;
  state.xp=state.xpNeeded;
  tick(state);
  assert.deepEqual(state.choices.map(c=>c.id),['recovery','gold']);
  assert.ok(chooseUpgrade(state,'recovery'));
  assert.ok(Math.abs(state.player.hp-(35+1/60))<1e-9);
  state.xp=state.xpNeeded;
  tick(state);
  assert.ok(chooseUpgrade(state,'gold'));
  assert.equal(state.gold,50);
});

test('freeze stops ordinary enemies but not Death, and late waves still spawn props',()=>{
  const state=createGame({character:'scholar'});
  state.time=131;
  state.nextBoss=900;
  state.nextProp=0;
  state.weapons={};
  const bat=spawnEnemy(state,'bat',5,0);
  const death=spawnEnemy(state,'death',8,0);
  state.freezeUntil=10;
  tick(state);
  assert.equal(bat.x,5);
  assert.ok(death.x<8);
  assert.ok(state.enemies.some(e=>e.kind==='golem'));
  assert.equal(state.loot.length,1);
  assert.ok(Math.abs(Math.hypot(state.loot[0].x,state.loot[0].y)-5)<1e-9);
  state.time=70;
  state.spawnTimer=0;
  tick(state);
  assert.ok(state.enemies.some(e=>e.kind==='skeleton'));
});

test('orbital books track per-enemy cooldowns and single-hit projectiles disappear',()=>{
  const state=createGame({character:'scholar'});
  state.spawnTimer=100;
  state.weapons={bible:1};
  const target=spawnEnemy(state,'golem',2,0);
  target.hp=100;target.speed=0;
  const nearby=spawnEnemy(state,'bat',2,.95);
  nearby.speed=0;nearby.hp=100;
  tick(state);
  assert.equal(target.hp,90);
  assert.equal(nearby.hp,100);
  const book=state.zones[0];
  assert.ok(target.hitCooldowns[book.id]>state.realTime);
  tick(state);
  assert.equal(target.hp,90);
  state.projectiles.push({x:2,y:0,vx:0,vy:0,damage:9,radius:.16,life:2,pierce:1,hit:[]});
  tick(state);
  assert.equal(target.hp,81);
  assert.equal(state.projectiles.length,0);
});

test('default weapon rank and invalid identifiers are handled without aiming at dead enemies',()=>{
  const state=createGame({seed:0,character:'scholar'});
  assert.equal(state.seed,1);
  assert.equal(inventory.weaponStats(state,'unknown'),null);
  assert.equal(inventory.weaponStats(state,'axe').damage,20);
  state.spawnTimer=100;
  const dead=spawnEnemy(state,'bat',4,0);
  dead.hp=0;
  tick(state);
  assert.deepEqual(state.enemies,[]);
  assert.deepEqual(state.projectiles,[]);
  assert.ok(state.timers.wand>0);
});

test('overlapping whips credit a fallen enemy once and preserve its seeded coin drop',()=>{
  const s=createGame({character:'scholar'});
  s.spawnTimer=100;s.weapons={};s.player.invulnerable=10;
  const enemy=spawnEnemy(s,'bat',0,0);
  enemy.speed=0;enemy.hp=1;
  s.seed=1972; // seed whose next draw is in the rare coin range
  for(let id=20;id<22;id++)s.zones.push({id,kind:'whip',x:0,y:0,area:1,radius:1,life:1,damage:20});
  tick(s);
  assert.equal(s.kills,1);
  assert.equal(s.stats.damageDealt,20);
  assert.equal(s.gold,5);
  assert.equal(s.loot.length,0);
  assert.equal(s.xp,1);
  assert.deepEqual(inventory.validateMeta(null),createMeta());
});

test('book orbit retains its default speed and unknown pickups do not interrupt a run',()=>{
  const s=createGame({character:'scholar'});
  s.spawnTimer=100;s.weapons={};
  const z={id:20,kind:'bible',x:0,y:0,radius:.5,angle:0,orbitRadius:2,life:1,damage:10};
  s.zones.push(z);
  s.loot.push({id:21,kind:'unknown',x:0,y:0});
  tick(s);
  assert.equal(z.angle,2.4/60);
  assert.deepEqual(s.loot,[]);
  assert.equal(s.phase,'playing');
});
