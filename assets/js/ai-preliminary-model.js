/* One-hidden-layer regression, with explicit gradients and reproducible sampling.
 * The Python download uses the same PRNG, initialization, data and update order. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AIPreliminary = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const defaults = {target:'sin', activation:'tanh', hidden:16, samples:64, noise:0, lr:0.03, epochs:2500, seed:7};
  function rng(seed) {
    let state = seed >>> 0;
    const uniform = () => {state = (Math.imul(1664525, state) + 1013904223) >>> 0; return (state + 0.5) / 4294967296;};
    return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
  }
  function settings(input = {}) {
    const c = {...defaults, ...input};
    if (!['sin','sin2','cubic'].includes(c.target) || !['tanh','relu','sigmoid','linear'].includes(c.activation)) throw Error('Unknown target or activation');
    for (const [key,lo,hi] of [['hidden',1,64],['samples',4,128],['epochs',0,6000],['seed',0,4294967295]]) {
      if (!Number.isInteger(c[key]) || c[key] < lo || c[key] > hi) throw Error('Invalid ' + key);
    }
    if (c.samples % 2) throw Error('Use an even sample count so validation points stay distinct');
    for (const [key,lo,hi] of [['noise',0,0.5],['lr',0.0001,2]]) if (!Number.isFinite(c[key]) || c[key]<lo || c[key]>hi) throw Error('Invalid ' + key);
    return c;
  }
  const target = (x, name) => name === 'sin2' ? Math.sin(2*x) : name === 'cubic' ? (x/Math.PI)**3 : Math.sin(x);
  function activation(z, name) {
    if (name === 'relu') return Math.max(0,z);
    if (name === 'linear') return z;
    if (name === 'sigmoid') return z >= 0 ? 1/(1+Math.exp(-z)) : Math.exp(z)/(1+Math.exp(z));
    return Math.tanh(z);
  }
  const derivative = (z,h,name) => name === 'relu' ? (z>0?1:0) : name === 'linear' ? 1 : name === 'sigmoid' ? h*(1-h) : 1-h*h;
  const copy = p => ({w1:p.w1.slice(),b1:p.b1.slice(),w2:p.w2.slice(),b2:p.b2});
  function initialize(c) {
    const normal = rng(c.seed);
    return {w1:Array.from({length:c.hidden},()=>0.25*normal()),b1:Array(c.hidden).fill(0),w2:Array.from({length:c.hidden},()=>0.25*normal()),b2:0};
  }
  function features(x,p,name) {return p.w1.map((w,j)=>activation(w*x+p.b1[j],name));}
  function predict(x,p,name) {let y=p.b2;for(let j=0;j<p.w1.length;j++) y+=p.w2[j]*activation(p.w1[j]*x+p.b1[j],name);return y;}
  function dataset(c) {
    const normal = rng((c.seed ^ 0x9e3779b9) >>> 0);
    const x=Array.from({length:c.samples},(_,i)=>-Math.PI+2*Math.PI*i/(c.samples-1));
    const y=x.map(v=>target(v,c.target)+c.noise*normal());
    // Even training counts give odd denominators; this midpoint grid cannot overlap.
    const vx=Array.from({length:160},(_,i)=>-Math.PI+2*Math.PI*(i+0.5)/160);
    return {x,y,vx,vy:vx.map(v=>target(v,c.target))};
  }
  const mse = (x,y,p,name) => x.reduce((s,v,i)=>s+(predict(v,p,name)-y[i])**2,0)/x.length;
  function gradient(x,y,p,name) {
    const g={w1:Array(p.w1.length).fill(0),b1:Array(p.w1.length).fill(0),w2:Array(p.w1.length).fill(0),b2:0};
    for(let i=0;i<x.length;i++) {
      const h=features(x[i],p,name),output=p.b2+h.reduce((s,v,j)=>s+v*p.w2[j],0),d=2*(output-y[i])/x.length;
      g.b2+=d;
      for(let j=0;j<h.length;j++) {const dz=d*p.w2[j]*derivative(p.w1[j]*x[i]+p.b1[j],h[j],name);g.w2[j]+=d*h[j];g.w1[j]+=dz*x[i];g.b1[j]+=dz;}
    }
    return g;
  }
  function step(p,g,lr) {for(let j=0;j<p.w1.length;j++){p.w1[j]-=lr*g.w1[j];p.b1[j]-=lr*g.b1[j];p.w2[j]-=lr*g.w2[j];}p.b2-=lr*g.b2;}
  function linearFit(x,y) {
    const mx=x.reduce((s,v)=>s+v,0)/x.length,my=y.reduce((s,v)=>s+v,0)/y.length;
    const slope=x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/x.reduce((s,v)=>s+(v-mx)**2,0);
    return {slope,intercept:my-slope*mx};
  }
  function train(input) {
    const c=settings(input),d=dataset(c);let p=initialize(c),completed=0,divergedEpoch=null;
    const every=Math.max(1,Math.ceil(c.epochs/80)),frames=[];
    const record=epoch=>{const entry={epoch,train_mse:mse(d.x,d.y,p,c.activation),validation_mse:mse(d.vx,d.vy,p,c.activation),params:copy(p)};frames.push(entry);};
    record(0);
    for(let epoch=1;epoch<=c.epochs;epoch++) {
      const next=copy(p);step(next,gradient(d.x,d.y,p,c.activation),c.lr);
      const loss=mse(d.x,d.y,next,c.activation);
      if(!Number.isFinite(loss)||loss>1e12){divergedEpoch=epoch;break;}
      p=next;completed=epoch;
      if(epoch%every===0||epoch===c.epochs)record(epoch);
    }
    if(frames[frames.length-1].epoch!==completed)record(completed);
    const linear=linearFit(d.x,d.y),grid=Array.from({length:201},(_,i)=>-1.25*Math.PI+2.5*Math.PI*i/200);
    const last=frames[frames.length-1];
    return {ok:divergedEpoch===null,case:c,completed_epochs:completed,diverged_epoch:divergedEpoch,parameter_count:3*c.hidden+1,
      params:p,frames,train_mse:last.train_mse,validation_mse:last.validation_mse,linear_validation_mse:d.vx.reduce((s,x,i)=>s+(linear.slope*x+linear.intercept-d.vy[i])**2,0)/d.vx.length,
      linear,train:{x:d.x,y:d.y},grid,target:grid.map(x=>target(x,c.target)),prediction:grid.map(x=>predict(x,p,c.activation))};
  }
  return {defaults,settings,target,activation,derivative,initialize,features,predict,dataset,mse,gradient,step,linearFit,train};
});
