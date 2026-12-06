/* Balanced AC, rectangular-voltage MPNN, and differentiable power-balance loss.
 * Fixed PQ, series-only lines, one hard reference. No AC solve inside predict(). */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PhysicsInformedGNN=api;})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  const H=6,K=4,V_SCALE=0.05,S_SCALE=0.2,I_BASE=1000/(Math.sqrt(3)*0.4);
  const defaults={load_scale:1.2,bus5_kw:100,pv4_kw:50,z_scale:1,topology:'looped',rating_scale:1,vmin:0.95,vmax:1.05};
  const trainingDefaults={epochs:400,lr:0.003,lambda:1,label_fraction:0.25,noise:0.002};
  const sizes={Win:H*3,bin:H,Ws:H*H,Wn:H*H,Wskip:H*3,bh:H,We:H*2,Wo:2*H,bo:2};
  const keys=Object.keys(sizes),zeros=()=>Object.fromEntries(keys.map(key=>[key,Array(sizes[key]).fill(0)]));
  const copy=t=>Object.fromEntries(keys.map(key=>[key,t[key].slice()]));
  function random(seed){let s=seed>>>0;const uniform=()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return(s+0.5)/4294967296;};return {uniform,normal:()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform())};}
  function initialize(){const rng=random(7),t=zeros();for(const key of ['Win','Ws','Wn','Wskip','We','Wo'])t[key]=t[key].map(()=>rng.normal()*({Win:0.3,Ws:0.04,Wn:0.04,Wskip:0.08,We:0.02,Wo:0.04}[key]));for(let j=0;j<H;j++){t.Ws[j*H+j]+=0.5;t.Wn[j*H+j]+=0.3;}return t;}
  function checkWeights(t){if(!t||!keys.every(key=>Array.isArray(t[key])&&t[key].length===sizes[key]&&t[key].every(v=>Number.isFinite(v)&&Math.abs(v)<100)))throw Error('Invalid model weights');return t;}
  function config(input={}){const c={...defaults,...input};for(const [key,lo,hi] of [['load_scale',0,2.5],['bus5_kw',0,300],['pv4_kw',0,300],['z_scale',0.3,2],['rating_scale',0.3,2],['vmin',0.8,1],['vmax',1,1.2]])if(!Number.isFinite(c[key])||c[key]<lo||c[key]>hi)throw Error('Invalid '+key);if(!['looped','feeder','radial'].includes(c.topology)||c.vmin>=c.vmax)throw Error('Invalid topology or voltage bounds');return c;}
  function buildGraph(input={},outage='base'){
    const c=config(input),p=[0,.08*c.load_scale,.1*c.load_scale,.06*c.load_scale-c.pv4_kw/1000,c.bus5_kw/1000*c.load_scale],q=[0,.03*c.load_scale,.04*c.load_scale,.025*c.load_scale,.4*c.bus5_kw/1000*c.load_scale];
    const nodes=p.map((v,i)=>({id:i+1,p:v,q:q[i],ref:i===0,x:[v/.2,q[i]/.1,i===0?1:0]}));
    const edges=[['12',0,1,.04,.025,.5,true],['23',1,2,.06,.035,.22,true],['24',1,3,.05,.03,.22,true],['45',3,4,.055,.035,.18,true],['35',2,4,.08,.05,.18,c.topology!=='radial'],['13',0,2,.07,.045,.45,c.topology==='looped']].map(([id,from,to,r,x,limit,baseActive])=>({id,from,to,r:r*c.z_scale,x:x*c.z_scale,limit:limit*c.rating_scale,base_active:baseActive,active:baseActive&&id!==outage}));
    if(outage!=='base'&&!edges.some(e=>e.id===outage&&e.base_active))throw Error('Outage must be an in-service base-case line');
    const g=Array.from({length:5},()=>Array(5).fill(0)),b=g.map(row=>row.slice()),links=[],degree=Array(5).fill(0);
    edges.forEach(e=>{const den=e.r**2+e.x**2;e.g=e.r/den;e.b=-e.x/den;if(!e.active)return;for(const [i,j,sign] of [[e.from,e.from,1],[e.to,e.to,1],[e.from,e.to,-1],[e.to,e.from,-1]]){g[i][j]+=sign*e.g;b[i][j]+=sign*e.b;}for(const [source,target] of [[e.from,e.to],[e.to,e.from]]){links.push({source,target,gate:1/(1+Math.hypot(e.r,e.x)/.05),e:[e.r/.05,e.x/.05]});degree[target]++;}});
    const seen=new Set([0]);for(let k=0;k<5;k++)edges.forEach(e=>{if(e.active&&(seen.has(e.from)||seen.has(e.to))){seen.add(e.from);seen.add(e.to);}});
    return {case:c,outage,nodes,edges,g,b,links,degree,unsupplied:nodes.filter((_,i)=>!seen.has(i)).map(v=>v.id)};
  }
  function power(graph,v){const ir=Array(5).fill(0),ii=Array(5).fill(0);for(let i=0;i<5;i++)for(let j=0;j<5;j++){ir[i]+=graph.g[i][j]*v[j][0]-graph.b[i][j]*v[j][1];ii[i]+=graph.b[i][j]*v[j][0]+graph.g[i][j]*v[j][1];}return {ir,ii,p:v.map((u,i)=>u[0]*ir[i]+u[1]*ii[i]),q:v.map((u,i)=>u[1]*ir[i]-u[0]*ii[i])};}
  function residual(graph,v,withJacobian=false){
    const calc=power(graph,v),rp=graph.nodes.slice(1).map((node,k)=>calc.p[k+1]+node.p),rq=graph.nodes.slice(1).map((node,k)=>calc.q[k+1]+node.q),values=rp.concat(rq),out={rp,rq,values,max_pu:Math.max(...values.map(Math.abs)),rms_pu:Math.sqrt(values.reduce((s,x)=>s+x*x,0)/8),loss:values.reduce((s,x)=>s+(x/S_SCALE)**2,0)/8};
    if(withJacobian){const jac=Array.from({length:8},()=>Array(10).fill(0));for(let i=1;i<5;i++)for(let j=0;j<5;j++){const G=graph.g[i][j],B=graph.b[i][j],u=v[i][0],w=v[i][1],d=i===j?1:0;jac[i-1][j]=d*calc.ir[i]+u*G+w*B;jac[i-1][5+j]=d*calc.ii[i]-u*B+w*G;jac[4+i-1][j]=-d*calc.ii[i]+w*G-u*B;jac[4+i-1][5+j]=d*calc.ir[i]-w*B-u*G;}out.jacobian=jac;}
    return out;
  }
  function linearSolve(matrix,rhs){const a=matrix.map((row,i)=>[...row,rhs[i]]),n=rhs.length;for(let k=0;k<n;k++){let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;if(Math.abs(a[pivot][k])<1e-12)throw Error('Singular Jacobian');[a[k],a[pivot]]=[a[pivot],a[k]];for(let i=k+1;i<n;i++){const f=a[i][k]/a[k][k];for(let j=k;j<=n;j++)a[i][j]-=f*a[k][j];}}const answer=Array(n).fill(0);for(let i=n-1;i>=0;i--)answer[i]=(a[i][n]-a[i].slice(i+1,n).reduce((s,x,j)=>s+x*answer[i+1+j],0))/a[i][i];return answer;}
  function solveAC(graph,maxIterations=30){
    if(graph.unsupplied.length)return {ok:false,reason:'unsupplied',unsupplied:graph.unsupplied,v:null};
    let v=Array.from({length:5},()=>[1,0]);
    for(let k=0;k<=maxIterations;k++){
      const r=residual(graph,v,true);if(r.max_pu<1e-10)return {ok:true,v,residual_pu:r.max_pu,iterations:k};if(k===maxIterations)break;
      let step;try{step=linearSolve(r.jacobian.map(row=>row.slice(1,5).concat(row.slice(6,10))),r.values.map(x=>-x));}catch(_){break;}
      let accepted=false;for(let a=1;a>=1/128;a/=2){const trial=v.map((u,i)=>i?[u[0]+a*step[i-1],u[1]+a*step[4+i-1]]:[1,0]);if(trial.every(u=>Math.hypot(...u)>.1)&&residual(graph,trial).max_pu<r.max_pu){v=trial;accepted=true;break;}}if(!accepted)break;
    }
    return {ok:false,reason:'nonconvergence',unsupplied:[],v:null};
  }
  function diagnostics(graph,v){
    const vm=v.map(u=>Math.hypot(...u)),angles=v.map(u=>Math.atan2(u[1],u[0])*180/Math.PI),branches=graph.edges.map(e=>{if(!e.active)return {id:e.id,active:false,current_pu:0,current_a:0,loading_pct:0,loss_pu:0};const dr=v[e.from][0]-v[e.to][0],di=v[e.from][1]-v[e.to][1],ir=e.g*dr-e.b*di,ii=e.b*dr+e.g*di,current=Math.hypot(ir,ii);return {id:e.id,active:true,current_pu:current,current_a:current*I_BASE,loading_pct:current/e.limit*100,loss_pu:e.r*current*current};});
    const violations=[];vm.forEach((value,i)=>{if(value<graph.case.vmin-1e-9||value>graph.case.vmax+1e-9)violations.push({kind:'voltage',id:i+1});});branches.forEach(e=>{if(e.active&&e.loading_pct>100+1e-7)violations.push({kind:'current',id:e.id});});
    return {v,vm,angles,branches,min_v:Math.min(...vm),max_loading:Math.max(...branches.map(e=>e.loading_pct)),residual:residual(graph,v),violations,status:violations.length?'unsafe':'safe'};
  }
  function refine(graph,input){
    const v=input.map(u=>u.slice()),r=residual(graph,v,true),before=r.max_pu;
    if(before<1e-10)return {v,accepted:true,before_pu:before,after_pu:before};
    let step;try{step=linearSolve(r.jacobian.map(row=>row.slice(1,5).concat(row.slice(6,10))),r.values.map(x=>-x));}catch(_){return {v,accepted:false,before_pu:before,after_pu:before};}
    for(let a=1;a>=1/128;a/=2){const trial=v.map((u,i)=>i?[u[0]+a*step[i-1],u[1]+a*step[4+i-1]]:[1,0]),after=residual(graph,trial).max_pu;if(trial.every(u=>Math.hypot(...u)>.1)&&after<before)return {v:trial,accepted:true,before_pu:before,after_pu:after};}
    return {v,accepted:false,before_pu:before,after_pu:before};
  }
  function predict(graph,t,cache=false){
    checkWeights(t);const input=graph.nodes.map(v=>v.x),layers=[input.map(row=>Array.from({length:H},(_,a)=>Math.tanh(t.bin[a]+row.reduce((s,x,f)=>s+t.Win[a*3+f]*x,0))))],aggregates=[];
    for(let k=0;k<K;k++){const old=layers[k],agg=Array.from({length:5},()=>Array(H).fill(0));for(const edge of graph.links)for(let a=0;a<H;a++)agg[edge.target][a]+=(edge.gate*old[edge.source][a]+t.We[a*2]*edge.e[0]+t.We[a*2+1]*edge.e[1])/graph.degree[edge.target];aggregates.push(agg);layers.push(old.map((row,i)=>Array.from({length:H},(_,a)=>{let z=t.bh[a];for(let f=0;f<H;f++)z+=t.Ws[a*H+f]*row[f]+t.Wn[a*H+f]*agg[i][f];for(let f=0;f<3;f++)z+=t.Wskip[a*3+f]*input[i][f];return Math.tanh(z);})));}
    const v=layers[K].map((row,i)=>i?[1+V_SCALE*(t.bo[0]+row.reduce((s,x,f)=>s+t.Wo[f]*x,0)),V_SCALE*(t.bo[1]+row.reduce((s,x,f)=>s+t.Wo[H+f]*x,0))]:[1,0]);
    return cache?{v,layers,aggregates}:v;
  }
  function objective(graph,v,observed=null,lambda=1,withGradient=false){
    const r=residual(graph,v,withGradient&&lambda!==0),dv=Array.from({length:5},()=>[0,0]);let data=0;
    if(observed)for(let i=1;i<5;i++)for(let f=0;f<2;f++){const e=(v[i][f]-observed[i][f])/V_SCALE;data+=e*e/8;if(withGradient)dv[i][f]+=(v[i][f]-observed[i][f])/(4*V_SCALE*V_SCALE);}
    if(withGradient&&lambda)for(let i=0;i<8;i++){const coefficient=lambda*r.values[i]/(4*S_SCALE*S_SCALE);for(let j=1;j<5;j++){dv[j][0]+=coefficient*r.jacobian[i][j];dv[j][1]+=coefficient*r.jacobian[i][5+j];}}
    return {data,physics:r.loss,total:data+lambda*r.loss,gradient:dv,residual:r};
  }
  function backward(graph,t,pass,dv){
    const grad=zeros();let dh=Array.from({length:5},()=>Array(H).fill(0));
    for(let i=1;i<5;i++)for(let f=0;f<2;f++){const d=V_SCALE*dv[i][f];grad.bo[f]+=d;for(let a=0;a<H;a++){grad.Wo[f*H+a]+=d*pass.layers[K][i][a];dh[i][a]+=d*t.Wo[f*H+a];}}
    for(let k=K-1;k>=0;k--){const prev=Array.from({length:5},()=>Array(H).fill(0)),da=prev.map(row=>row.slice());for(let i=0;i<5;i++)for(let a=0;a<H;a++){const d=dh[i][a]*(1-pass.layers[k+1][i][a]**2);grad.bh[a]+=d;for(let f=0;f<H;f++){grad.Ws[a*H+f]+=d*pass.layers[k][i][f];grad.Wn[a*H+f]+=d*pass.aggregates[k][i][f];prev[i][f]+=d*t.Ws[a*H+f];da[i][f]+=d*t.Wn[a*H+f];}for(let f=0;f<3;f++)grad.Wskip[a*3+f]+=d*graph.nodes[i].x[f];}for(const edge of graph.links)for(let a=0;a<H;a++){const d=da[edge.target][a]/graph.degree[edge.target];prev[edge.source][a]+=edge.gate*d;grad.We[a*2]+=d*edge.e[0];grad.We[a*2+1]+=d*edge.e[1];}dh=prev;}
    for(let i=0;i<5;i++)for(let a=0;a<H;a++){const d=dh[i][a]*(1-pass.layers[0][i][a]**2);grad.bin[a]+=d;for(let f=0;f<3;f++)grad.Win[a*3+f]+=d*graph.nodes[i].x[f];}
    return grad;
  }
  function lossGradient(sample,t,lambda=1,dataWeight=1){const pass=predict(sample.graph,t,true),loss=objective(sample.graph,pass.v,sample.observed,0,true),phys=objective(sample.graph,pass.v,null,lambda,true);const dv=loss.gradient.map((row,i)=>row.map((v,f)=>dataWeight*v+phys.gradient[i][f]));return {data:loss.data,physics:phys.physics,loss:dataWeight*loss.data+lambda*phys.physics,gradient:backward(sample.graph,t,pass,dv)};}
  function dataset(groups,seed,options={},training=false){
    const c={...trainingDefaults,...options},rng=random(seed),noiseRng=random(seed ^ 0x9e3779b9),samples=[],labeledGroups=Math.round(groups*c.label_fraction);let failed=0;
    for(let group=0;group<groups;group++){
      const operating={load_scale:.6+.9*rng.uniform(),bus5_kw:60+100*rng.uniform(),pv4_kw:100*rng.uniform(),z_scale:.8+.4*rng.uniform()},base=buildGraph(operating),outages=['base',...base.edges.filter(e=>e.base_active).map(e=>e.id)];
      for(const outage of outages){const graph=buildGraph(operating,outage),labeled=!training||group<labeledGroups,truth=labeled?solveAC(graph):null;if(truth&&!truth.ok){failed++;continue;}const observed=labeled?truth.v.map((u,i)=>u.map(v=>i&&training?v+c.noise*noiseRng.normal():v)):null;samples.push({group,graph,truth:truth?truth.v:null,observed});}
    }
    return {samples,groups,labeled_groups:training?labeledGroups:groups,failed};
  }
  function evaluate(data,t){let mae=0,physics=0,unsafe=0,falseSafe=0,correct=0;for(const sample of data.samples){const pred=predict(sample.graph,t),ref=diagnostics(sample.graph,sample.truth),out=diagnostics(sample.graph,pred);for(let i=1;i<5;i++)mae+=Math.abs(out.vm[i]-ref.vm[i]);physics+=out.residual.loss;if(ref.status==='unsafe'){unsafe++;if(out.status==='safe')falseSafe++;}if(ref.status===out.status)correct++;}const n=data.samples.length;return {voltage_mae_pu:mae/(4*n),physics_mse:physics/n,residual_rms_pu:S_SCALE*Math.sqrt(physics/n),false_safe:falseSafe,unsafe,correct,cases:n};}
  function trainModel(options={},progress){
    const c={...trainingDefaults,...options};if(!Number.isInteger(c.epochs)||c.epochs<0||c.epochs>1200||!Number.isFinite(c.lr)||c.lr<=0||c.lr>.02||![0,.25,.5,1].includes(c.label_fraction)||!Number.isFinite(c.lambda)||c.lambda<0||c.lambda>10||!Number.isFinite(c.noise)||c.noise<0||c.noise>.01)throw Error('Invalid training settings');
    const training=dataset(8,17,c,true),validation=dataset(3,83,c,false),n=training.samples.length,nlabel=training.samples.filter(s=>s.observed).length,t=initialize(),moment=zeros(),variance=zeros(),history=[];
    const record=epoch=>{let data=0,physics=0;for(const sample of training.samples){const loss=objective(sample.graph,predict(sample.graph,t),sample.observed,c.lambda);if(sample.observed)data+=loss.data/(nlabel||1);physics+=loss.physics/n;}history.push({epoch,data,physics,total:data+c.lambda*physics,validation:evaluate(validation,t)});};record(0);
    for(let epoch=1;epoch<=c.epochs;epoch++){const grad=zeros();for(const sample of training.samples){if(c.lambda===0&&!sample.observed)continue;const out=lossGradient(sample,t,c.lambda,nlabel?n/nlabel:0);for(const key of keys)for(let j=0;j<sizes[key];j++)grad[key][j]+=out.gradient[key][j]/n;}const norm=Math.sqrt(keys.reduce((sum,key)=>sum+grad[key].reduce((s,x)=>s+x*x,0),0)),clip=Math.min(1,10/(norm||1));for(const key of keys)for(let j=0;j<sizes[key];j++){const g=grad[key][j]*clip;moment[key][j]=.9*moment[key][j]+.1*g;variance[key][j]=.999*variance[key][j]+.001*g*g;t[key][j]-=c.lr*(moment[key][j]/(1-.9**epoch))/(Math.sqrt(variance[key][j]/(1-.999**epoch))+1e-8);}checkWeights(t);if(epoch%20===0||epoch===c.epochs){record(epoch);if(progress)progress(epoch,c.epochs);}}
    return {ok:true,weights:t,config:c,history,validation:evaluate(validation,t),training_cases:n,labeled_cases:nlabel,training_groups:8,validation_groups:3,failed_labels:training.failed+validation.failed,parameter_count:Object.values(sizes).reduce((s,n)=>s+n,0),trained:c.epochs>0&&(c.lambda>0||nlabel>0)};
  }
  function screen(input={},models=null,includeReference=true,correctPhysics=false){
    const c=config(input),base=buildGraph(c),outages=['base',...base.edges.filter(e=>e.base_active).map(e=>e.id)],cases=[];
    for(const outage of outages){const graph=buildGraph(c,outage),row={outage,unsupplied:graph.unsupplied,graph};if(graph.unsupplied.length){row.reference={status:'unsafe',reason:'unsupplied'};row.data={status:'unsafe',reason:'unsupplied'};row.physics={status:'unsafe',reason:'unsupplied'};}else{const ref=includeReference?solveAC(graph):null;row.reference=ref?(ref.ok?diagnostics(graph,ref.v):{status:'unknown',reason:ref.reason}):null;for(const kind of ['data','physics']){if(!models?.[kind]||models[kind].trained===false){row[kind]={status:'unknown',reason:'untrained'};continue;}const raw=predict(graph,models[kind].weights||models[kind]);if(kind==='physics'&&correctPhysics){const correction=refine(graph,raw);row[kind]={...diagnostics(graph,correction.v),raw_v:raw,correction};}else row[kind]=diagnostics(graph,raw);}}cases.push(row);}
    const summarize=kind=>cases.some(row=>row[kind]?.status==='unsafe')?'unsafe':cases.some(row=>!row[kind]||row[kind].status==='unknown')?'unknown':'safe';
    return {ok:true,case:c,cases,summary:{reference:summarize('reference'),data:summarize('data'),physics:summarize('physics')}};
  }
  return {defaults,trainingDefaults,H,K,V_SCALE,S_SCALE,I_BASE,sizes,keys,zeros,copy,random,initialize,config,buildGraph,power,residual,linearSolve,solveAC,diagnostics,refine,predict,objective,backward,lossGradient,dataset,evaluate,trainModel,screen};
});
