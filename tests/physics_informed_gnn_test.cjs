const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const m=require('../assets/js/physics-informed-gnn-model.js');
const fs=require('node:fs');
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);

test('downloaded snapshots reproduce their reported validation and retain the raw-versus-corrected distinction',()=>{
  const saved=JSON.parse(fs.readFileSync('assets/code/physics_informed_gnn_weights.json','utf8'));
  for(const kind of ['data','physics']){
    const fitted=saved.models[kind],actual=m.evaluate(m.dataset(3,83,{},false),fitted.weights);
    for(const key of Object.keys(actual))close(actual[key],fitted.validation[key],1e-8);
    assert.equal(fitted.parameter_count,146);assert.equal(fitted.trained,true);
  }
  const raw=m.screen({load_scale:1.5},saved.models),corrected=m.screen({load_scale:1.5},saved.models,true,true);
  const a=raw.cases.find(r=>r.outage==='24'),b=corrected.cases.find(r=>r.outage==='24');
  assert.deepEqual(a.physics.v,b.physics.raw_v);assert.ok(b.physics.residual.max_pu<a.physics.residual.max_pu);
  // A physical correction preserves this real overload rather than training it away.
  assert.equal(b.reference.status,'unsafe');assert.equal(b.physics.status,'unsafe');
});

test('AC reference closes power balance and accounts for resistive/reactive line losses',()=>{
  for(const topology of ['looped','feeder','radial'])for(const row of m.screen({topology}).cases){
    if(row.unsupplied.length){assert.equal(row.reference.reason,'unsupplied');continue;}
    const d=row.reference;assert.ok(d.v);assert.ok(d.residual.max_pu<1e-9);
    const calc=m.power(row.graph,d.v);
    close(calc.p[0],row.graph.nodes.reduce((s,v)=>s+v.p,0)+d.branches.reduce((s,e)=>s+e.loss_pu,0));
    close(calc.q[0],row.graph.nodes.reduce((s,v)=>s+v.q,0)+row.graph.edges.reduce((s,e,i)=>s+e.x*d.branches[i].current_pu**2,0));
    assert.deepEqual(d.v[0],[1,0]);assert.equal(d.residual.values.length,8);
  }
});

test('rectangular AC Jacobian matches independent finite differences for all voltage entries',()=>{
  const graph=m.buildGraph({},'24'),v=m.solveAC(graph).v.map((u,i)=>[u[0]+(i?.003:0),u[1]-.001]),jac=m.residual(graph,v,true).jacobian,eps=1e-6;
  for(let column=0;column<10;column++){const plus=structuredClone(v),minus=structuredClone(v),bus=column%5,part=Math.floor(column/5);plus[bus][part]+=eps;minus[bus][part]-=eps;const a=m.residual(graph,plus).values,b=m.residual(graph,minus).values;for(let row=0;row<8;row++)close((a[row]-b[row])/(2*eps),jac[row][column],1e-7);}
});

test('joint loss voltage gradients and all 146 network parameter gradients match finite differences',()=>{
  const graph=m.buildGraph({},'12'),truth=m.solveAC(graph).v,theta=m.initialize(),pass=m.predict(graph,theta),eps=1e-6,loss=m.objective(graph,pass,truth,.7,true);
  for(let i=1;i<5;i++)for(let f=0;f<2;f++){const a=structuredClone(pass),b=structuredClone(pass);a[i][f]+=eps;b[i][f]-=eps;close((m.objective(graph,a,truth,.7).total-m.objective(graph,b,truth,.7).total)/(2*eps),loss.gradient[i][f],1e-6);}
  const sample={graph,observed:truth},analytic=m.lossGradient(sample,theta,.7,4).gradient;
  const total=t=>{const r=m.objective(graph,m.predict(graph,t),truth,.7);return 4*r.data+.7*r.physics;};
  for(const key of m.keys)for(let j=0;j<m.sizes[key];j++){const a=m.copy(theta),b=m.copy(theta);a[key][j]+=eps;b[key][j]-=eps;close((total(a)-total(b))/(2*eps),analytic[key][j],1e-6);}
});

test('reference boundary is hard; slack power and thermal limits do not enter the loss',()=>{
  const theta=m.initialize(),graph=m.buildGraph(),v=m.predict(graph,theta),truth=m.solveAC(graph).v;
  assert.deepEqual(v[0],[1,0]);const changed=structuredClone(truth);changed[0]=[7,3];close(m.objective(graph,v,truth).total,m.objective(graph,v,changed).total);
  const limits=m.buildGraph({rating_scale:.3,vmin:.99});assert.deepEqual(m.predict(limits,theta),v);close(m.objective(limits,v,truth).total,m.objective(graph,v,truth).total);
  assert.ok(m.power(graph,truth).p[0]>.2);assert.ok(m.residual(graph,truth).max_pu<1e-9);
});

