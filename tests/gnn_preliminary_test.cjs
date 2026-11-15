const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const m=require('../assets/js/gnn-preliminary-model.js');
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);

test('five physical lines become only active bidirectional arcs; inputs exclude voltage labels',()=>{
  const r=m.solve({});assert.equal(r.graph.nodes.length,5);assert.equal(r.graph.edges.length,5);
  assert.equal(r.edge_index[0].length,8);
  [0.4,0.3,0].forEach((v,i)=>close(r.graph.nodes[1].x[i],v));assert.deepEqual(r.graph.nodes[0].x,[0,0,1]);
  assert.equal(m.solve({tie35:true}).edge_index[0].length,10);
  const tripped=m.solve({open23:true});assert.equal(tripped.edge_index[0].length,6);
  assert.ok(tripped.messages[0].every(a=>a.edge!=='23'));
  assert.equal(tripped.reference.ok,false);assert.deepEqual(tripped.reference.unsupplied,[3]);assert.equal(tripped.prediction,null);assert.equal(tripped.mae_pu,null);
});

test('aggregate, empty neighborhoods, and self features match the displayed formulas',()=>{
  const mean=m.solve({steps:1}),sum=m.solve({steps:1,aggregation:'sum'}),i=1;
  for(let f=0;f<3;f++){
    close(sum.aggregates[0][i][f],3*mean.aggregates[0][i][f]);
    close(mean.layers[1][i][f],Math.tanh(0.5*mean.layers[0][i][f]+0.6*mean.aggregates[0][i][f]+0.4*mean.layers[0][i][f]));
  }
  const isolated=m.solve({open23:true,steps:1});assert.equal(isolated.degree[2],0);assert.deepEqual(isolated.aggregates[0][2],[0,0,0]);
  close(isolated.layers[1][2][0],Math.tanh(0.9*isolated.layers[0][2][0]));
});

test('synchronous locality blocks a bus-5 perturbation until three hops reach bus 1',()=>{
  const a=m.solve({steps:4}),b=m.solve({steps:4,bus5_kw:180});
  for(let k=0;k<=2;k++)assert.deepEqual(a.layers[k][0],b.layers[k][0]);
  assert.ok(Math.abs(a.layers[3][0][0]-b.layers[3][0][0])>1e-5);
  assert.deepEqual(m.distances(a.graph,0),[0,1,2,2,3]);
});

test('line features influence embeddings only when the impedance gate is enabled',()=>{
  const base=m.solve({}),changed=m.solve({z_scale:2});assert.notDeepEqual(base.layers,changed.layers);
  assert.deepEqual(m.solve({edge_aware:false}).layers,m.solve({edge_aware:false,z_scale:2}).layers);
  assert.notDeepEqual(base.reference.voltage,changed.reference.voltage);
});

test('node relabeling is equivariant, and global mean is invariant',()=>{
  const c=m.config({tie35:true}),graph=m.buildGraph(c),order=[4,1,0,3,2],inverse=new Map(order.map((old,i)=>[old,i]));
  const permuted={nodes:order.map(i=>structuredClone(graph.nodes[i])),edges:graph.edges.map(e=>({...e,from:inverse.get(e.from),to:inverse.get(e.to)}))};
  const a=m.forward(graph,c),b=m.forward(permuted,c),va=m.reference(graph).voltage,vb=m.reference(permuted).voltage;
  for(let k=0;k<a.layers.length;k++)for(let i=0;i<5;i++)for(let f=0;f<3;f++)close(b.layers[k][i][f],a.layers[k][order[i]][f]);
  for(let i=0;i<5;i++){close(b.output[i],a.output[order[i]]);close(vb[i],va[order[i]]);}
  close(a.output.reduce((s,v)=>s+v,0)/5,b.output.reduce((s,v)=>s+v,0)/5);
});

test('linear reference matches radial branch drops and connected outage restoration',()=>{
  const r=m.solve({});const expected=[1,0.985025,0.977625,0.977575,0.970675];expected.forEach((v,i)=>close(r.reference.voltage[i],v));
  m.solve({load_scale:0,pv4_kw:0}).reference.voltage.forEach(v=>close(v,1));
  assert.equal(m.solve({open24:true}).reference.ok,false);
  assert.equal(m.solve({open24:true,tie35:true}).reference.ok,true);
});

test('backpropagation through all tied layers agrees with finite differences for all seven parameters',()=>{
  const graph=m.buildGraph({}),target=m.reference(graph).voltage,eps=1e-6;
  for(const steps of [1,3])for(const aggregation of ['mean','sum']){
    const c=m.config({steps,aggregation}),theta=m.copyTheta(m.initialTheta),g=m.lossGradient(graph,target,c,theta).gradient;
    for(const key of ['alpha','beta','gamma','w','b'])for(const j of key==='w'?[0,1,2]:[null]){
      const plus=m.copyTheta(theta),minus=m.copyTheta(theta);
      if(j===null){plus[key]+=eps;minus[key]-=eps;}else{plus[key][j]+=eps;minus[key][j]-=eps;}
      const numerical=(m.lossGradient(graph,target,c,plus).loss-m.lossGradient(graph,target,c,minus).loss)/(2*eps);
      close(numerical,j===null?g[key]:g[key][j],1e-7);
    }
  }
});

test('all seven parameters train, validation improves, and train/validation scenarios are distinct',()=>{
  const fit=m.trainModel({});const first=fit.history[0],last=fit.history.at(-1);
  assert.equal(fit.parameter_count,7);assert.ok(last.validation.mae_pu<0.5*first.validation.mae_pu);
  for(const key of ['alpha','beta','gamma','b'])assert.notEqual(fit.theta[key],m.initialTheta[key]);
  for(let i=0;i<3;i++)assert.notEqual(fit.theta.w[i],m.initialTheta.w[i]);
  const training=new Set(m.dataset(32,17).map(s=>JSON.stringify(s.graph)));
  assert.ok(m.dataset(16,83).every(s=>!training.has(JSON.stringify(s.graph))));
  assert.equal(last.epoch,400);
});

test('Python matches graph encoding, message passing, physical reference, and end-to-end training',()=>{
  const cases=[{}, {steps:4,tie35:true,pv4_kw:160}, {open24:true,aggregation:'sum'}, {z_scale:2,edge_aware:false}];
  const run=spawnSync('python3',['-c','import sys,json;sys.path.insert(0,"assets/code");import gnn_preliminary as m;cases=json.load(sys.stdin);print(json.dumps({"solves":[m.solve(c) for c in cases],"fit":m.train_model({"epochs":100})},allow_nan=False))'],{input:JSON.stringify(cases),encoding:'utf8',maxBuffer:10*1024*1024});
  assert.equal(run.status,0,run.stderr);const py=JSON.parse(run.stdout);
  function compare(a,b,path='result'){if(typeof a==='number'){close(a,b,1e-9);return;}if(a&&typeof a==='object'){assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),path);for(const key of Object.keys(a))compare(a[key],b[key],path+'.'+key);}else assert.equal(a,b,path);}
  cases.forEach((c,i)=>compare(m.solve(c),py.solves[i]));compare(m.trainModel({epochs:100}),py.fit);
});

test('invalid settings and weights are rejected',()=>{
  for(const c of [{steps:0},{aggregation:'max'},{load_scale:NaN},{z_scale:0},{tie35:'false'},{theta:{...m.initialTheta,w:[1]}}])assert.throws(()=>m.solve(c));
});
