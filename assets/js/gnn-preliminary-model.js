/* Edge-weighted, tied-parameter MPNN; all seven parameters are trainable.
 * Physical labels come from a flat-voltage linearization, not full AC power flow. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GNNPreliminary=api;})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  const defaults={load_scale:1,bus5_kw:100,pv4_kw:50,z_scale:1,steps:3,aggregation:'mean',edge_aware:true,open12:false,open23:false,open24:false,open45:false,tie35:false};
  const initialTheta={alpha:0.5,beta:0.6,gamma:0.4,w:[0.2,0.2,-0.1],b:0};
  const copyTheta=t=>({...t,w:t.w.slice()});
  function config(input={}){
    const c={...defaults,...input};
    for(const [key,lo,hi] of [['load_scale',0,3],['bus5_kw',0,300],['pv4_kw',0,300],['z_scale',0.1,3]])if(!Number.isFinite(c[key])||c[key]<lo||c[key]>hi)throw Error('Invalid '+key);
    if(!Number.isInteger(c.steps)||c.steps<1||c.steps>4||!['sum','mean'].includes(c.aggregation))throw Error('Invalid message-passing configuration');
    for(const key of ['edge_aware','open12','open23','open24','open45','tie35'])if(typeof c[key]!=='boolean')throw Error('Expected a boolean: '+key);
    return c;
  }
  function checkTheta(t){if(!t||!Array.isArray(t.w)||t.w.length!==3||![t.alpha,t.beta,t.gamma,t.b,...t.w].every(v=>Number.isFinite(v)&&Math.abs(v)<=100))throw Error('Invalid GNN weights');return copyTheta(t);}
  function buildGraph(input={}){
    const c=config(input),p=[0,80*c.load_scale,100*c.load_scale,60*c.load_scale-c.pv4_kw,c.bus5_kw*c.load_scale].map(v=>v/1000);
    const q=[0,30*c.load_scale,40*c.load_scale,25*c.load_scale,0.4*c.bus5_kw*c.load_scale].map(v=>v/1000);
    const nodes=p.map((v,i)=>({id:i+1,p_pu:v,q_pu:q[i],reference:i===0?1:0,x:[v/0.2,q[i]/0.1,i===0?1:0]}));
    const edges=[['12',0,1,0.04,0.025,!c.open12],['23',1,2,0.06,0.035,!c.open23],['24',1,3,0.05,0.03,!c.open24],['45',3,4,0.055,0.035,!c.open45],['35',2,4,0.08,0.05,c.tie35]]
      .map(([id,from,to,r,x,active])=>({id,from,to,r:r*c.z_scale,x:x*c.z_scale,active}));
    return {nodes,edges};
  }
  function arcs(graph,edgeAware){const out=[];graph.edges.forEach(e=>{if(e.active)for(const [source,target] of [[e.from,e.to],[e.to,e.from]])out.push({edge:e.id,source,target,gate:edgeAware?1/(1+Math.hypot(e.r,e.x)/0.05):1});});return out;}
  function distances(graph,source){const d=Array(graph.nodes.length).fill(null);d[source]=0;for(let k=0;k<graph.nodes.length;k++)graph.edges.forEach(e=>{if(e.active){if(d[e.from]!==null&&(d[e.to]===null||d[e.to]>d[e.from]+1))d[e.to]=d[e.from]+1;if(d[e.to]!==null&&(d[e.from]===null||d[e.from]>d[e.to]+1))d[e.from]=d[e.to]+1;}});return d;}
  function forward(graph,options={},weights=initialTheta){
    const c=config(options),theta=checkTheta(weights),n=graph.nodes.length,links=arcs(graph,c.edge_aware),degree=Array(n).fill(0);
    links.forEach(a=>degree[a.target]++);
    const input=graph.nodes.map(v=>v.x.slice()),layers=[input],messages=[],aggregates=[];
    for(let k=0;k<c.steps;k++){
      const old=layers[k],agg=Array.from({length:n},()=>[0,0,0]);
      const msg=links.map(a=>{const value=old[a.source].map(v=>a.gate*v);for(let f=0;f<3;f++)agg[a.target][f]+=value[f];return {...a,value};});
      if(c.aggregation==='mean')agg.forEach((row,i)=>{if(degree[i])for(let f=0;f<3;f++)row[f]/=degree[i];});
      layers.push(old.map((row,i)=>row.map((v,f)=>Math.tanh(theta.alpha*v+theta.beta*agg[i][f]+theta.gamma*input[i][f]))));
      messages.push(msg);aggregates.push(agg);
    }
    const last=layers[layers.length-1],output=last.map(row=>theta.b+row.reduce((sum,v,f)=>sum+theta.w[f]*v,0));
    return {layers,messages,aggregates,degree,output,raw_voltage:output.map((v,i)=>graph.nodes[i].reference?1:1-0.05*v)};
  }
  function linearSolve(matrix,rhs){const a=matrix.map((row,i)=>[...row,rhs[i]]),n=rhs.length;for(let k=0;k<n;k++){let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;if(Math.abs(a[pivot][k])<1e-12)throw Error('Singular linear reference');[a[k],a[pivot]]=[a[pivot],a[k]];for(let i=k+1;i<n;i++){const factor=a[i][k]/a[k][k];for(let j=k;j<=n;j++)a[i][j]-=factor*a[k][j];}}const answer=Array(n).fill(0);for(let i=n-1;i>=0;i--)answer[i]=(a[i][n]-a[i].slice(i+1,n).reduce((s,v,j)=>s+v*answer[i+1+j],0))/a[i][i];return answer;}
  function reference(graph){
    const source=graph.nodes.findIndex(v=>v.reference),reachable=distances(graph,source),unsupplied=graph.nodes.filter((_,i)=>reachable[i]===null).map(v=>v.id);
    if(unsupplied.length)return {ok:false,unsupplied,voltage:null,reason:'island'};
    const pq=graph.nodes.map((_,i)=>i).filter(i=>i!==source),index=new Map(pq.map((v,i)=>[v,i])),n=pq.length;
    const g=Array.from({length:n},()=>Array(n).fill(0)),b=g.map(row=>row.slice());
    graph.edges.forEach(e=>{if(!e.active)return;const den=e.r*e.r+e.x*e.x,gr=e.r/den,bi=-e.x/den;for(const [u,v,sign] of [[e.from,e.from,1],[e.to,e.to,1],[e.from,e.to,-1],[e.to,e.from,-1]])if(index.has(u)&&index.has(v)){g[index.get(u)][index.get(v)]+=sign*gr;b[index.get(u)][index.get(v)]+=sign*bi;}});
    const mat=g.map((row,i)=>[...row,...b[i].map(v=>-v)]).concat(b.map((row,i)=>[...row,...g[i]]));
    const rhs=pq.map(i=>-graph.nodes[i].p_pu).concat(pq.map(i=>graph.nodes[i].q_pu)),dv=linearSolve(mat,rhs),voltage=Array(graph.nodes.length).fill(1);
    pq.forEach((bus,i)=>voltage[bus]=1+dv[i]);
    return {ok:true,unsupplied:[],voltage,delta_re:dv.slice(0,n),delta_im:dv.slice(n),pq};
  }
  function solve(input={}){
    const c=config(input),graph=buildGraph(c),theta=checkTheta(c.theta||initialTheta),pass=forward(graph,c,theta),ref=reference(graph);
    const adjacency=graph.nodes.map((_,i)=>graph.nodes.map((__,j)=>graph.edges.some(e=>e.active&&((e.from===i&&e.to===j)||(e.to===i&&e.from===j)))?1:0));
    return {ok:true,case:c,graph,theta,...pass,reference:ref,adjacency,edge_index:[arcs(graph,c.edge_aware).map(a=>a.source),arcs(graph,c.edge_aware).map(a=>a.target)],prediction:ref.ok?pass.raw_voltage:null,
      mae_pu:ref.ok?graph.nodes.reduce((sum,node,i)=>sum+(node.reference?0:Math.abs(pass.raw_voltage[i]-ref.voltage[i])),0)/(graph.nodes.length-1):null};
  }
  function dataset(count,seed){let s=seed>>>0;const random=()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return(s+0.5)/4294967296;};return Array.from({length:count},()=>{const c={load_scale:0.6+0.8*random(),bus5_kw:60+100*random(),pv4_kw:100*random(),z_scale:0.8+0.4*random()},graph=buildGraph(c);return {graph,target:reference(graph).voltage};});}
  function lossGradient(graph,target,options,theta){
    const pass=forward(graph,options,theta),n=graph.nodes.length,count=n-1,g={alpha:0,beta:0,gamma:0,w:[0,0,0],b:0};let loss=0;
    let dh=Array.from({length:n},()=>[0,0,0]);
    for(let i=0;i<n;i++){if(graph.nodes[i].reference)continue;const error=pass.output[i]-(1-target[i])/0.05,d=2*error/count;loss+=error*error/count;g.b+=d;for(let f=0;f<3;f++){g.w[f]+=d*pass.layers.at(-1)[i][f];dh[i][f]=d*theta.w[f];}}
    for(let k=options.steps-1;k>=0;k--){const previous=Array.from({length:n},()=>[0,0,0]),dz=dh.map((row,i)=>row.map((v,f)=>v*(1-pass.layers[k+1][i][f]**2)));for(let i=0;i<n;i++)for(let f=0;f<3;f++){g.alpha+=dz[i][f]*pass.layers[k][i][f];g.beta+=dz[i][f]*pass.aggregates[k][i][f];g.gamma+=dz[i][f]*graph.nodes[i].x[f];previous[i][f]+=theta.alpha*dz[i][f];}for(const a of pass.messages[k])for(let f=0;f<3;f++)previous[a.source][f]+=theta.beta*a.gate*dz[a.target][f]/(options.aggregation==='mean'?pass.degree[a.target]:1);dh=previous;}
    return {loss,gradient:g};
  }
  function evaluate(data,c,t){let loss=0,mae=0;for(const sample of data){const pass=forward(sample.graph,c,t);for(let i=0;i<sample.graph.nodes.length;i++)if(!sample.graph.nodes[i].reference){const e=pass.raw_voltage[i]-sample.target[i];loss+=(e/0.05)**2;mae+=Math.abs(e);}}const n=data.length*(data[0].graph.nodes.length-1);return {mse:loss/n,mae_pu:mae/n};}
  function trainModel(options={}){
    const c=config(options),epochs=options.epochs??400,lr=options.lr??0.03;
    if(!Number.isInteger(epochs)||epochs<0||epochs>1000||!Number.isFinite(lr)||lr<=0||lr>0.2)throw Error('Invalid training settings');
    const training=dataset(32,17),validation=dataset(16,83),theta=copyTheta(initialTheta),history=[];
    function record(epoch){history.push({epoch,train:evaluate(training,c,theta),validation:evaluate(validation,c,theta)});}
    record(0);
    for(let epoch=1;epoch<=epochs;epoch++){
      const g={alpha:0,beta:0,gamma:0,w:[0,0,0],b:0};
      for(const sample of training){const d=lossGradient(sample.graph,sample.target,c,theta).gradient;for(const key of ['alpha','beta','gamma','b'])g[key]+=d[key]/training.length;for(let f=0;f<3;f++)g.w[f]+=d.w[f]/training.length;}
      for(const key of ['alpha','beta','gamma','b'])theta[key]-=lr*g[key];for(let f=0;f<3;f++)theta.w[f]-=lr*g.w[f];
      checkTheta(theta);
      if(epoch%10===0||epoch===epochs)record(epoch);
    }
    return {ok:true,theta,history,training_count:32,validation_count:16,epochs,lr,config:{steps:c.steps,aggregation:c.aggregation,edge_aware:c.edge_aware},parameter_count:7};
  }
  return {defaults,initialTheta,copyTheta,config,buildGraph,arcs,distances,forward,reference,solve,dataset,lossGradient,evaluate,trainModel};
});
