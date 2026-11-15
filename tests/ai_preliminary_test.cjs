const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const m=require('../assets/js/ai-preliminary-model.js');

test('backpropagation agrees with central finite differences for every parameter',()=>{
  for(const activation of ['tanh','sigmoid','relu','linear']) {
    const c=m.settings({hidden:3,samples:16,activation}),p=m.initialize(c),x=[-0.7,0.2,1.1],y=[0.1,0.8,-0.3];
    const g=m.gradient(x,y,p,activation),epsilon=1e-6;
    for(const key of ['w1','b1','w2','b2']) {
      for(const j of key==='b2'?[null]:[0,1,2]) {
        const a=structuredClone(p),b=structuredClone(p);
        if(j===null){a[key]+=epsilon;b[key]-=epsilon;}else{a[key][j]+=epsilon;b[key][j]-=epsilon;}
        const numeric=(m.mse(x,y,a,activation)-m.mse(x,y,b,activation))/(2*epsilon);
        assert.ok(Math.abs(numeric-(j===null?g[key]:g[key][j]))<1e-7,`${activation}/${key}/${j}`);
      }
    }
  }
});

test('the worked example is a genuine loss-reducing parameter step',()=>{
  const p={w1:[1],b1:[0],w2:[0.5],b2:0},loss=m.mse([1],[0.8],p,'tanh');
  const gradient=m.gradient([1],[0.8],p,'tanh');
  assert.ok(Math.abs(gradient.w1[0]+0.1760544711789148)<1e-12);
  p.w1[0]-=0.1*gradient.w1[0];
  assert.ok(m.mse([1],[0.8],p,'tanh')<loss);
});

test('default nonlinear training improves on the least-squares line; linear control stays affine',()=>{
  const r=m.train({}),affine=m.train({activation:'linear'});
  assert.ok(r.ok);
  assert.ok(r.validation_mse<0.01);
  assert.ok(r.validation_mse<0.1*r.linear_validation_mse);
  assert.ok(Math.abs(affine.validation_mse-affine.linear_validation_mse)<1e-10);
  assert.equal(r.parameter_count,49);
});

test('replay includes initialization and the completed final update, without parameter aliasing',()=>{
  const r=m.train({epochs:125});
  assert.equal(r.frames[0].epoch,0);assert.equal(r.frames.at(-1).epoch,125);
  assert.deepEqual(r.frames[0].params,m.initialize(m.settings({epochs:125})));
  assert.notDeepEqual(r.frames[0].params,r.params);
  assert.deepEqual(r.frames.at(-1).params,r.params);
  assert.equal(r.train_mse,m.mse(r.train.x,r.train.y,r.params,r.case.activation));
});

test('training and clean validation points remain distinct, and seeds reproduce runs',()=>{
  for(const samples of [4,16,32,64,128]) {
    const d=m.dataset(m.settings({samples,noise:0.3}));
    assert.ok(d.x.every(x=>d.vx.every(v=>Math.abs(x-v)>1e-12)));
    assert.deepEqual(d.vy,d.vx.map(x=>Math.sin(x)));
  }
  assert.deepEqual(m.train({epochs:5}),m.train({epochs:5}));
  assert.notDeepEqual(m.initialize(m.settings({seed:7})),m.initialize(m.settings({seed:19})));
});

test('divergence is explicit and never reports a complete successful run',()=>{
  const r=m.train({lr:1});
  assert.equal(r.ok,false);assert.ok(r.diverged_epoch<2500);assert.equal(r.completed_epochs,r.diverged_epoch-1);
  assert.doesNotThrow(()=>JSON.stringify(r));
  assert.equal(r.frames.at(-1).epoch,r.completed_epochs);
  for(const invalid of [{hidden:0},{samples:7},{lr:NaN},{epochs:7000},{activation:'unknown'}])assert.throws(()=>m.train(invalid));
});

test('Python and JavaScript use the same data, parameters, gradients and complete training results',()=>{
  const cases=[{}, {activation:'linear',epochs:200}, {activation:'relu',hidden:4,epochs:40,noise:0.2,seed:19,target:'sin2'}, {lr:1}];
  const run=spawnSync('python3',['-c',
    'import sys,json;sys.path.insert(0,"assets/code");import ai_preliminary as m;print(json.dumps([m.train(c) for c in json.load(sys.stdin)],allow_nan=False))'],
    {input:JSON.stringify(cases),encoding:'utf8',maxBuffer:10*1024*1024});
  assert.equal(run.status,0,run.stderr);
  const python=JSON.parse(run.stdout);
  function compare(a,b,path='result') {
    if(typeof a==='number'){assert.ok(Math.abs(a-b)<1e-7*Math.max(1,Math.abs(a)),`${path}: ${a} vs ${b}`);return;}
    if(a&&typeof a==='object'){assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());for(const key of Object.keys(a))compare(a[key],b[key],path+'.'+key);return;}
    assert.equal(a,b,path);
  }
  cases.forEach((c,i)=>{
    const js=m.train(c),py=python[i];
    if(js.ok)compare(js,py);
    else {
      // An unstable update amplifies floating-point cancellation in tiny biases.
      // Compare the failure and observable loss, not meaningless failed weights.
      assert.equal(py.ok,false);assert.equal(js.diverged_epoch,py.diverged_epoch);
      assert.equal(js.completed_epochs,py.completed_epochs);
      assert.ok(Math.abs(js.validation_mse-py.validation_mse)<1e-7*py.validation_mse);
    }
  });
});
