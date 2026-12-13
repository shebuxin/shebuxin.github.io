(function(){
  'use strict';
  const model=window.ECE685StageModel,number=window.ECE685Number,root=document.querySelector('[data-stage-module]');
  if(!model||!number||!root)return;
  const zh=document.documentElement.lang.startsWith('zh'),words=(cn,en)=>zh?cn:en;
  const practiceId=root.dataset.practiceLecture;
  const knowledgeProgress=document.querySelector('[data-ece-platform]')?.dataset.progressVersion==='knowledge';
  const key=knowledgeProgress?'ece685-lecture-practice-v1':'ece685-lecture-practice-v2-transformers';
  const known=new Set([...document.querySelectorAll('[data-reviewed-dot]')].map(el=>el.dataset.reviewedDot));
  let passed=[],canSave=true;
  try{const data=JSON.parse(localStorage.getItem(key));if(Array.isArray(data))passed=[...new Set(data.filter(id=>known.has(id)))];}catch(_){canSave=false;}
  function progress(){
    const badge=root.querySelector('[data-stage-module-passed]');
    if(badge)badge.hidden=!passed.includes(practiceId);
  }
  progress();
  window.addEventListener('storage',event=>{if(event.key!==key&&event.key!==null)return;try{const d=JSON.parse(event.newValue);passed=Array.isArray(d)?d.filter(id=>known.has(id)):[];}catch(_){passed=[];}progress();});
  const find=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  const config=JSON.parse(find('[data-stage-config]').textContent),kind=root.dataset.stageModule;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const locale=zh?'zh-CN':'en-US';
  const fmt=(n,options)=>n===null?words('未定义 / 无唯一值','Undefined / no unique value'):number.result(n,{...options,locale});
  const shown=v=>typeof v==='number'?number.input(v,{locale}):v;
  const text=b=>b[zh?'zh':'en'];
  // Only course-authored notation is parsed here. Python output and student input stay plain text.
  function courseText(value) {
    const fragment=document.createDocumentFragment(), stack=[fragment];
    for(const token of value.split(/(<\/?(?:var|sub|sup)>)/g)) {
      if(/^<(var|sub|sup)>$/.test(token)) {
        const element=document.createElement(token.slice(1,-1));
        stack.at(-1).append(element);
        stack.push(element);
      } else if(stack.length>1 && token==='</'+stack.at(-1).localName+'>') {
        stack.pop();
      } else {
        stack.at(-1).append(token);
      }
    }
    return fragment;
  }
  const colors=['#67359b','#087e75','#c26713','#306bb2','#bd4469','#566476'];
  let state={...model.defaults[kind]},result,runner,numericPassed=false,quizPassed=false;
  all('[data-stage-math]').forEach(el=>{if(window.katex)window.katex.render(el.dataset.stageMath,el,{displayMode:true,throwOnError:false});});

  // Plot names are shared with the Python API. Typeset their published symbols at the view boundary.
  const plotSymbols = {
    Sbase:'S_{b}', Zpu:'z_{pu}', Va:'V_{a}', Vb:'V_{b}', Vc:'V_{c}',
    Ia:'I_{a}', Ib:'I_{b}', Ic:'I_{c}', QC:'Q_{C}', P3:'P_{3}', Q3:'Q_{3}',
    V3:'V_{3}', Vk:'V_{k}', Pmax:'P_{max}', Qik:'Q_{ik}', Qki:'Q_{ki}',
    log10:'log_{10}', ohm:'Ω', delta:'δ', tau:'τ'
  };
  function plotLabel(value) {
    return String(value).replace(/\b[A-Za-z][A-Za-z0-9]*\b/g, word=>Object.hasOwn(plotSymbols,word)?plotSymbols[word]:word);
  }
  function chart(svg,p){
    const allX=p.curves.flatMap(c=>c.x||p.x),xMin=Math.min(...allX),xMax=Math.max(...allX),flat=p.curves.flatMap(c=>c.values);
    let low=p.zero_base===false?Math.min(...flat):Math.min(0,...flat),high=p.zero_base===false?Math.max(...flat):Math.max(0,...flat);if(high===low)high=low+1;
    const pad=(high-low)*.08;high+=pad;if(low<0)low-=pad;
    const x=v=>62+(v-xMin)/(xMax-xMin||1)*506,y=v=>263-(v-low)/(high-low)*217;
    const spread=(min,max)=>[0,.25,.5,.75,1].map(a=>min+a*(max-min));
    const ticks=kind==='line-bundles'?p.x:spread(xMin,xMax),levels=spread(low,high);
    // One number of decimals per axis: the fewest that place every tick within 5% of the tick spacing.
    const axis=values=>{
      const step=values[1]-values[0],large=Math.max(...values.map(Math.abs))>=1e5;let digits=0;
      while(digits<6&&values.some(v=>Math.abs(Number(v.toFixed(digits))-v)>.05*step))digits++;
      return v=>large?fmt(v/1e3,{digits:0})+'k':fmt(v,{digits});
    };
    const xLabel=axis(ticks),yLabel=axis(levels);
    const grid=levels.map(v=>`<path d="M62 ${y(v)}H568" class="stage-grid"/><text x="54" y="${y(v)+4}" text-anchor="end">${esc(yLabel(v))}</text>`).join('')+ticks.map(v=>`<text x="${x(v)}" y="284" text-anchor="middle">${esc(xLabel(v))}</text>`).join('');
    const paths=p.curves.map((c,index)=>{
      const xs=c.x||p.x,step=c.step===undefined?p.step:c.step;
      const d=c.values.map((v,i)=>i===0?`M${x(xs[i])} ${y(v)}`:step?`H${x(xs[i])}V${y(v)}`:`L${x(xs[i])} ${y(v)}`).join(' ');
      return `<path d="${d}" fill="none" stroke="${c.color||colors[index%colors.length]}" stroke-width="2.6" ${c.dash?'stroke-dasharray="7 4"':''}/>`;
    }).join('');
    const markers=(Array.isArray(p.markers)?p.markers:[]).filter(m=>m&&Number.isFinite(m.x)&&Number.isFinite(m.y)&&m.x>=xMin&&m.x<=xMax&&m.y>=low&&m.y<=high).map(m=>`<g data-plot-marker><title>${esc(m.label||'Selected point')}</title><circle cx="${x(m.x)}" cy="${y(m.y)}" r="5" fill="#67359b" stroke="#fff" stroke-width="2"/></g>`).join('');
    svg.setAttribute('viewBox','0 0 600 320');
    svg.innerHTML=`<title>${esc(p.y_unit)} ${words('随','versus')} ${esc(p.x_unit)}</title><g class="stage-svg-text">${grid}<text x="62" y="24">${window.ECE685StageDiagrams.labelText(plotLabel(p.y_unit))}</text><text x="568" y="310" text-anchor="end">${window.ECE685StageDiagrams.labelText(plotLabel(p.x_unit))}</text></g><path d="M62 46V263H568" class="stage-axis"/>${paths}${markers}`;
  }
  function legend(el,p){
    el.replaceChildren(...p.curves.map((curve,i)=>{
      const item=document.createElement('span');item.className='stage-curve-key';const label=plotLabel(curve.name);
      for(const part of label.split(/([A-Za-z]+_\{[A-Za-z0-9]+\})/)) {
        const symbol=part.match(/^([A-Za-z]+)_\{([A-Za-z0-9]+)\}$/);
        if(!symbol){item.append(part);continue;}
        const variable=document.createElement('var'),index=document.createElement('sub');
        index.textContent=symbol[2];variable.append(symbol[1],index);item.append(variable);
      }
      item.style.setProperty('--curve-color',curve.color||colors[i%colors.length]);
      if(curve.dash)item.classList.add('stage-curve-key--dashed');
      return item;
    }));
  }
  function diagram(svg,r){
    const d=window.ECE685StageDiagrams.render(kind,r,zh?'zh':'en');
    svg.setAttribute('viewBox',d.viewBox);svg.innerHTML=d.markup;
  }
  function render(){
    all('[data-stage-param]').forEach(input=>{if(document.activeElement!==input)input.value=state[input.dataset.stageParam];});
    all('[data-stage-value]').forEach(el=>{const c=config.controls.find(c=>c.key===el.dataset.stageValue),[mantissa,exponent='0']=String(c.step||1).split('e'),digits=Math.max(0,(mantissa.split('.')[1]||'').length-Number(exponent));el.textContent=fmt(state[c.key],{digits:Math.min(digits,c.digits??number.decimals(state[c.key]))})+' '+c.unit;});
    try{
      result=model.solve(kind,state);find('.stage-live-results').hidden=false;find('[data-stage-status]').dataset.state='ready';
      find('[data-stage-status]').textContent=words('当前输入已计算。先解释变化，再展开中间量核查。','Calculated. Explain the change, then inspect intermediate values and checks.');
      if(result.iteration){const it=result.iteration;const run=it.converged?words('完整运行在第 '+result.metrics.run_sweeps+' 次迭代收敛。','The full run converges at iteration '+result.metrics.run_sweeps+'.'):words('运行达到迭代上限，未收敛。','The run reached the maximum number of iterations without convergence.');find('[data-stage-status]').textContent=words('显示迭代次数 ','Displaying iteration ')+it.selected_sweep+' · '+(it.selected_converged?words('此状态通过判据。','this state passes the test.'):words('此状态尚未被接受。','this state is not accepted.'))+' '+run+' '+words('超出已完成历史的迭代次数会显示最后状态。','An iteration number beyond the completed history shows the last state.');}
      if(result.trace){const t=result.trace;find('[data-stage-status]').textContent=words('显示修正次数 ','Displayed correction ')+t.selected_step+' · '+(t.selected_converged?words('此状态方程通过判据。','This state passes the equation test.'):words('此状态尚未被接受。','This state is not accepted.'))+' '+(t.converged?words('运行达到方程容差。','Run reaches equation tolerance.'):words('运行达到上限，未收敛。','The run reached the maximum number of corrections without convergence.'))+' '+words('最终PV能力：','Final PV capability: ')+(t.capability_ok?words('通过。','within bounds.'):words('越限，必须重新分类求解。','outside bounds; reclassification is required.'));}
      config.metrics.forEach(m=>{find(`[data-stage-metric="${m.key}"]`).textContent=fmt(result.metrics[m.key],m)+(result.metrics[m.key]===null?'':' '+m.unit);});
      diagram(find('[data-stage-diagram]'),result);
      all('[data-stage-plot]').forEach(svg=>{const i=Number(svg.dataset.stagePlot),p=result.plots[i];svg.closest('figure').hidden=!p;if(p){chart(svg,p);legend(find(`[data-stage-legend="${i}"]`),p);}});
      const rounded=(_,v)=>typeof v==='number'?number.round(v):v;
      const rows=Object.entries(result.metrics).map(([name,value])=>`${name} = ${value===null?'undefined':fmt(value,config.metrics.find(m=>m.key===name))}`);
      if(result.phasors)Object.entries(result.phasors).forEach(([name,z])=>rows.push(`${name} = ${fmt(z.re)} + j(${fmt(z.im)}) ; |·| = ${fmt(z.rms)} ; angle = ${fmt(z.angle_deg)}°`));
      rows.push('\n'+words('数值核查','Numerical checks'));
      Object.entries(result.checks).forEach(([name,value])=>rows.push(`${name} = ${Number(value)===0?'0':Number(value).toExponential(3)}`));
      if(result.annual)rows.push('\n'+words('L04 年曲线边界 h','L04 annual curve boundaries h')+': '+result.annual.hours.join(', '),'net load MW: '+result.annual.net_load.join(', '));
      if(result.network){
        const z=value=>`${fmt(value.re)} ${value.im<0?'-':'+'} j${fmt(Math.abs(value.im))}`;
        rows.push('\nYbus / pu (bus order 1, 2, 3)',...result.network.ybus.map(row=>row.map(z).join(' | ')));
        result.network.currents.forEach((value,i)=>rows.push(`I${i+1} = ${z(value)} pu; S${i+1} = ${z(result.network.powers[i])} pu`));
        rows.push(result.trace?words('所选Newton状态；方程接受与PV能力分别检查。','Selected Newton state; equation acceptance and PV capability are separate.'):result.nr?words('Newton 修正前的试探状态；只评估一次修正。','Trial state before Newton correction; one correction is evaluated.'):result.iteration?words('GS 所选迭代状态；是否通过判据请查看状态提示。','Selected GS iteration state; see the status for acceptance.'):result.operating?words('已求解运行点；求解变量为 theta2、theta3、|V3|。','Solved operating point; voltage unknowns are theta2, theta3 and |V3|.'):words('试探电压求值；指定功率不平衡量尚未求解。','Trial-voltage evaluation; specified power mismatches have not been solved.'));
      }
      if(result.iteration){rows.push('\n'+words('完整迭代历史：迭代次数 / 母线类型 / 最大功率不平衡量','Complete history: iteration / bus type / maximum power mismatch'),...result.iteration.history.map(s=>`${s.sweep} / ${s.mode} / ${s.norm.toExponential(3)} pu`),'\n'+words('所选迭代中的各次更新','Bus updates in the selected iteration'),JSON.stringify(result.iteration.selected_visits,rounded,2));}
      if(result.trace)rows.push('\nCompleted Newton history',JSON.stringify(result.trace,rounded,2));
      if(result.nr)rows.push('\nNewton: rows P2,P3,Q3; columns theta2,theta3,v3 (radians, radians, pu)',JSON.stringify(result.nr,rounded,2));
      find('[data-stage-checks]').textContent=rows.join('\n');
      if(runner){runner.markStale();runner.redraw();}
    }catch(error){result=null;find('.stage-live-results').hidden=true;find('[data-stage-status]').dataset.state='error';find('[data-stage-status]').textContent=words('输入尚不相容，请核对读数：','Inconsistent inputs; check the readings: ')+error.message;if(runner){runner.markStale();runner.redraw();}}
  }
  all('[data-stage-param]').forEach(input=>input.addEventListener('input',()=>{
    if(input.value===''){state[input.dataset.stageParam]=null;result=null;find('[data-stage-status]').textContent=words('请输入完整数值。','Enter a complete number.');find('.stage-live-results').hidden=true;if(runner){runner.markStale();runner.redraw();}return;}
    state[input.dataset.stageParam]=typeof model.defaults[kind][input.dataset.stageParam]==='number'?Number(input.value):input.value;render();
  }));
  find('[data-stage-reset]').addEventListener('click',()=>{state={...model.defaults[kind]};all('[data-stage-param]').forEach(input=>{input.value=state[input.dataset.stageParam];});render();});
  render();

  function validResult(r){
    if(!r||r.module!==kind||!r.metrics||!r.parameters||!Array.isArray(r.plots)||!r.plots.length)return false;
    if(!config.metrics.every(m=>r.metrics[m.key]===null||Number.isFinite(r.metrics[m.key])))return false;
    return r.plots.every(p=>Array.isArray(p.x)&&p.x.length>=2&&p.x.length<=10000&&p.x.every((v,i)=>Number.isFinite(v)&&(i===0||v>p.x[i-1]))&&
      Array.isArray(p.curves)&&p.curves.length>0&&p.curves.length<=8&&p.curves.every(c=>Array.isArray(c.values)&&c.values.length===p.x.length&&c.values.every(Number.isFinite))&&typeof p.x_unit==='string'&&typeof p.y_unit==='string');
  }
  const networkLabel=kind==='power-flow-nr-worked'?'Completed Newton history; inspect trace acceptance and capability separately.':kind==='power-flow-nr'?'One undamped Newton correction, fixed bus types; inspect the nr result for f, J, dx and the new residual.':kind==='power-flow-gs'?'Selected GS iteration state; inspect iteration.converged and iteration.selected_converged separately.':kind==='power-flow-operating'?'Solved operating point; independent lossless-line inputs do not change the network.':'Trial-voltage evaluation; not a solved operating point.';
  const figures=kind==='line-terminal'?', 6 if name.endswith("_kv") else 4':'';
  const baseline=`# ${practiceId} companion model: ${kind}. case contains a fresh control snapshot.\n# Edit an input before solve(case), then inspect the checks.\nresult = solve(case)\n${figures?'# Six figures separate the nominal pi and distributed-parameter voltages; four suffice elsewhere.\n':''}for name, value in result["metrics"].items():\n    print(name, "=", show(value${figures}))\nprint("\\nNumerical checks:")\nfor name, value in result["checks"].items():\n    print(name, "=", show(value))`+(kind.startsWith('power-flow-')?'\nprint("Ybus / pu; bus order 1, 2, 3:")\nfor row in result["network"]["ybus"]:\n    print("  ".join(show(z["re"]) + " + j(" + show(z["im"]) + ")" for z in row))\nprint("'+networkLabel+'")':'');
  const scan=`# Vary one parameter; retain the original control case.\nscan_case = dict(case)\nfor value in ${JSON.stringify(config.code_values)}:\n    scan_case["${config.code_key}"] = value\n    result = solve(scan_case)\n    print("${config.code_key} =", value)\n    for name, metric in result["metrics"].items():\n        print("   ", name, "=", show(metric${figures}))\n    print("    Checks:", ", ".join(name + " = " + show(check) for name, check in result["checks"].items()))\n# The figure shows the last scanned case, alongside current controls.`;
  if(window.CoursePythonRunner){
    const codeRoot=find('#stage-python'),summary=find('[data-stage-code-summary]');
    runner=window.CoursePythonRunner({root:codeRoot,snapshot:()=>({module:kind,...state}),sample:baseline,zh,filename:'ece685_'+kind+'_experiment.py',acceptResult:validResult,
      invalidLabel:words('没有当前模块的可绘制结果。请检查 result = solve(case) 与图形数组。','No plottable result for this module. Check result = solve(case) and the plot arrays.'),
      drawResult(svg,r){
        const py=r.plots[0],ref=result&&result.plots[0],compatible=ref&&py.x_unit===ref.x_unit&&py.y_unit===ref.y_unit;
        // Keep each original time grid; do not extrapolate a shorter Python run.
        const curves=py.curves.map((c,i)=>({...c,x:py.x,step:py.step,color:colors[i],name:'Python: '+c.name}));
        if(compatible)ref.curves.forEach((c,i)=>curves.push({...c,x:ref.x,step:ref.step,color:colors[i],dash:true,name:'reference: '+c.name}));
        const combined={x:py.x,x_unit:py.x_unit,y_unit:py.y_unit,zero_base:py.zero_base,curves,markers:Array.isArray(py.markers)?py.markers:[]};
        chart(svg,combined);summary.hidden=false;
        const differences=Object.keys(model.defaults[kind]).filter(k=>r.parameters[k]!==state[k]).map(k=>k+'='+shown(r.parameters[k]));
        summary.textContent=words('实线：上次 Python；同色虚线：当前参考。','Solid: last Python run; same-color dashed: current reference.')+' '+
          (!compatible?(ref?words('单位不同，图中只绘制 Python 结果。','Units differ; this plot shows only Python. '):words('当前输入未产生有效参考，图中只绘制 Python 结果。','Current inputs have no valid reference; this plot shows only Python. ')):'')+
          config.metrics.slice(0,3).map(m=>courseText(text(m.label)).textContent+' = '+fmt(r.metrics[m.key],m)+' '+m.unit).join(' · ')+' '+
          words('输入差异：','Input differences: ')+(differences.length?differences.join(', '):words('无','none'));
      }});
    new MutationObserver(()=>{summary.hidden=codeRoot.querySelector('.bf-code-result').hidden;}).observe(codeRoot.querySelector('.bf-code-result'),{attributes:true,attributeFilter:['hidden']});
    function edited(){const status=codeRoot.querySelector('[data-code-status]');if(status.dataset.state!=='running'){status.dataset.state='edited';status.textContent=words('代码已改变；再次运行以更新结果。','Code changed; run again to update the result.');}}
    all('[data-stage-code-example]').forEach(button=>button.addEventListener('click',()=>{codeRoot.querySelector('[data-experiment-editor]').value=button.dataset.stageCodeExample==='scan'?scan:baseline;edited();}));
    ['[data-experiment-editor]','[data-solver-editor]'].forEach(s=>codeRoot.querySelector(s).addEventListener('input',edited));
    ['[data-code-reset]','[data-solver-reset]'].forEach(s=>codeRoot.querySelector(s).addEventListener('click',edited));
  }
  const plain=b=>({en:courseText(b.en).textContent,zh:courseText(b.zh).textContent});
  const reportPractice=items=>document.dispatchEvent(new CustomEvent('ece685:practice',{detail:{lecture:practiceId,passed:numericPassed&&quizPassed,items}}));
  // The tutor can read the current experiment once it differs from the published example.
  window.ECE685Experiment=()=>{
    const language=zh?'zh':'en',codeRoot=find('#stage-python');
    let python=null;
    try{const r=JSON.parse(codeRoot?.dataset.result||'null');if(validResult(r))python=r;}catch(_){/* No completed Python run. */}
    if(!python&&config.controls.every(c=>state[c.key]===model.defaults[kind][c.key]))return null;
    const scalar=v=>Number.isFinite(v)||(typeof v==='string'&&/^[\w .+-]{1,40}$/.test(v));
    const inputs=config.controls.filter(c=>scalar(state[c.key])).map(c=>({key:c.key,label:plain(c.label)[language],value:state[c.key],unit:c.unit||'',default:state[c.key]===model.defaults[kind][c.key]}));
    const results=metrics=>config.metrics.map(m=>({key:m.key,label:plain(m.label)[language],value:metrics[m.key]??null,unit:m.unit||''}));
    return {model:kind,inputs,results:result?results(result.metrics):[],
      python:python&&{changed_inputs:config.controls.filter(c=>scalar(python.parameters[c.key])&&python.parameters[c.key]!==state[c.key]).map(c=>({key:c.key,value:python.parameters[c.key]})),results:results(python.metrics)}};
  };
  window.ECE685Experiment.digits=Object.fromEntries([...config.controls,...config.metrics].filter(x=>x.digits!==undefined).map(x=>[x.key,x.digits]));
  function completion(){
    if(!numericPassed||!quizPassed)return;
    if(!passed.includes(practiceId)){passed.push(practiceId);try{localStorage.setItem(key,JSON.stringify(passed));}catch(_){canSave=false;}}
    progress();find('[data-stage-completion]').textContent=words('数值与理解检查均已通过。继续解释模型假设与代码改动，再进入下一讲。','Numerical and understanding checks passed. Explain the assumptions and code edit, then continue to the next lecture.')+
      (!canSave?words(' 当前浏览器无法保存记录。',' This browser cannot save the record.'):'');
  }
  function feedback(form,message,correct){const el=form.querySelector('[data-stage-feedback]');el.replaceChildren(message);el.dataset.correct=String(correct);}
  const expected=model.solve(kind).metrics;
  find('[data-stage-practice]').addEventListener('submit',event=>{
    event.preventDefault();const form=event.currentTarget,data=new FormData(form),items=[];let count=0;
    // Jekyll reads JSON data through YAML; a value such as 1e-05 can reach
    // the rendered config as a string. Normalize before adding roundoff slack.
    config.practice.forEach(item=>{const raw=data.get(item.key),value=Number(raw),tolerance=Number(item.tolerance),ok=raw!==null&&raw.trim()!==''&&Number.isFinite(value)&&Number.isFinite(tolerance)&&tolerance>=0&&Math.abs(value-expected[item.key])<=tolerance+1e-12;if(ok)count++;items.push({key:item.key,label:plain(item.label),answer:`${raw} ${item.unit||''}`.trim(),ok});
      form.querySelector(`[name="${item.key}"]`).setAttribute('aria-invalid',String(!ok));
      find(`[data-stage-answer-feedback="${item.key}"]`).replaceChildren(ok?words('正确','Correct'):courseText(text(item.hint)));});
    numericPassed=count===config.practice.length;feedback(form,`${count} / ${config.practice.length} `+words('正确。','correct. ')+(numericPassed?words('再完成理解检查。','Complete the understanding check.'):words('按提示修正；分步解答已解锁。','Revise using the hints; worked steps are available.')),numericPassed);
    find('[data-stage-solution]').hidden=false;completion();reportPractice(items);
  });
  find('[data-stage-quiz]').addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget,value=new FormData(form).get('stage-quiz');quizPassed=value===config.quiz.correct;feedback(form,courseText(text(config.quiz.feedback[Number(value)])),quizPassed);completion();
    reportPractice([{key:'concept',label:plain(config.quiz.question),answer:plain(config.quiz.choices.find(c=>c.value===value).label)[zh?'zh':'en'],ok:quizPassed}]);});
})();
