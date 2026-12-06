/* Course UI: raw learned states, AC residuals, and explicit N-1 verification. */
(function () {
  'use strict';
  const lab=document.getElementById('pignn-lab');
  if(!lab||!window.PhysicsInformedGNN)return;
  const m=window.PhysicsInformedGNN,zh=lab.dataset.lang==='zh';
  const tr=(cn,en)=>zh?cn:en,$=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
  const fmt=(x,n=4)=>Number.isFinite(x)?x.toFixed(n):'—',sci=x=>Number.isFinite(x)?x.toExponential(3):'—';
  const colors={reference:'#303b44',data:'#b76819',physics:'#187568'},kinds=Object.keys(colors);
  const names={reference:'AC',data:tr('纯数据 GNN','Data-only GNN'),physics:'PI-GNN'};
  let operating={...m.defaults},settings={...m.trainingDefaults},models=null,defaults=null;
  let selected='24',display='physics',correct=false,screen=null,worker=null,runner=null;
  let lossSource='reference',perturb={u:0,w:0};
  const trainRoot=$('#pignn-training'),codeRoot=$('#pignn-code');
  const esc=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const row=()=>screen.cases.find(r=>r.outage===selected)||screen.cases[0];
  const caseName=id=>id==='base'?tr('基准工况','Base case'):tr('退出 ','Outage ')+id[0]+'–'+id[1];
  function badge(d,ref){const status=d?.status||'unknown';return '<span class="pi-badge" data-state="'+status+'">'+({safe:tr('未越限','Within limits'),unsafe:tr('不通过','Fails'),unknown:tr('未知','Unknown')}[status])+'</span>'+(d?.status==='safe'&&ref?.status==='unsafe'?'<span class="pi-false-safe">'+tr('误判为安全','False-safe')+'</span>':'');}
  function empty(svg,message){svg.setAttribute('viewBox','0 0 500 220');svg.innerHTML='<text x="250" y="110" text-anchor="middle" fill="#53626d" font-size="14">'+esc(message)+'</text>';}
  // SVG charts use physical values returned by the selected computation.
  function chart(svg,labels,series,options={}){
    series=series.filter(s=>s.values?.length&&s.values.every(Number.isFinite));
    if(!series.length){empty(svg,tr('没有可绘制的状态','No state available to plot'));return;}
    const values=series.flatMap(s=>s.values).concat(options.bounds||[]);
    let lo=options.zero?0:Math.min(...values),hi=Math.max(...values);
    if(options.symmetric){hi=Math.max(.01,...values.map(Math.abs));lo=-hi;}
    else {const pad=Math.max((hi-lo)*.12,options.minPad||.002);hi+=pad;if(!options.zero)lo-=pad;}
    if(hi<=lo)hi=lo+1;
    const width=500,height=250,left=59,right=15,top=15,bottom=43;
    const x=i=>left+(labels.length===1?.5:i/(labels.length-1))*(width-left-right),y=v=>top+(hi-v)/(hi-lo)*(height-top-bottom);
    let out='';for(let i=0;i<5;i++){const v=lo+(hi-lo)*i/4,yy=y(v);out+='<path d="M'+left+' '+yy+'H'+(width-right)+'" stroke="#dee6ec"/><text x="'+(left-7)+'" y="'+(yy+4)+'" text-anchor="end" fill="#53626d" font-size="11">'+(options.percent?fmt(v,0):options.scientific?sci(v):fmt(v,3))+'</text>';}
    (options.bounds||[]).forEach(v=>{out+='<path d="M'+left+' '+y(v)+'H'+(width-right)+'" stroke="#b4313a" stroke-dasharray="5 4"/>';});
    labels.forEach((label,i)=>{if(labels.length>8&&i%Math.ceil((labels.length-1)/4)!==0&&i!==labels.length-1)return;out+='<text x="'+x(i)+'" y="'+(height-20)+'" text-anchor="middle" fill="#53626d" font-size="12">'+esc(label)+'</text>';});
    series.forEach(s=>{out+='<polyline points="'+s.values.map((v,i)=>x(i)+','+y(v)).join(' ')+'" fill="none" stroke="'+s.color+'" stroke-width="2"/>';s.values.forEach((v,i)=>{out+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3" fill="'+s.color+'"><title>'+esc(s.name+': '+fmt(v,6))+'</title></circle>';});});
    svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.innerHTML=out;
  }
  function voltageChart(svg,r){chart(svg,['1','2','3','4','5'],kinds.map(kind=>({name:names[kind],color:colors[kind],values:r[kind]?.vm})),{bounds:[operating.vmin,operating.vmax]});}
  function network(r){
    const svg=lab.querySelector('.pi-network'),d=r[display],positions=[[50,190],[200,190],[345,95],[345,285],[505,190]];
    svg.setAttribute('viewBox','0 0 560 370');let out='';
    r.graph.edges.forEach(e=>{
      const [a,b]=[positions[e.from],positions[e.to]],cur=d?.branches?.find(v=>v.id===e.id),trip=e.id===r.outage;
      const color=trip?'#b4313a':!e.active?'#c5cdd4':cur?.loading_pct>100?'#b4313a':'#428274';
      const path=e.id==='13'?'M50 190 Q90 0 345 95':'M'+a.join(' ')+'L'+b.join(' ');
      out+='<path d="'+path+'" stroke="'+color+'" stroke-width="'+(e.active?4:2)+'" fill="none"'+(!e.active?' stroke-dasharray="7 5"':'')+'/>';
      const label=e.id==='13'?[155,55]:[(a[0]+b[0])/2,(a[1]+b[1])/2+(e.id==='24'?19:-12)];
      out+='<text x="'+label[0]+'" y="'+label[1]+'" text-anchor="middle" font-size="13" fill="'+color+'">'+e.id[0]+'–'+e.id[1]+(trip?' ×':cur&&e.active?' · '+fmt(cur.loading_pct,0)+'%':'')+'</text>';
    });
    positions.forEach(([x,y],i)=>{out+='<circle cx="'+x+'" cy="'+y+'" r="23" fill="'+(i?'white':'#dcece9')+'" stroke="#528378" stroke-width="2"/><text x="'+x+'" y="'+(y+5)+'" text-anchor="middle" font-size="18" font-weight="600">'+(i+1)+'</text><text x="'+x+'" y="'+(y+44)+'" text-anchor="middle" font-size="13">'+(d?.vm?fmt(d.vm[i],4)+' pu':'—')+'</text>';});
    out+='<text x="50" y="260" text-anchor="middle" font-size="12">'+tr('唯一电压源','Sole source')+'</text><text x="345" y="352" text-anchor="middle" font-size="12">PV · fixed PQ</text>';
    svg.innerHTML=out;
    $('[data-network-note]').textContent=caseName(r.outage)+' · '+(display==='physics'&&correct?'PI + 1 Newton':names[display])+'. '+(r.unsupplied.length?tr('失供节点：','Unsupplied buses: ')+r.unsupplied.join(', '):tr('边上数字为预测或参考电流负载百分比；绘图位置不作为模型输入。','Edge labels show predicted or reference current loading; drawing positions are not model inputs.'));
  }
  function renderScreen(){
    screen=m.screen(operating,models,true,correct);if(!screen.cases.some(r=>r.outage===selected))selected='base';
    const r=row();
    lab.querySelectorAll('[data-operating]').forEach(el=>{el.value=operating[el.dataset.operating];});
    lab.querySelectorAll('[data-operating-value]').forEach(el=>{const key=el.dataset.operatingValue;el.textContent=fmt(operating[key],key.includes('kw')?0:key==='vmin'?3:2);});
    kinds.forEach(kind=>{$('[data-summary="'+kind+'"]').innerHTML=badge({status:screen.summary[kind]});});
    ['label','column','legend'].forEach(key=>{$('[data-physics-'+key+']').textContent=correct?'PI + 1 Newton':'PI-GNN · raw';});
    const outside=[['load_scale',.6,1.5],['bus5_kw',60,160],['pv4_kw',0,100],['z_scale',.8,1.2]].filter(([key,lo,hi])=>operating[key]<lo||operating[key]>hi).map(([key])=>key);
    $('[data-screen-status]').textContent=tr('所有列使用相同的输入和相应工况的节点导纳矩阵 Ybus。模型判断需要参考校核；总判据中任一工况不通过即不通过。','All columns use identical inputs and post-outage Ybus. Model criteria require reference verification; any failed case fails the aggregate.')+(r.graph.edges.filter(edge=>!edge.active).length>1?tr(' 所选工况有多条线路断开，训练集没有这一拓扑。',' The selected case has multiple lines open, a topology absent from training.'):'')+(outside.length?tr(' 超出训练数值范围：',' Outside training-value ranges: ')+outside.join(', ')+'.':'');
    $('[data-case-rows]').innerHTML=screen.cases.map(r=>'<tr data-selected="'+(r.outage===selected)+'"><td><button type="button" data-outage="'+r.outage+'" aria-pressed="'+(r.outage===selected)+'">'+caseName(r.outage)+'</button></td>'+kinds.map(k=>'<td>'+badge(r[k],k!=='reference'?r.reference:null)+'</td>').join('')+'<td>'+fmt(r.reference?.min_v)+'</td><td>'+fmt(r.reference?.max_loading,1)+(r.reference?.v?'%':'')+'</td><td>'+sci(r.physics?.residual?.rms_pu)+'</td></tr>').join('');
    $('[data-selected-title]').textContent=caseName(selected);network(r);voltageChart($('[data-voltage-chart]'),r);
    chart($('[data-current-chart]'),r.graph.edges.map(e=>e.id[0]+'–'+e.id[1]),kinds.map(k=>({name:names[k],color:colors[k],values:r[k]?.branches?.map(e=>e.loading_pct)})),{zero:true,bounds:[100],percent:true,minPad:2});
    $('[data-voltage-rows]').innerHTML=r.graph.nodes.map((node,i)=>'<tr><td>'+node.id+'</td>'+kinds.map(k=>'<td>'+fmt(r[k]?.vm?.[i],5)+'</td>').join('')+'<td>'+fmt(r.reference?.angles?.[i],3)+'</td><td>'+fmt(r.physics?.angles?.[i],3)+'</td></tr>').join('');
    $('[data-current-rows]').innerHTML=r.graph.edges.map((e,i)=>'<tr><td>'+e.id[0]+'–'+e.id[1]+'</td><td>'+(e.active?'closed':'open')+'</td><td>'+fmt(e.r,4)+' / '+fmt(e.x,4)+'</td><td>'+fmt(e.limit*m.I_BASE,1)+'</td><td>'+fmt(r.reference?.branches?.[i]?.current_a,2)+'</td><td>'+fmt(r.physics?.branches?.[i]?.current_a,2)+'</td></tr>').join('');
    $('[data-criteria]').textContent=JSON.stringify({limits:{voltage_pu:[operating.vmin,operating.vmax],current:'I / Imax <= 1'},unsupplied:r.unsupplied,...Object.fromEntries(kinds.map(k=>[k,r[k]?.v?{violations:r[k].violations,residual_rms_pu:r[k].residual.rms_pu,correction:r[k].correction||null}:r[k]]))},null,2);
    renderLoss();updateCode();
  }
  function renderLoss(){
    const r=row(),source=r[lossSource],root=$('#pignn-loss');
    const initial=lossSource==='physics'?(source?.raw_v||source?.v):source?.v;
    all('[data-perturb-value]').forEach(el=>{el.textContent=fmt(perturb[el.dataset.perturbValue],3);});
    if(!initial){delete root.dataset.loss;all('[data-loss-metric]').forEach(el=>{el.textContent='—';});empty($('[data-residual-chart]'),tr('没有已供电状态','No supplied state available'));$('[data-loss-readout]').textContent='—';$('[data-loss-status]').textContent=tr('当前状态不可用，暂停连续电压残差实验。已知失供仍由拓扑判据识别。','State unavailable: voltage-residual experiment paused. Topology still identifies known loss of supply.');return;}
    const v=initial.map(u=>u.slice());v[4][0]+=perturb.u;v[4][1]+=perturb.w;
    const loss=m.objective(r.graph,v,r.reference?.v||null,settings.lambda,true),stale=m.residual(m.buildGraph(operating),v);
    for(const [key,value] of Object.entries({data:r.reference?.v?loss.data:null,physics:loss.physics,weighted:settings.lambda*loss.physics,total:loss.total}))$('[data-loss-metric="'+key+'"]').textContent=sci(value);
    chart($('[data-residual-chart]'),['2','3','4','5'],[{name:'ΔP',color:'#7950a0',values:loss.residual.rp},{name:'ΔQ',color:colors.data,values:loss.residual.rq}],{symmetric:true});
    $('[data-loss-status]').textContent=caseName(selected)+' · '+names[lossSource]+' · '+tr('显示固定输出上的 loss；λ 不会直接修改当前权重。','Loss at a fixed output; λ does not directly change the active weights.')+(!r.reference?.v?tr(' 无 AC 标签，Ldata 不参与。',' No AC label: data term omitted.'):'');
    $('[data-loss-readout]').textContent=[tr('当前工况的 Ybus：','Correct post-outage Ybus:'),'  RMS ΔS = '+sci(loss.residual.rms_pu)+' pu',tr('使用基准 Ybus：','Using base-case Ybus:'),'  RMS ΔS = '+sci(stale.rms_pu)+' pu','','dL / dRe(V5) = '+sci(loss.gradient[4][0]),'dL / dIm(V5) = '+sci(loss.gradient[4][1]),'mask = PQ buses 2,3,4,5','V scale = 0.05 pu; S scale = 0.2 pu','V1 = 1+j0; slack P/Q excluded'].join('\n');
    root.dataset.loss=JSON.stringify({data:loss.data,physics:loss.physics,total:loss.total,residual_rms_pu:loss.residual.rms_pu,stale_rms_pu:stale.rms_pu});
  }
  function syncSettings(){
    all('[data-fit-setting]').forEach(el=>{el.value=settings[el.dataset.fitSetting];});
    all('[data-fit-value]').forEach(el=>{el.textContent=fmt(settings[el.dataset.fitValue],el.dataset.fitValue==='noise'?3:1);});
    if(!models){$('[data-model-config]').textContent=tr('尚未载入模型。','Models have not loaded.');return;}
    const cfg=models.physics.config,pending=Object.keys(settings).some(k=>settings[k]!==cfg[k]);
    $('[data-model-config]').textContent=tr('正在使用：','Active models: ')+cfg.epochs+' epochs; λ='+cfg.lambda+'; labels='+cfg.label_fraction*100+'%; σ='+cfg.noise+' pu; lr='+cfg.lr+'. '+(pending?tr('设置已改变；重新训练后才会替换 θ。','Settings changed; retrain to replace θ.'):tr('所选设置与当前模型一致。','Selected settings match the active models.'));
  }
  function renderTraining(){
    syncSettings();if(!models)return;
    const a=models.data,b=models.physics;
    const metrics=[['Voltage MAE · pu',v=>fmt(v.voltage_mae_pu,6)],['Residual RMS · pu',v=>fmt(v.residual_rms_pu,6)],[tr('误判安全 / AC 不安全','False-safe / AC unsafe'),v=>v.false_safe+' / '+v.unsafe],[tr('危险工况检出率','Unsafe-case recall'),v=>v.unsafe?fmt(100*(v.unsafe-v.false_safe)/v.unsafe,1)+'%':'—'],[tr('判断正确 / 全部','Correct / all cases'),v=>v.correct+' / '+v.cases]];
    const metricCell=(fit,read)=>fit.trained?read(fit.validation):tr('未训练','Untrained');
    $('[data-validation-rows]').innerHTML=metrics.map(([name,read])=>'<tr><td>'+name+'</td><td>'+metricCell(a,read)+'</td><td>'+metricCell(b,read)+'</td></tr>').join('');
    for(const [selector,key] of [['[data-mae-chart]','voltage_mae_pu'],['[data-physics-chart]','residual_rms_pu']])chart($(selector),a.history.map(v=>v.epoch),['data','physics'].filter(k=>models[k].trained).map(k=>({name:names[k],color:colors[k],values:models[k].history.map(v=>v.validation[key])})),{zero:true});
    $('[data-training-history]').textContent=JSON.stringify({data:a.history,physics:b.history},null,2);
    $('[data-model-preview]').textContent=JSON.stringify(Object.fromEntries(['data','physics'].map(k=>[k,{config:models[k].config,weights:models[k].weights,trained:models[k].trained}])),null,2);
    trainRoot.dataset.validation=JSON.stringify({data:a.validation,physics:b.validation});
  }
  function snapshot(){return {operating:{...operating},models:models?Object.fromEntries(['data','physics'].map(k=>[k,{weights:m.copy(models[k].weights),config:{...models[k].config},trained:models[k].trained}])):null,selected_outage:selected,correct_physics:correct};}
  function updateCode(){
    const c=snapshot();if(c.models)for(const k of ['data','physics'])c.models[k].weights=tr('146 个参数；完整数组在训练面板内，实际运行使用完整数值。','146 parameters; expand arrays in the training panel. Execution uses all values.');
    $('[data-case-preview]').textContent=JSON.stringify(c,null,2);if(runner)runner.markStale();
  }
  function stopTraining(){if(worker)worker.terminate();worker=null;$('[data-train]').disabled=false;$('[data-training-stop]').disabled=true;}
  function installModels(fits,message){models=fits;renderTraining();renderScreen();$('[data-training-status]').textContent=message;}
  $('[data-train]').addEventListener('click',()=>{
    if(worker)return;const requested={...settings};$('[data-train]').disabled=true;$('[data-training-stop]').disabled=false;
    $('[data-training-status]').textContent=tr('正在训练，旧权重保留至两组都完成…','Training; active weights remain until both runs complete…');
    try{worker=new Worker(trainRoot.dataset.worker);worker.onmessage=event=>{
      const d=event.data;
      if(d.type==='progress'){$('[data-training-status]').textContent=names[d.kind]+': '+d.epoch+' / '+d.total+' epochs';return;}
      stopTraining();if(d.type==='error'){$('[data-training-status]').textContent=tr('训练失败：','Training failed: ')+d.error;return;}
      installModels(d.models,tr('两组训练已完成，已替换当前权重。','Both runs completed; active weights replaced.')+(['data','physics'].filter(k=>!d.models[k].trained).map(k=>' '+names[k]+tr(' 未训练，预测判据为未知。',' is untrained. Its prediction is unknown.')).join('')));
    };worker.onerror=event=>{stopTraining();$('[data-training-status]').textContent=tr('训练失败：','Training failed: ')+event.message;};worker.postMessage(requested);}
    catch(error){stopTraining();$('[data-training-status]').textContent=error.message;}
  });
  $('[data-training-stop]').addEventListener('click',()=>{stopTraining();$('[data-training-status]').textContent=tr('已停止，仍使用上一次完整权重。','Stopped; previous complete models remain active.');});
  $('[data-default-models]').addEventListener('click',()=>{if(!defaults)return;stopTraining();settings={...m.trainingDefaults};installModels(defaults,tr('已恢复课程默认权重。','Default course snapshots restored.'));});
  lab.addEventListener('input',event=>{if(event.target.matches('[data-operating]')){const key=event.target.dataset.operating;operating[key]=key==='topology'?event.target.value:Number(event.target.value);renderScreen();}});
  lab.addEventListener('click',event=>{
    const b=event.target.closest('[data-outage],[data-preset]');if(!b)return;
    if(b.dataset.outage)selected=b.dataset.outage;
    else {operating={...m.defaults};selected='24';if(b.dataset.preset==='light')operating.load_scale=.7;if(b.dataset.preset==='stressed')operating.load_scale=1.5;if(b.dataset.preset==='island'){operating.topology='feeder';selected='12';}}
    renderScreen();
  });
  $('#pi-display').addEventListener('change',event=>{display=event.target.value;network(row());});
  $('#pi-correct').addEventListener('change',event=>{correct=event.target.checked;renderScreen();});
  all('[data-fit-setting]').forEach(el=>el.addEventListener('input',()=>{settings[el.dataset.fitSetting]=Number(el.value);syncSettings();renderLoss();}));
  $('#pi-loss-source').addEventListener('change',event=>{lossSource=event.target.value;renderLoss();});
  all('[data-perturb]').forEach(el=>el.addEventListener('input',()=>{perturb[el.dataset.perturb]=Number(el.value);renderLoss();}));
  $('[data-perturb-reset]').addEventListener('click',()=>{perturb={u:0,w:0};all('[data-perturb]').forEach(el=>{el.value=0;});renderLoss();});
  const sample=tr(`# 1. 复制页面输入。这里是固定 PQ，不含潮流标签作为输入。
def main():
    parameters = dict(case["operating"])
    # 修改后只影响这次 Python 实验，例如：
    # parameters["load_scale"] = 1.5

    # 2. 当前两个 GNN 的全部权重来自训练面板。
    models = case["models"]
    # 若要重训，显式调用以下函数；CPU 标准库训练可能需要数十秒。
    # models["physics"] = train_model({"epochs": 400, "lambda": 1.0})

    # 3. 枚举基准工况及所有在运线路的单独退出。
    # predict() 只做 GNN；include_reference=True 才另算 AC 参考。
    # correct_physics=True 则对 PI 输出额外做一次 Newton 校正。
    answer = screen(parameters, models, include_reference=True,
                    correct_physics=case["correct_physics"])
    answer["selected_outage"] = case["selected_outage"]

    # 4. 从预测电压求电流并核对限值；不把低残差直接等同于安全。
    for entry in answer["cases"]:
        print(entry["outage"], {k: entry[k]["status"]
              for k in ("reference", "data", "physics")})
    print("N-1 aggregate:", answer["summary"])
    return answer  # 图表使用这里返回的 Python 结果

result = main()`, `def main():
    # 1. Copy specified PQ inputs; solved labels are not input features.
    parameters = dict(case["operating"])
    # Changes affect this Python run only, e.g.:
    # parameters["load_scale"] = 1.5

    # 2. Use complete active weights from the training panel.
    models = case["models"]
    # Retraining is explicit; standard-library CPU training can take seconds.
    # models["physics"] = train_model({"epochs": 400, "lambda": 1.0})

    # 3. Enumerate the base case and every in-service single-line outage.
    # predict() only runs the GNN; include_reference adds separate AC solves.
    # correct_physics adds one separate Newton step to PI predictions.
    answer = screen(parameters, models, include_reference=True,
                    correct_physics=case["correct_physics"])
    answer["selected_outage"] = case["selected_outage"]

    # 4. Derive currents from predicted voltages, then check limits.
    # A small power residual alone does not certify security.
    for entry in answer["cases"]:
        print(entry["outage"], {k: entry[k]["status"]
              for k in ("reference", "data", "physics")})
    print("N-1 aggregate:", answer["summary"])
    return answer  # The plot uses these returned Python values.

result = main()`);
  function pythonRow(result){return result?.cases?.find(r=>r.outage===result.selected_outage)||result?.cases?.[0];}
  runner=window.CoursePythonRunner({root:codeRoot,snapshot,sample,zh,filename:'physics_informed_gnn_experiment.py',timeoutMs:180000,
    acceptResult:result=>{const r=pythonRow(result);return r&&kinds.some(k=>r[k]?.vm?.length===5&&r[k].vm.every(Number.isFinite));},
    drawResult:(svg,result)=>{const r=pythonRow(result);chart(svg,['1','2','3','4','5'],kinds.map(k=>({name:names[k],color:colors[k],values:r[k]?.vm})),{bounds:[result.case.vmin,result.case.vmax]});},
    invalidLabel:tr('Python 已完成；所选工况没有可绘制的已供电状态，请检查输出。','Python completed; the selected case has no supplied state to plot. Inspect the output.')});
  codeRoot.querySelectorAll('textarea').forEach(el=>el.addEventListener('input',()=>runner.markStale()));
  codeRoot.querySelectorAll('[data-code-reset],[data-solver-reset]').forEach(el=>el.addEventListener('click',()=>runner.markStale()));
  syncSettings();renderScreen();
  fetch(lab.dataset.weights).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(bundle=>{defaults=bundle.models;if(!models)installModels(defaults,tr('课程默认权重已载入，可立即预测或重新训练。','Default course snapshots loaded; predict immediately or retrain.'));}).catch(error=>{$('[data-training-status]').textContent=tr('默认权重加载失败，请重新训练：','Snapshot load failed; retrain to continue: ')+error.message;});
  document.querySelectorAll('[data-math]').forEach(el=>{if(window.katex)try{window.katex.render(el.dataset.math,el,{displayMode:true,throwOnError:false});}catch(_){el.textContent=el.dataset.math;}else el.textContent=el.dataset.math;});
  window.addEventListener('pagehide',stopTraining);
})();
