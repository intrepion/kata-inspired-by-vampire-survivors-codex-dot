import {POWERUPS} from '../src/game.js';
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