test('N-1 removes both arcs and the line stamp; only active base lines are screened',()=>{
  const base=m.buildGraph(),trip=m.buildGraph({},'24'),e=base.edges.find(v=>v.id==='24');
  assert.equal(base.links.length,12);assert.equal(trip.links.length,10);assert.ok(trip.links.every(a=>!(a.source===1&&a.target===3)&&!(a.source===3&&a.target===1)));
  close(base.g[1][1]-trip.g[1][1],e.g);close(base.g[1][3]-trip.g[1][3],-e.g);
  assert.equal(m.screen().cases.length,7);assert.equal(m.screen({topology:'radial'}).cases.length,5);
  const island=m.screen({topology:'feeder'}).cases.find(v=>v.outage==='12');assert.deepEqual(island.unsupplied,[2,3,4,5]);assert.equal(island.reference.status,'unsafe');assert.equal(island.physics.reason,'unsupplied');assert.equal(island.reference.v,undefined);
  assert.equal(m.solveAC(base,0).reason,'nonconvergence');
});

test('security changes with demand or ratings; Newton nonconvergence is not an unsafe label',()=>{
  assert.equal(m.screen({load_scale:.6}).summary.reference,'safe');assert.equal(m.screen({load_scale:1.5}).summary.reference,'unsafe');
  assert.equal(m.screen({load_scale:1.2,rating_scale:.6}).summary.reference,'unsafe');
  assert.equal(m.screen({},null,false).summary.reference,'unknown');
  assert.equal(m.screen().summary.physics,'unknown');
});

test('group splitting and label masks preserve the same inputs; unlabeled voltages are absent',()=>{
  const sparse=m.dataset(8,17,{label_fraction:.25},true),full=m.dataset(8,17,{label_fraction:1},true),val=m.dataset(3,83,{},false);
  assert.equal(sparse.samples.length,56);assert.equal(sparse.samples.filter(s=>s.observed).length,14);assert.ok(sparse.samples.filter(s=>!s.observed).every(s=>s.truth===null));
  sparse.samples.forEach((s,i)=>assert.deepEqual(s.graph,full.samples[i].graph));
  const signatures=new Set(sparse.samples.map(s=>JSON.stringify(s.graph.case)));assert.ok(val.samples.every(s=>!signatures.has(JSON.stringify(s.graph.case))));
  const sample=sparse.samples.find(s=>!s.observed),theta=m.initialize(),a=m.lossGradient(sample,theta),b=m.lossGradient({...sample,truth:[[99,99]]},theta);assert.deepEqual(a,b);
  const untrained=m.trainModel({epochs:0});
  assert.equal(untrained.trained,false);
  assert.equal(m.screen({}, {physics:untrained}).summary.physics,'unknown');
  const noSignal=m.trainModel({epochs:2,label_fraction:0,lambda:0});assert.equal(noSignal.trained,false);assert.deepEqual(noSignal.weights,m.initialize());
});

test('optional correction is one separate improving step and preserves the boundary',()=>{
  const graph=m.buildGraph({},'12'),raw=m.predict(graph,m.initialize()),unchanged=structuredClone(raw),r=m.refine(graph,raw);
  assert.deepEqual(raw,unchanged);assert.deepEqual(r.v[0],[1,0]);assert.ok(r.accepted);assert.ok(r.after_pu<r.before_pu);
  const models={physics:{weights:m.initialize()}};const screen=m.screen({},models,true,true);assert.ok(screen.cases[0].physics.correction);assert.deepEqual(screen.cases[0].physics.raw_v,m.predict(screen.cases[0].graph,models.physics.weights));
});

test('Python matches AC, raw inference, masked loss gradients, optimizer, and outage screening',()=>{
  const run=spawnSync('python3',['-B','-c',
    'import sys,json;sys.path.insert(0,"assets/code");import physics_informed_gnn as m;from unittest.mock import patch\ng=m.build_graph({},"24");t=m.initialize();v=m.predict(g,t);s=m.dataset(8,17,{},True)["samples"][-1]\nwith patch.object(m,"solve_ac",side_effect=AssertionError("unexpected solver")):\n m.predict(g,t);m.dataset(2,1,{"label_fraction":0},True)\nprint(json.dumps({"graph":g,"ref":m.solve_ac(g),"v":v,"loss":m.loss_gradient(s,t,.5),"fit":m.train_model({"epochs":5}),"screen":m.screen({"topology":"feeder"})},allow_nan=False))'],
    {encoding:'utf8',maxBuffer:16*1024*1024});assert.equal(run.status,0,run.stderr);const py=JSON.parse(run.stdout),graph=m.buildGraph({},'24'),theta=m.initialize();
  function compare(a,b,path='root'){if(typeof a==='number'){close(a,b,1e-8*Math.max(1,Math.abs(a)));return;}if(a&&typeof a==='object'){assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),path);for(const key of Object.keys(a))compare(a[key],b[key],path+'.'+key);}else assert.equal(a,b,path);}
  compare({graph,ref:m.solveAC(graph),v:m.predict(graph,theta),loss:m.lossGradient(m.dataset(8,17,{},true).samples.at(-1),theta,.5),fit:m.trainModel({epochs:5}),screen:m.screen({topology:'feeder'})},py);
});
