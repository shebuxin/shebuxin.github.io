(function () {
  'use strict';
  const lesson=document.querySelector('.ai-lesson'),m=window.AIPreliminary;
  if(!lesson||!m)return;
  const lab=document.getElementById('ai-training'),neuron=document.getElementById('ai-neuron');
  const zh=lab.dataset.lang==='zh',ns='http://www.w3.org/2000/svg';
  const colors={target:'#303b44',linear:'#b76819',mlp:'#187568',validation:'#7950a0',other:'#88949e'};
  let settings={...m.defaults},solution=null,frameIndex=0,worker=null,debounce=null,runner=null,chartId=0;
  const number=(v,d=3)=>Number.isFinite(v)?(Math.abs(v)<1e-10?0:v).toFixed(d):'—';
  const metric=v=>!Number.isFinite(v)?'—':v<0.001?v.toExponential(2):v.toFixed(4);
  function node(svg,tag,attrs={},content) {const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));if(content!==undefined)e.textContent=content;svg.appendChild(e);return e;}
  function chart(svg,series,options={}) {
    const w=svg.getBoundingClientRect().width;if(!w)return null;
    const height=options.height||265,left=48,right=w-14,top=20,bottom=height-42;
    svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${w} ${height}`);svg.setAttribute('height',height);
    node(svg,'title',{},svg.getAttribute('aria-label')||'');
    const xs=series.flatMap(s=>s.x).filter(Number.isFinite),ys=series.flatMap(s=>s.y).filter(Number.isFinite);
    if(!xs.length||!ys.length){node(svg,'text',{x:w/2,y:120,'text-anchor':'middle'},options.empty||(zh?'等待训练结果':'Waiting for training'));return null;}
    const xmin=options.xmin??Math.min(...xs),xmax=options.xmax??Math.max(...xs);
    let ymin=options.ymin??Math.min(-1.15,...ys),ymax=options.ymax??Math.max(1.15,...ys);
    if(ymax-ymin<1e-6){ymin-=0.5;ymax+=0.5;}
    if(options.ymin===undefined){const pad=(ymax-ymin)*0.08;ymin-=pad;ymax+=pad;}
    const x=v=>left+(v-xmin)/(xmax-xmin||1)*(right-left),y=v=>bottom-(v-ymin)/(ymax-ymin)*(bottom-top);
    const clip='ai-plot-'+(++chartId),defs=node(svg,'defs'),path=node(defs,'clipPath',{id:clip});node(path,'rect',{x:left,y:top,width:right-left,height:bottom-top});
    if(options.shade)for(const [a,b] of [[xmin,-Math.PI],[Math.PI,xmax]])node(svg,'rect',{x:x(a),y:top,width:Math.max(0,x(b)-x(a)),height:bottom-top,fill:'#eff1f3'});
    for(let k=0;k<=4;k++) {
      const yy=ymin+(ymax-ymin)*k/4,xx=xmin+(xmax-xmin)*k/4;
      node(svg,'line',{x1:left,x2:right,y1:y(yy),y2:y(yy),stroke:'#dce3e8'});
      node(svg,'text',{x:left-7,y:y(yy)+4,'text-anchor':'end'},Math.abs(yy)>100?yy.toExponential(0):number(yy,1));
      node(svg,'text',{x:x(xx),y:bottom+19,'text-anchor':'middle'},options.epochs?String(Math.round(xx)):number(xx,1));
    }
    node(svg,'text',{x:right,y:height-5,'text-anchor':'end'},options.epochs?'epoch':'x');
    for(const s of series) {
      const group=node(svg,'g',{'clip-path':`url(#${clip})`});
      if(s.dots)s.x.forEach((v,i)=>{if(Number.isFinite(s.y[i]))node(group,'circle',{cx:x(v),cy:y(s.y[i]),r:2.2,fill:s.color,opacity:0.55});});
      else node(group,'polyline',{points:s.x.map((v,i)=>`${x(v)},${y(s.y[i])}`).join(' '),fill:'none',stroke:s.color,'stroke-width':s.width||2,'stroke-dasharray':s.dash||'none'});
    }
    if(options.probe!==undefined)node(svg,'line',{x1:x(options.probe),x2:x(options.probe),y1:top,y2:bottom,stroke:'#7950a0','stroke-dasharray':'4 4'});
    return {x,y};
  }
  function neuronUpdate() {
    const s=Object.fromEntries([...neuron.querySelectorAll('[data-neuron]')].map(el=>[el.dataset.neuron,el.tagName==='SELECT'?el.value:Number(el.value)]));
    neuron.querySelectorAll('[data-neuron-value]').forEach(el=>{el.textContent=number(s[el.dataset.neuronValue],2);});
    const x=Array.from({length:161},(_,i)=>-3.2+6.4*i/160),h=x.map(v=>m.activation(s.w*v+s.b,s.activation));
    const svg=neuron.querySelector('[data-neuron-chart]'),axes=chart(svg,[{x,y:h,color:colors.mlp},{x,y:h.map(v=>s.v*v+s.c),color:colors.validation}],{probe:s.x});
    const z=s.w*s.x+s.b,response=m.activation(z,s.activation),slope=s.v*m.derivative(z,response,s.activation)*s.w;
    if(axes)node(svg,'circle',{cx:axes.x(s.x),cy:axes.y(s.v*response+s.c),r:4,fill:colors.validation});
    neuron.querySelector('[data-neuron-readout]').textContent=`x = ${number(s.x)}\nz = wx + b = ${number(z)}\nh = ${s.activation}(z) = ${number(response)}\nŷ = vh + c = ${number(s.v*response+s.c)}\ndŷ/dx = v σ′(z) w = ${number(slope)}`+(s.activation==='relu'&&Math.abs(z)<1e-12?'\n'+(zh?'z=0 处不可导；代码约定导数为 0。':'Nondifferentiable at z=0; code chooses 0.'):'');
  }
  neuron.querySelectorAll('[data-neuron]').forEach(el=>el.addEventListener('input',neuronUpdate));
  neuron.querySelector('[data-neuron-reset]').addEventListener('click',()=>{neuron.querySelectorAll('[data-neuron]').forEach(el=>{el.value=el.dataset.neuron==='activation'?'tanh':['w','v'].includes(el.dataset.neuron)?1:el.dataset.neuron==='x'?0.5:0;});neuronUpdate();});
  function fit(svg,r,p) {
    chart(svg,[{x:r.grid,y:r.target,color:colors.target,dash:'6 4'},
      {x:r.grid,y:r.grid.map(x=>r.linear.slope*x+r.linear.intercept),color:colors.linear},
      {x:r.train.x,y:r.train.y,color:colors.target,dots:true},
      {x:r.grid,y:p?r.grid.map(x=>m.predict(x,p,r.case.activation)):r.prediction,color:colors.mlp,width:2.5}],{shade:true});
  }
  function clearPlots(message) {
    ['fit','loss','feature'].forEach(kind=>chart(lab.querySelector(`[data-${kind}-chart]`),[],{empty:message}));
    ['train','validation','linear','count'].forEach(key=>{lab.querySelector(`[data-metric="${key}"]`).textContent='—';});
    lab.querySelector('[data-feature-note]').textContent='';
  }
  function render() {
    if(!solution)return;
    const r=solution,frame=r.frames[frameIndex];
    lab.querySelector('[data-replay-value]').textContent=String(frame.epoch);
    const logs=key=>r.frames.map(f=>Math.log10(Math.max(1e-12,f[key])));
    const tr=logs('train_mse'),va=logs('validation_mse');
    chart(lab.querySelector('[data-loss-chart]'),[{x:r.frames.map(f=>f.epoch),y:tr,color:colors.mlp},{x:r.frames.map(f=>f.epoch),y:va,color:colors.validation}],{epochs:true,xmin:0,xmax:Math.max(1,r.completed_epochs),ymin:Math.floor(Math.min(...tr,...va))-0.5,ymax:Math.ceil(Math.max(...tr,...va))+0.5,probe:frame.epoch});
    if(!r.ok)return;
    fit(lab.querySelector('[data-fit-chart]'),r,frame.params);
    for(const [key,value] of [['train',frame.train_mse],['validation',frame.validation_mse],['linear',r.linear_validation_mse]])lab.querySelector(`[data-metric="${key}"]`).textContent=metric(value);
    lab.querySelector('[data-metric="count"]').textContent=String(r.parameter_count);
    const p=frame.params,x=r.grid,contributions=p.w1.map((_,j)=>x.map(v=>p.w2[j]*m.activation(p.w1[j]*v+p.b1[j],r.case.activation)));
    // Rank by RMS contribution over the training interval, not |output weight| alone.
    const order=contributions.map((values,j)=>({j,score:Math.sqrt(values.reduce((sum,v,i)=>sum+(Math.abs(x[i])<=Math.PI?v*v:0),0)/x.filter(v=>Math.abs(v)<=Math.PI).length)})).sort((a,b)=>b.score-a.score).slice(0,3).map(v=>v.j);
    const other=x.map((_,i)=>p.b2+contributions.reduce((sum,values,j)=>sum+(order.includes(j)?0:values[i]),0));
    const featureColors=['#7950a0','#b76819','#2571a2'];
    chart(lab.querySelector('[data-feature-chart]'),[...order.map((j,k)=>({x,y:contributions[j],color:featureColors[k]})),{x,y:other,color:colors.other,dash:'5 4'}],{shade:true});
    lab.querySelector('[data-feature-note]').textContent=(zh?'按训练区间内加权贡献的 RMS 选取单元 ':'Units selected by RMS weighted contribution over the training interval: ')+order.map(j=>j+1).join(', ')+(zh?'。三条实线与“其余项 + 偏置”逐点相加，正好等于上方 MLP 输出。排名会随回放轮次改变。':' . Adding these curves and “other terms + bias” pointwise exactly recovers the MLP output above. Rankings may change during replay.');
  }
  const status=lab.querySelector('[data-training-status]'),replay=lab.querySelector('#ai-replay');
  function updatePreview() {const pre=document.querySelector('[data-ai-case]');if(pre)pre.textContent=JSON.stringify(settings,null,2);}
  function train() {
    clearTimeout(debounce);if(worker)worker.terminate();solution=null;delete lab.dataset.result;
    clearPlots(zh?'正在重新训练…':'Retraining…');replay.disabled=true;replay.max=0;replay.value=0;lab.querySelector('[data-replay-value]').textContent='0';
    status.dataset.state='running';status.textContent=zh?'正在计算梯度与更新参数…':'Computing gradients and updating parameters…';
    if(!window.Worker){status.dataset.state='warning';status.textContent=zh?'此浏览器不支持 Worker，请下载 Notebook。':'Workers are unavailable. Download the Notebook to run locally.';return;}
    worker=new Worker(lab.dataset.worker);
    worker.onmessage=event=>{
      if(event.data.error){status.dataset.state='warning';status.textContent=event.data.error;return;}
      solution=event.data.result;lab.dataset.result=JSON.stringify(solution);frameIndex=solution.frames.length-1;
      replay.max=frameIndex;replay.value=frameIndex;replay.disabled=!solution.ok;
      status.dataset.state=solution.ok?'ready':'warning';
      status.textContent=solution.ok?(zh?`已完成 ${solution.completed_epochs} 轮更新。可拖动回放比较初始与训练后的预测。`:`Completed ${solution.completed_epochs} updates. Scrub the replay to compare initial and trained predictions.`):(zh?`第 ${solution.diverged_epoch} 轮出现数值发散。损失图仅保留此前有限值；请减小学习率后重试。`:`Numerical divergence at epoch ${solution.diverged_epoch}. The loss plot retains earlier finite values only. Lower the learning rate and retry.`);
      if(!solution.ok)clearPlots(zh?'数值发散：无有效训练结果':'Diverged: no valid trained result');
      render();worker.terminate();worker=null;
    };
    worker.onerror=()=>{status.dataset.state='warning';status.textContent=zh?'训练脚本加载失败，请刷新或下载 Notebook。':'The training script could not load. Reload or download the Notebook.';if(worker)worker.terminate();worker=null;};
    worker.postMessage({...settings});
  }
  function readSettings() {
    lab.querySelectorAll('[data-setting]').forEach(el=>{settings[el.dataset.setting]=['target','activation'].includes(el.dataset.setting)?el.value:Number(el.value);});
    lab.querySelectorAll('[data-setting-value]').forEach(el=>{el.textContent=el.dataset.settingValue==='noise'?number(settings.noise,3):String(settings.epochs);});
    updatePreview();if(runner)runner.markStale();
    if(worker){worker.terminate();worker=null;}
    solution=null;delete lab.dataset.result;replay.disabled=true;clearPlots(zh?'设置已改变，正在准备新实验…':'Settings changed; preparing a new experiment…');
    status.textContent=zh?'设置已改变，即将重新训练…':'Settings changed; retraining shortly…';status.dataset.state='running';
    clearTimeout(debounce);debounce=setTimeout(train,250);
  }
  lab.querySelectorAll('[data-setting]').forEach(el=>el.addEventListener('input',readSettings));
  lab.querySelector('[data-train]').addEventListener('click',train);
  lab.querySelector('[data-training-reset]').addEventListener('click',()=>{lab.querySelectorAll('[data-setting]').forEach(el=>{el.value=m.defaults[el.dataset.setting];});readSettings();});
  replay.addEventListener('input',()=>{if(solution?.ok){frameIndex=Number(replay.value);render();}});
  const sample=zh?`def main():
    # 1. 复制上方设置；可在副本里覆盖某个参数。
    parameters = dict(case)
    # parameters["hidden"] = 32
    # parameters["epochs"] = 1000

    # 2. 生成训练/验证数据，初始化 MLP，计算梯度并更新参数。
    # train() 的完整定义在折叠的 model.py 中，无第三方依赖。
    answer = train(parameters)

    # 3. 读取完整训练后的结果，而不是只打印一个不明来源的变量。
    print("Completed updates:", answer["completed_epochs"])
    print("Parameters:", answer["parameter_count"])
    if not answer["ok"]:
        print("Numerical divergence at epoch", answer["diverged_epoch"])
        return answer
    print("Training MSE:", round(answer["train_mse"], 6))
    print("Validation MSE (clean):", round(answer["validation_mse"], 6))
    print("Linear validation MSE:", round(answer["linear_validation_mse"], 6))
    return answer

# result 是绘图接口：用 main() 的返回值绘制 Python 结果。
result = main()`:`def main():
    # 1. Copy the controls; override a setting in this copy if desired.
    parameters = dict(case)
    # parameters["hidden"] = 32
    # parameters["epochs"] = 1000

    # 2. Create train/validation data, initialize, and take gradient steps.
    # The complete train() definition is in folded model.py, using no packages.
    answer = train(parameters)

    # 3. Inspect the completed run and return it to the plot.
    print("Completed updates:", answer["completed_epochs"])
    print("Parameters:", answer["parameter_count"])
    if not answer["ok"]:
        print("Numerical divergence at epoch", answer["diverged_epoch"])
        return answer
    print("Training MSE:", round(answer["train_mse"], 6))
    print("Validation MSE (clean):", round(answer["validation_mse"], 6))
    print("Linear validation MSE:", round(answer["linear_validation_mse"], 6))
    return answer

# result is the plotting interface: it receives the return value of main().
result = main()`;
  if(window.CoursePythonRunner)runner=window.CoursePythonRunner({root:document.getElementById('ai-code'),zh,snapshot:()=>({...settings}),sample,
    filename:'ai_preliminary_experiment.py',timeoutMs:180000,
    invalidLabel:zh?'未返回可绘制的完整训练结果；请查看输出和 result。':'No complete training result to plot. Inspect the output and result.',
    acceptResult:r=>r?.ok===true&&Array.isArray(r.grid)&&r.grid.length===r.target?.length&&r.prediction?.length===r.grid.length&&r.params&&r.case&&r.train&&r.linear,
    drawResult:(svg,r)=>fit(svg,r)});
  lesson.querySelectorAll('[data-math]').forEach(el=>{if(window.katex)window.katex.render(el.dataset.math,el,{displayMode:true,throwOnError:false,strict:'ignore'});else el.textContent=el.dataset.math;});
  window.addEventListener('resize',()=>{neuronUpdate();render();if(runner)runner.redraw();});
  window.addEventListener('pagehide',()=>{if(worker)worker.terminate();clearTimeout(debounce);});
  updatePreview();neuronUpdate();train();
})();
