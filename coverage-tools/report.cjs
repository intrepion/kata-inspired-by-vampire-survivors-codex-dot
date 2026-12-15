const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const {pathToFileURL}=require('node:url');
const ts=require('typescript'),{createInstrumenter}=require('istanbul-lib-instrument'),{createCoverageMap}=require('istanbul-lib-coverage');
const root=path.resolve(__dirname,'..');
const tmpRoot=fs.realpathSync(os.tmpdir());
const work=fs.mkdtempSync(path.join(tmpRoot,'nightfall-coverage-'));
const put=(n,v)=>fs.writeFileSync(path.join(work,n),v);
const get=n=>fs.readFileSync(path.join(work,n),'utf8');
try{
  assert.equal(path.dirname(fs.realpathSync(work)),tmpRoot);
  for(const n of ['src','tests'])fs.mkdirSync(path.join(work,n));
  put('package.json',JSON.stringify({type:'module'}));
  const three=pathToFileURL(path.join(path.dirname(require.resolve('three')),'three.module.js')).href;
  put('src/three.js',fs.readFileSync(path.join(__dirname,'three-fixture.mjs'),'utf8').replace("'THREE_MODULE'",JSON.stringify(three)));
  put('src/scene-fixture.js','export function createScene(){if(globalThis.fixture.rendererError)throw new Error("renderer unavailable");return {render(g){globalThis.fixture.state=g;}};}');
  put('sink.cjs',"process.on('exit',()=>{if(globalThis.__wiggleCov)require('node:fs').writeFileSync(process.env.NIGHTFALL_COV,JSON.stringify(globalThis.__wiggleCov));});");
  const maps={};
  for(const n of ['game','main','scene']){
    const name='src/'+n+'.ts',i=createInstrumenter({esModules:true,parserPlugins:['typescript'],coverageVariable:'__wiggleCov'});
    const instrumented=i.instrumentSync(fs.readFileSync(path.join(root,name),'utf8'),name);
    maps[name]=JSON.parse(JSON.stringify(i.lastFileCoverage()));
    let out=ts.transpileModule(instrumented,{fileName:name,compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
    if(n==='main'){assert.ok(out.includes("import './style.css';")&&out.includes("from './scene.js'"));out=out.replace("import './style.css';","").replace("from './scene.js'","from './scene-fixture.js'");}
    if(n==='scene'){assert.ok(out.includes("from 'three'"));out=out.replace("from 'three'","from './three.js'");}
    put(name.replace('.ts','.js'),out);
  }
  put('tests/game.test.js',fs.readFileSync(path.join(root,'tests/game.test.js'),'utf8').replace('../src/game.ts','../src/game.js')+'\n'+fs.readFileSync(path.join(__dirname,'engine-extra.mjs'),'utf8'));
  for(const n of ['entry','scene'])put('tests/'+n+'.test.js',fs.readFileSync(path.join(__dirname,n+'.test.mjs'),'utf8'));
  const coverage=createCoverageMap(maps);
  for(const n of ['game','entry','scene']){
    const receipt=path.join(work,n+'.json');
    const r=cp.spawnSync(process.execPath,['--require','./sink.cjs','--test','tests/'+n+'.test.js'],{cwd:work,encoding:'utf8',env:{...process.env,NIGHTFALL_COV:receipt}});
    process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');assert.equal(r.status,0);
    const observed=JSON.parse(get(n+'.json'));assert.ok(Object.keys(observed).length);
    for(const [name,v] of Object.entries(observed)){assert.ok(maps[name]);for(const k of ['statementMap','fnMap','branchMap'])assert.deepEqual(v[k],maps[name][k]);coverage.addFileCoverage(v);}
  }
  if(process.env.NIGHTFALL_COVERAGE_JSON)fs.writeFileSync(process.env.NIGHTFALL_COVERAGE_JSON,JSON.stringify(coverage.toJSON()));
  const {lines,branches}=coverage.getCoverageSummary().toJSON();
  console.log(JSON.stringify({lines,branches,files:Object.fromEntries(coverage.files().map(n=>[n,coverage.fileCoverageFor(n).toSummary().toJSON()]))},null,2));
  console.log('Whole authored app: '+lines.covered+'/'+lines.total+' lines, '+branches.covered+'/'+branches.total+' branches.');
}finally{fs.rmSync(work,{recursive:true,force:true});}
