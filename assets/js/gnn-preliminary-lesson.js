(function(){
  'use strict';
  const root=document.getElementById('gnn-lab'),m=window.GNNPreliminary;
  if(!root||!m)return;
  const zh=root.dataset.lang==='zh',learning=document.getElementById('gnn-learning'),code=document.getElementById('gnn-code'),ns='http://www.w3.org/2000/svg';
  const palette=['#187568','#7950a0','#b76819'];
  let state={...m.defaults},manual=m.copyTheta(m.initialTheta),fit=null,result,focus=1,layer=1,runner,worker=null,runId=0;
  const find=s=>root.querySelector(s),learn=s=>learning.querySelector(s),f=(v,d=3)=>Number.isFinite(v)?(Math.abs(v)<1e-10?0:v).toFixed(d):'—',vector=row=>'['+row.map(v=>f(v)).join(', ')+']';
  function el(parent,tag,attrs={},value){const n=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(value!==undefined)n.textContent=value;parent.appendChild(n);return n;}
  function text(svg,x,y,value,anchor='middle',color){return el(svg,'text',{x,y,'text-anchor':anchor,...(color?{style:'fill:'+color}:{})},value);}
  function canvas(svg,height){const width=svg.getBoundingClientRect().width;if(!width)return 0;svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('height',height);el(svg,'title',{},svg.getAttribute('aria-label')||'');return width;}
  function table(body,rows,highlight=-1){body.replaceChildren();rows.forEach((values,i)=>{const tr=document.createElement('tr');if(i===highlight)tr.dataset.focus='true';values.forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.appendChild(td);});body.appendChild(tr);});}
  function activeTheta(){return find('#gnn-mode').value==='trained'&&fit?m.copyTheta(fit.theta):m.copyTheta(manual);}
  function snapshot(){return {...state,theta:activeTheta(),trained:find('#gnn-mode').value==='trained'&&!!fit};}
  function drawEmbeddings(svg,values,ids){
    const w=canvas(svg,250);if(!w)return;
    const left=42,right=w-12,top=24,bottom=207,limit=Math.max(1,...values.flat().map(Math.abs))*1.1,y=v=>bottom-(v+limit)/(2*limit)*(bottom-top),slot=(right-left)/values.length;
    for(const value of [-limit,0,limit]){el(svg,'line',{x1:left,x2:right,y1:y(value),y2:y(value),stroke:'#dce3e8'});text(svg,left-7,y(value)+4,f(value,1),'end');}
    values.forEach((row,i)=>{row.forEach((v,ch)=>el(svg,'rect',{x:left+slot*(i+0.18+ch*.22),y:Math.min(y(v),y(0)),width:slot*.18,height:Math.max(0.8,Math.abs(y(v)-y(0))),fill:palette[ch]}));text(svg,left+slot*(i+.5),230,String(ids[i]));});
    text(svg,right,248,zh?'节点':'Bus','end');
  }
  function drawNetwork(){
    const svg=find('.gnn-network'),w=canvas(svg,320);if(!w)return;
    const points=[[w*.1,150],[w*.35,150],[w*.64,62],[w*.64,238],[w*.9,150]],distance=m.distances(result.graph,focus),field=distance.map(d=>d!==null&&d<=layer);
    const defs=el(svg,'defs'),marker=el(defs,'marker',{id:'gnn-message-arrow',viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:6,markerHeight:6,orient:'auto'});el(marker,'path',{d:'M0 0L10 5L0 10Z',fill:'#b76819'});
    text(svg,8,18,(zh?'层 ':'Layer ')+layer+' · '+(zh?'通道 1':'channel 1'),'start');
    for(const edge of result.graph.edges){const a=points[edge.from],b=points[edge.to];el(svg,'line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:edge.active?'#729b91':'#c5cdd3','stroke-width':edge.active?3:2,'stroke-dasharray':edge.active?'none':'6 5'});text(svg,(a[0]+b[0])/2,(a[1]+b[1])/2-10,edge.id[0]+'–'+edge.id[1]);
      if(layer>0&&edge.active&&(edge.from===focus||edge.to===focus)){const source=edge.from===focus?edge.to:edge.from,p=points[source],q=points[focus],length=Math.hypot(q[0]-p[0],q[1]-p[1]),dx=(q[0]-p[0])/length,dy=(q[1]-p[1])/length;el(svg,'line',{x1:p[0]+24*dx,y1:p[1]+24*dy,x2:q[0]-26*dx,y2:q[1]-26*dy,stroke:'#b76819','stroke-width':3,'marker-end':'url(#gnn-message-arrow)'});}
    }
    points.forEach(([x,y],i)=>{
      const group=el(svg,'g',{class:'gnn-node',role:'button',tabindex:0,'data-node':i,'aria-label':(zh?'查看节点 ':'Inspect bus ')+(i+1),'aria-pressed':i===focus?'true':'false'});
      el(group,'rect',{x:x-34,y:y-32,width:68,height:108,fill:'transparent'});
      if(field[i])el(group,'circle',{cx:x,cy:y,r:29,fill:'none',stroke:'#91b7a9','stroke-width':2,'stroke-dasharray':'3 3'});
      el(group,'circle',{cx:x,cy:y,r:21,fill:i===focus?'#fff0d9':i===0?'#e6edf9':'#edf5f2',stroke:i===focus?'#b76819':'#517c73','stroke-width':2});text(group,x,y+5,String(i+1));
      text(group,x,y+46,f(result.layers[layer][i][0],2));
      text(group,x,y+64,i===0?(zh?'参考源':'Reference'):i===3?'PV':(zh?'负荷':'Load'));
      const select=()=>{focus=i;find('#gnn-focus').value=String(i+1);render();};
      group.addEventListener('click',select);group.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select();find(`[data-node="${i}"]`).focus();}});
    });
  }
  function drawTrace(svg,series,options={}){
    const w=canvas(svg,255);if(!w)return;
    if(!series.length){text(svg,w/2,115,options.empty||(zh?'训练后显示曲线':'Train to display curves'));return;}
    const left=48,right=w-15,top=24,bottom=207,xs=series.flatMap(s=>s.x),ys=series.flatMap(s=>s.y),xmin=Math.min(...xs),xmax=Math.max(...xs);
    let lo=options.voltage?Math.min(.94,...ys)-.005:Math.floor(Math.min(...ys))-.15,hi=options.voltage?Math.max(1.01,...ys)+.005:Math.ceil(Math.max(...ys))+.15;
    if(hi-lo<1e-8){lo-=.5;hi+=.5;}
    const x=v=>left+(v-xmin)/(xmax-xmin||1)*(right-left),y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
    for(let k=0;k<=4;k++){const v=lo+(hi-lo)*k/4,xx=xmin+(xmax-xmin)*k/4;el(svg,'line',{x1:left,x2:right,y1:y(v),y2:y(v),stroke:'#dce3e8'});text(svg,left-6,y(v)+4,f(v,options.voltage?3:1),'end');text(svg,x(xx),230,String(Math.round(xx)));}
    series.forEach(s=>{el(svg,'polyline',{points:s.x.map((v,i)=>`${x(v)},${y(s.y[i])}`).join(' '),fill:'none',stroke:s.color,'stroke-width':2,'stroke-dasharray':s.dash||'none'});if(options.voltage)s.x.forEach((v,i)=>el(svg,'circle',{cx:x(v),cy:y(s.y[i]),r:3.5,fill:s.color}));});
    text(svg,right,251,options.voltage?(zh?'节点':'Bus'):'epoch','end');
  }
  function renderLearning(){
    const ref=result.reference,learned=find('#gnn-mode').value==='trained';
    learn('[data-current-mae]').textContent=ref.ok?f(result.mae_pu,5):'—';
    if(ref.ok){const x=[1,2,3,4,5];drawTrace(learn('[data-voltage-chart]'),[{x,y:ref.voltage,color:'#303b44',dash:'5 4'},{x,y:result.prediction,color:palette[0]}],{voltage:true});}
    else drawTrace(learn('[data-voltage-chart]'),[],{empty:zh?'失供：暂停电压比较':'Unsupplied buses: voltage comparison paused'});
    table(learn('[data-prediction-rows]'),result.graph.nodes.map((node,i)=>[node.id,ref.ok?f(ref.voltage[i],5):'—',ref.ok?f(result.prediction[i],5):'—',ref.ok?f(Math.abs(ref.voltage[i]-result.prediction[i]),5):'—']));
    learn('[data-prediction-note]').textContent=(learned?(zh?'使用训练所得权重。':'Using learned weights. '):(zh?'当前是未训练的手动读出，仅用于观察计算。':'This is an untrained manual readout, for inspecting computation. '))+(zh?'参考是平坦电压附近的一阶近似；节点编号不是一条地理路径。':'The reference is a first-order model around flat voltage; bus numbering is not a geographic path.');
    learn('[data-active-weights]').textContent=JSON.stringify(result.theta,null,2);
    if(fit){const last=fit.history.at(-1);learn('[data-validation-mae]').textContent=f(last.validation.mae_pu,5);drawTrace(learn('[data-training-chart]'),[{x:fit.history.map(v=>v.epoch),y:fit.history.map(v=>Math.log10(Math.max(1e-12,v.train.mse))),color:palette[0]},{x:fit.history.map(v=>v.epoch),y:fit.history.map(v=>Math.log10(Math.max(1e-12,v.validation.mse))),color:palette[1]}]);}
    else{learn('[data-validation-mae]').textContent='—';drawTrace(learn('[data-training-chart]'),[]);}
  }
  function render(){
    result=m.solve(snapshot());root.dataset.result=JSON.stringify(result);layer=Math.min(layer,state.steps);
    find('#gnn-layer').max=state.steps;find('#gnn-layer').value=layer;find('[data-layer-value]').textContent=layer;find('[data-layer-max]').textContent=state.steps;
    find('[data-layer-back]').disabled=layer===0;find('[data-layer-next]').disabled=layer===state.steps;
    find('[data-graph-status]').dataset.state=result.reference.ok?'ready':'warning';
    find('[data-graph-status]').textContent=result.reference.ok?(zh?`5 个节点，${result.edge_index[0].length} 条计算弧；节点 ${focus+1} 在当前层可覆盖 ${m.distances(result.graph,focus).filter(d=>d!==null&&d<=layer).length} 个节点。`:`5 nodes, ${result.edge_index[0].length} directed message arcs; bus ${focus+1} can cover ${m.distances(result.graph,focus).filter(d=>d!==null&&d<=layer).length} nodes at this layer.`):(zh?`节点 ${result.reference.unsupplied.join(', ')} 与参考源断开。消息仍可计算，电压比较暂停；固定 PQ 光伏不自动维持孤岛。`:`Buses ${result.reference.unsupplied.join(', ')} are disconnected from the source. Messages still compute, but voltage comparison pauses; fixed-PQ solar does not sustain the island.`);
    drawNetwork();drawEmbeddings(find('[data-embedding-chart]'),result.layers[layer],[1,2,3,4,5]);
    const incoming=layer?result.messages[layer-1].filter(a=>a.target===focus):[];
    table(find('[data-message-rows]'),incoming.map(a=>[`${a.source+1} → ${a.target+1}`,f(a.gate,4),...a.value.map(v=>f(v,4))]));
    find('[data-message-note]').textContent=layer?(zh?`${incoming.length} 条入边，使用 ${state.aggregation} 聚合。空邻域聚合定义为零；自身信息由 α 与 γ 通道保留。`:`${incoming.length} incoming edges, aggregated with ${state.aggregation}. An empty neighborhood gives zero; α and γ retain self information.`):(zh?'第 0 层只有输入特征，还没有消息。':'Layer 0 contains only input features; no messages have been computed.');
    const theta=result.theta,raw=result.layers[0][focus];
    find('[data-update-readout]').textContent=layer?`h${layer-1} = ${vector(result.layers[layer-1][focus])}\naggregate = ${vector(result.aggregates[layer-1][focus])}\nx = ${vector(raw)}\nα = ${f(theta.alpha)}; β = ${f(theta.beta)}; γ = ${f(theta.gamma)}\nh${layer} = tanh(α h${layer-1} + β aggregate + γ x)\n   = ${vector(result.layers[layer][focus])}`:`h0 = x = ${vector(raw)}\n`+(zh?'三通道：P / 0.2 pu，Q / 0.1 pu，参考标记。':'Channels: P / 0.2 pu, Q / 0.1 pu, reference flag.');
    table(find('[data-node-rows]'),result.graph.nodes.map(v=>[v.id,f(v.p_pu,4),f(v.q_pu,4),v.reference,...v.x.map(x=>f(x,3))]),focus);
    table(find('[data-edge-rows]'),result.graph.edges.map(e=>[e.id[0]+'–'+e.id[1],f(e.r,4),f(e.x,4),e.active?1:0,e.active?f(state.edge_aware?1/(1+Math.hypot(e.r,e.x)/.05):1,4):'—']));
    table(find('[data-adjacency-rows]'),result.adjacency.map((row,i)=>[i+1,...row]),focus);
    find('[data-edge-index]').textContent=`source = [${result.edge_index[0].join(', ')}]\ntarget = [${result.edge_index[1].join(', ')}]\nshape = [2, ${result.edge_index[0].length}]`;
    code.querySelector('[data-case-preview]').textContent=JSON.stringify(snapshot(),null,2);
    findAll('[data-coefficient]').forEach(input=>{input.disabled=find('#gnn-mode').value==='trained';const value=input.disabled?theta[input.dataset.coefficient]:manual[input.dataset.coefficient];input.value=value;find(`[data-coefficient-value="${input.dataset.coefficient}"]`).textContent=f(value,2);});
    renderLearning();
  }
  function findAll(s){return [...root.querySelectorAll(s)];}
  function stopTraining(message){runId++;if(worker)worker.terminate();worker=null;learn('[data-train]').disabled=false;learn('[data-training-stop]').disabled=true;if(message){learn('[data-training-status]').textContent=message;learn('[data-training-status]').dataset.state='warning';}}
  function invalidateFit(){stopTraining();fit=null;delete learning.dataset.training;find('#gnn-mode').value='manual';find('#gnn-mode option[value="trained"]').disabled=true;learn('[data-training-status]').textContent=zh?'模型设置已改变，请重新训练；当前使用手动权重。':'Model configuration changed. Train again; current weights are manual.';learn('[data-training-status]').dataset.state='ready';}
  findAll('[data-setting]').forEach(input=>input.addEventListener('input',()=>{
    const key=input.dataset.setting;state[key]=input.type==='checkbox'?input.checked:['aggregation'].includes(key)?input.value:Number(input.value);
    if(['steps','aggregation','edge_aware'].includes(key))invalidateFit();
    const out=find(`[data-value="${key}"]`);if(out)out.textContent=f(state[key],['load_scale','z_scale'].includes(key)?2:0);
    render();if(runner)runner.markStale();
  }));
  findAll('[data-coefficient]').forEach(input=>input.addEventListener('input',()=>{manual[input.dataset.coefficient]=Number(input.value);render();if(runner)runner.markStale();}));
  find('#gnn-focus').addEventListener('change',event=>{focus=Number(event.target.value)-1;render();});
  find('#gnn-layer').addEventListener('input',event=>{layer=Number(event.target.value);render();});
  find('[data-layer-back]').addEventListener('click',()=>{layer=Math.max(0,layer-1);render();});find('[data-layer-next]').addEventListener('click',()=>{layer=Math.min(state.steps,layer+1);render();});
  find('#gnn-mode').addEventListener('change',()=>{render();if(runner)runner.markStale();});
  find('[data-graph-reset]').addEventListener('click',()=>{state={...m.defaults};manual=m.copyTheta(m.initialTheta);layer=1;focus=1;invalidateFit();find('#gnn-focus').value='2';findAll('[data-setting]').forEach(input=>{const v=state[input.dataset.setting];if(input.type==='checkbox')input.checked=v;else input.value=v;});findAll('[data-value]').forEach(out=>{out.textContent=f(state[out.dataset.value],['load_scale','z_scale'].includes(out.dataset.value)?2:0);});findAll('[data-coefficient]').forEach(input=>{input.value=manual[input.dataset.coefficient];});render();if(runner)runner.markStale();});
  learn('[data-train]').addEventListener('click',()=>{
    stopTraining();const id=++runId;
    if(!window.Worker){learn('[data-training-status]').textContent=zh?'浏览器不支持 Worker，请使用 Notebook。':'Workers are unavailable; use the Notebook.';return;}
    worker=new Worker(learning.dataset.worker);learn('[data-train]').disabled=true;learn('[data-training-stop]').disabled=false;learn('[data-training-status]').textContent=zh?'正在对 32 个径向工况做端到端梯度下降…':'Running end-to-end gradient descent on 32 radial cases…';learn('[data-training-status]').dataset.state='running';
    worker.onmessage=event=>{if(id!==runId)return;const payload=event.data;if(payload.error){stopTraining(payload.error);return;}fit=payload.result;learning.dataset.training=JSON.stringify(fit);find('#gnn-mode option[value="trained"]').disabled=false;find('#gnn-mode').value='trained';learn('[data-training-status]').textContent=zh?`已完成 ${fit.epochs} 个 epoch，全部 7 个参数已更新。当前使用训练权重；可改变负荷或开关做推理。`:`Completed ${fit.epochs} epochs, updating all seven parameters. Learned weights are active; change demand or switches to run inference.`;learn('[data-training-status]').dataset.state='ready';stopTraining();render();if(runner)runner.markStale();};
    worker.onerror=()=>stopTraining(zh?'训练脚本未能加载，请刷新或使用 Notebook。':'Training script could not load. Reload or use the Notebook.');
    worker.postMessage({steps:state.steps,aggregation:state.aggregation,edge_aware:state.edge_aware,epochs:Number(learn('#gnn-epochs').value),lr:Number(learn('#gnn-lr').value)});
  });
  learn('[data-training-stop]').addEventListener('click',()=>stopTraining(zh?'训练已停止。':'Training stopped.'));
  const sample=zh?`def main():
    # 1. 复制工况、消息层设置及当前使用的权重。
    parameters = dict(case)
    # parameters["open23"] = True
    # parameters["steps"] = 2

    # 可选：在 Python 中重新训练全部 7 个参数。
    # fitted = train_model(dict(parameters, epochs=100, lr=0.03))
    # parameters["theta"] = fitted["theta"]

    # 2. 构图 → 双向消息 → 聚合与更新 → 读出及线性参考。
    answer = solve(parameters)
    print("Node feature shape:", len(answer["graph"]["nodes"]), "x 3")
    print("Directed message arcs:", len(answer["edge_index"][0]))
    print("Message layers:", parameters["steps"])

    # 3. 节点表示不是电压；检查参考状态后再比较读出。
    for node, embedding in zip(answer["graph"]["nodes"], answer["layers"][-1]):
        print("Bus", node["id"], "embedding:", [round(v, 4) for v in embedding])
    if answer["reference"]["ok"]:
        print("Linear reference:", [round(v, 5) for v in answer["reference"]["voltage"]])
        print("GNN readout:", [round(v, 5) for v in answer["prediction"]])
        print("Current-case MAE pu:", round(answer["mae_pu"], 6))
    else:
        print("Unsupplied buses:", answer["reference"]["unsupplied"])
        print("Voltage comparison paused; embeddings remain computable.")
    return answer

# 将完整返回值交给下方特征图；此图不是电压图。
result = main()`:`def main():
    # 1. Copy operating settings, message configuration, and active weights.
    parameters = dict(case)
    # parameters["open23"] = True
    # parameters["steps"] = 2

    # Optional: retrain all seven parameters in Python.
    # fitted = train_model(dict(parameters, epochs=100, lr=0.03))
    # parameters["theta"] = fitted["theta"]

    # 2. Build graph -> directed messages -> aggregate/update -> readout/reference.
    answer = solve(parameters)
    print("Node feature shape:", len(answer["graph"]["nodes"]), "x 3")
    print("Directed message arcs:", len(answer["edge_index"][0]))
    print("Message layers:", parameters["steps"])

    # 3. Embeddings are not voltages. Check reference status before comparing.
    for node, embedding in zip(answer["graph"]["nodes"], answer["layers"][-1]):
        print("Bus", node["id"], "embedding:", [round(v, 4) for v in embedding])
    if answer["reference"]["ok"]:
        print("Linear reference:", [round(v, 5) for v in answer["reference"]["voltage"]])
        print("GNN readout:", [round(v, 5) for v in answer["prediction"]])
        print("Current-case MAE pu:", round(answer["mae_pu"], 6))
    else:
        print("Unsupplied buses:", answer["reference"]["unsupplied"])
        print("Voltage comparison paused; embeddings remain computable.")
    return answer

# Send the complete answer to the embedding plot, which is not a voltage plot.
result = main()`;
  if(window.CoursePythonRunner)runner=window.CoursePythonRunner({root:code,zh,snapshot,sample,filename:'gnn_preliminary_experiment.py',timeoutMs:180000,
    invalidLabel:zh?'没有返回可绘制的图节点表示，请查看输出与 result。':'No graph embeddings were returned; inspect the output and result.',
    acceptResult:r=>r?.ok===true&&Array.isArray(r.layers)&&r.layers.length>0&&r.layers.at(-1).length===r.graph?.nodes?.length&&r.layers.at(-1).every(row=>Array.isArray(row)&&row.length===3&&row.every(Number.isFinite)),
    drawResult:(svg,r)=>drawEmbeddings(svg,r.layers.at(-1),r.graph.nodes.map(v=>v.id))});
  document.querySelectorAll('.gnn-lesson [data-math]').forEach(n=>{if(window.katex)window.katex.render(n.dataset.math,n,{displayMode:true,throwOnError:false,strict:'ignore'});else n.textContent=n.dataset.math;});
  window.addEventListener('resize',()=>{render();if(runner)runner.redraw();});window.addEventListener('pagehide',()=>{if(worker)worker.terminate();});
  render();
})();
