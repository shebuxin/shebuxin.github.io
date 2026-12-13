const test=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs');
const model=require('../assets/js/ece685-stage-model.js');
const number=require('../assets/js/ece685-number.js');
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);

test('source data, accounting signs, daily energy, reserve, and cost crossovers',()=>{
  const o=model.solve('overview');near(o.metrics.generator_mw,84);near(o.metrics.generator_mvar,27);
  const compensated=model.solve('overview',{shunt_mvar:20});near(compensated.metrics.generator_mvar,17);near(compensated.metrics.generator_mw,84);
  near(model.solve('overview',{transmission_kv:69}).metrics.transmission_current_a,2*o.metrics.transmission_current_a);
  Object.values(o.checks).forEach(v=>near(v,0));
  const g=model.solve('generation');near(g.metrics.energy_mwh,77960);near(g.metrics.capacity_target_mw,5037);near(g.metrics.capacity_gap_mw,187);
  near(g.metrics.crossover_hours,67000/14.851);assert.equal(g.metrics.cc_units,4);assert.equal(g.metrics.gt_units_load,6);assert.equal(g.metrics.extra_gt_prm,3);near(g.metrics.mix_accredited_mw,4871);
  const zeroCredit=model.solve('generation',{wind_credit:0,solar_credit:0});near(zeroCredit.metrics.extra_gt_prm,7);near(zeroCredit.metrics.mix_accredited_mw,4915);
  assert.ok(g.metrics.mix_accredited_mw>=g.metrics.annual_target_mw);
  for(const c of [{gt_variable:26.05},{cc_variable:100,cc_fixed:1},{wind_mw:5000,solar_mw:5000},{wind_credit:1,solar_credit:1}]){
    const r=model.solve('generation',c);assert.equal(r.checks.annual_load_covered,1);assert.equal(r.checks.reserve_met,1);near(r.checks.sorted_energy_difference,0);
  }
  assert.equal(model.solve('generation',{gt_variable:26.05}).metrics.crossover_hours,null);
  const p=g.plots[0], energy=p.curves.map(c=>p.x.slice(0,-1).reduce((s,x,i)=>s+c.values[i]*(p.x[i+1]-x),0));
  energy.forEach(e=>near(e,77960));
});

test('single-phase average instantaneous power and capacitor correction',()=>{
  const r=model.solve('single-phase');near(r.metrics.p_w,1200*Math.cos(50*Math.PI/180));near(r.metrics.q_var,1200*Math.sin(50*Math.PI/180));
  near(r.metrics.corrected_pf,.95);near(r.metrics.capacitance_uf,122.62828753516744);
  const samples=r.plots[1].curves[0].values.slice(0,-1);near(samples.reduce((s,x)=>s+x,0)/samples.length,r.metrics.p_w);
  const leading=model.solve('single-phase',{delta_deg:-30});assert.ok(leading.metrics.q_var<0);assert.equal(leading.metrics.capacitor_var,0);
  const met=model.solve('single-phase',{delta_deg:5,target_pf:.95});assert.equal(met.metrics.capacitor_var,0);
  const zero=model.solve('single-phase',{current_rms:0});assert.equal(zero.metrics.pf,null);assert.equal(zero.metrics.corrected_pf,null);
  assert.deepEqual(zero.plots[0].curves.map(c=>c.name),['v / peak']);assert.ok(zero.plots[1].curves.every(c=>c.values.every(v=>v===0)));
});

test('three-phase branch KCL, Y/delta equivalence, sequence, and constant power',()=>{
  const y=model.solve('three-phase'),d=model.solve('three-phase',{connection:'delta'});
  near(y.metrics.p_w,5120);near(y.metrics.q_var,3840);near(d.metrics.line_current_a,3*y.metrics.line_current_a);
  near(d.metrics.p_w,3*y.metrics.p_w);near(y.phasors.Vab.angle_deg,30);
  const equivalent=model.solve('three-phase',{connection:'delta',resistance:60,reactance:45});near(equivalent.metrics.line_current_a,y.metrics.line_current_a);near(equivalent.metrics.p_w,y.metrics.p_w);
  const reverse=model.solve('three-phase',{sequence:'acb'});near(reverse.phasors.Vab.angle_deg,-30);near(reverse.metrics.p_w,y.metrics.p_w);
  for(const r of [y,d,equivalent,reverse]){near(r.metrics.neutral_current_a,0);near(r.checks.instantaneous_power_ripple,0,1e-8);near(r.checks.real_power_balance,0);}
});

test('transformer winding versus bank ratios and independent OC/SC recovery',()=>{
  for(const h of ['wye','delta'])for(const l of ['wye','delta']){
    const r=model.solve('transformers',{h_connection:h,l_connection:l}),factor=(h==='wye'?Math.sqrt(3):1)/(l==='wye'?Math.sqrt(3):1);
    near(r.metrics.line_ratio,10*factor);near(r.checks.ideal_bank_power,0);near(r.checks.ampere_turn_ratio,0);
  }
  const r=model.solve('transformers');near(r.metrics.rc_lv_ohm,480);near(r.metrics.xm_lv_ohm,240/Math.sqrt(4-.25));
  const z=Math.hypot(r.metrics.req_hv_ohm,r.metrics.xeq_hv_ohm);near(z,120/4.1667);
  near(4.1667**2*r.metrics.req_hv_ohm,180);near(240**2/r.metrics.rc_lv_ohm,120);near(r.metrics.rc_hv_ohm,48000);
  assert.throws(()=>model.solve('transformers',{oc_w:500}));assert.throws(()=>model.solve('transformers',{sc_w:1000}));
  const off=model.solve('transformers',{loading:0,core_kw:0});assert.equal(off.metrics.efficiency_percent,null);assert.ok(off.plots[1].x[0]>0);
  assert.equal(model.solve('transformers',{loading:0,core_kw:30}).metrics.efficiency_percent,0);
});

test('coherent single/three-phase bases, referral, base changes, and physical recovery',()=>{
  const a=model.solve('per-unit'),b=model.solve('per-unit',{s_base_mva:50}),c=model.solve('per-unit',{v_base_h_kv:276});
  near(a.metrics.z_base_l_ohm,1.9044);near(b.metrics.z_pu_re,a.metrics.z_pu_re/2);near(c.metrics.z_pu_im,a.metrics.z_pu_im/4);
  const single=model.solve('per-unit',{system:'single-phase'});near(single.metrics.i_base_l_a,Math.sqrt(3)*a.metrics.i_base_l_a);
  for(const r of [a,b,c,single]){near(r.metrics.recovered_z_re_ohm,1);near(r.metrics.recovered_z_im_ohm,4);Object.values(r.checks).forEach(v=>near(v,0));}
  near(a.metrics.physical_s_mva,b.metrics.physical_s_mva);near(a.metrics.physical_s_mva,c.metrics.physical_s_mva);
});

test('knowledge models retain their practice and exclude the removed assessment model',()=>{
  assert.throws(()=>model.solve('exam-review'),/Unknown teaching module/);
  const config=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../_data/ece685_stage_one.json')));
  assert.equal(config.modules.length,19);assert.deepEqual(config.modules.map(m=>m.id),Object.keys(model.defaults));
  assert.deepEqual(config.modules[4].extension,['L17','L18']);
  for(const m of config.modules){const baseline=model.solve(m.id);for(const a of m.practice)assert.ok(Number.isFinite(baseline.metrics[a.key]));assert.equal(m.quiz.choices.length,3);}
});

test('fixed practice accepts rounded reference answers in the displayed units',()=>{
  // In each row the names are the scored quantities, independent of the order in the form.
  const answers={
    overview:{generator_mw:84,generator_mvar:27,net_load_mvar:20},
    generation:{energy_mwh:77960,capacity_gap_mw:187,crossover_hours:4511.481},
    'single-phase':{p_w:771.345,q_var:919.253,capacitance_uf:122.628},
    'three-phase':{branch_voltage:230.940,line_current_a:9.238,p_w:5120},
    transformers:{l_line_kv:13.8,rc_lv_ohm:480,req_hv_ohm:10.368},
    'per-unit':{z_base_l_ohm:1.9044,z_pu_re:0.525100,i_base_l_a:4183.698},
    'transformer-banks':{l_line_kv:7.96743,delta_lh_deg:-30,l_line_a:4347.826},
    'transformer-network':{winding_ratio:5.77350,z_pu_im:0.15,z_l_delta_re_ohm:0.057132},
    'line-conductor':{resistance_ohm_km:0.0725517,reactance_ohm:57.4291,loop_resistance_ohm:17.5141},
    'line-inductance':{gmd_m:6.214465,inductance_mh_km:1.269174,reactance_ohm:57.7514},
    'line-capacitance':{capacitance_nf_km:9.126699,charging_current_a:33.08822,capacitive_mvar:7.908847},
    'line-bundles':{resistance_ohm:2.2176,reactance_pu:0.01906854,susceptance_pu:1.406405},
    'line-terminal':{short_kv:500,nominal_pi_kv:506.80,distributed_kv:506.78},
    'power-flow-balance':{p3_pu:-0.318857,q3_pu:-0.220698,mismatch_p_pu:-0.581143},
    'power-flow-ybus':{y11_re:6.015727,y12_im:15.290520,p3_pu:-0.318857},
    'power-flow-operating':{v3_mag:0.964414,pg1_mw:37.88548,qg2_mvar:-16.16487,real_loss_mw:2.88548},
    'power-flow-gs':{selected_mismatch_pu:0.080047480,visit_q2_mvar:-17.712937,qg2_mvar:-20.519724,run_sweeps:11},
    'power-flow-nr':{scalar_next:1.08333333,scalar_next_residual:0.17361111,coupled_u:2.125,coupled_residual:0.78125},
    'power-flow-nr-worked':{run_steps:2,v3_mag:0.964430645,pg1_mw:37.873990,qg2_mvar:-16.176200}
  };
  for(const mod of require('../_data/ece685_stage_one.json').modules){
    const results=model.solve(mod.id).metrics;
    for(const item of mod.practice){
      const reference=answers[mod.id][item.key];
      assert.ok(Math.abs(results[item.key]-reference)<=item.tolerance,mod.id+' '+item.key);
    }
    if(mod.id==='line-terminal'){
      for(const [key,other] of [['nominal_pi_kv','distributed_kv'],['distributed_kv','nominal_pi_kv']]){
        const tolerance=mod.practice.find(item=>item.key===key).tolerance;
        assert.ok(Math.abs(results[key]-answers[mod.id][other])>tolerance);
      }
    }
  }
});

test('practice accepts what the page displays, and answers worked from the displayed inputs',()=>{
  const shown=(value,digits)=>digits===undefined?number.round(value):Number(value.toFixed(digits));
  for(const mod of require('../_data/ece685_stage_one.json').modules){
    const inputs={...model.defaults[mod.id]},exact=model.solve(mod.id).metrics;
    for(const [key,value] of Object.entries(inputs))if(typeof value==='number')inputs[key]=shown(value,mod.controls.find(c=>c.key===key)?.digits);
    if(mod.id==='generation')inputs.gt_variable=40.901; // Printed in full: the crossover depends on a small cost difference.
    const worked=model.solve(mod.id,inputs).metrics;
    for(const item of mod.practice){
      const digits=mod.metrics.find(metric=>metric.key===item.key)?.digits;
      for(const value of [exact,worked])assert.ok(Math.abs(shown(value[item.key],digits)-exact[item.key])<=Number(item.tolerance)+1e-12,mod.id+' '+item.key);
    }
  }
});

test('displayed results carry four significant figures',()=>{
  for(const [value,text] of [[84,'84.00'],[362.65684,'362.7'],[999.96,'1,000'],[4347.826,'4,348'],[9.9996,'10.00'],[4.3695,'4.370'],[-0.0793016,'-0.07930'],[0.00088704,'0.0008870'],[3.65317e-9,'3.653 × 10⁻⁹'],[2.4e-15,'0'],[0,'0']])
    assert.equal(number.result(value),text);
  assert.equal(number.result(2.498e-15,{residual:true}),'2.498 × 10⁻¹⁵');
  assert.equal(number.result(506.795548,{digits:3}),'506.796');assert.equal(number.result(77960,{digits:0}),'77,960');
  assert.equal(number.input(138),'138');assert.equal(number.input(0.01722441),'0.01722');
  const config=require('../_data/ece685_stage_one.json');
  const long=JSON.stringify(config.modules.map(({controls,metrics,code_values,practice,...text})=>[text,practice.map(p=>[p.label,p.hint])])).match(/(?<![\d.])\d+\.\d+(?!\d|\.\d)/g)
    .filter(digits=>digits.replace('.','').replace(/^0+/,'').length>4);
  // Kept on purpose: a cost coefficient, the L26 length and voltages, and balances whose small remainder is the point.
  assert.deepEqual([...new Set(long)].sort(),['128.75','37.885','40.901','500.00','506.78','506.80','54.995','89.985']);
});

test('Python prints the same four figures as the page',()=>{
  const values=Object.keys(model.defaults).flatMap(id=>Object.values(model.solve(id).metrics)).filter(value=>value!==null&&Math.abs(value)>=1e-4);
  const code='import sys,json\nsys.path.insert(0,"assets/code")\nsys.dont_write_bytecode=True\nimport ece685_stage_one as a,l05_phasors as b\nv=json.load(sys.stdin)\nprint(json.dumps([[a.show(x) for x in v],[b.show(x) for x in v],a.show(506.795548,6),a.show(None),a.show(0)]))';
  const run=spawnSync('python3',['-c',code],{cwd:path.resolve(__dirname,'..'),input:JSON.stringify(values),encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
  const [stage,phasor,six,none,zero]=JSON.parse(run.stdout),page=values.map(value=>number.result(value).replaceAll(',',''));
  assert.deepEqual(stage,page);assert.deepEqual(phasor,page);assert.deepEqual([six,none,zero],['506.796','undefined','0']);
});

test('course control defaults lie on the HTML input grids',()=>{
  const config=require('../_data/ece685_stage_one.json');
  for(const mod of config.modules)for(const control of mod.controls){
    if(control.type==='select')continue;
    const value=model.defaults[mod.id][control.key];
    assert.ok(value>=control.min && value<=control.max,mod.id+' '+control.key);
    if(control.step==='any')continue;
    const ticks=(value-control.min)/control.step;
    assert.ok(Math.abs(ticks-Math.round(ticks))<1e-6,mod.id+' '+control.key);
  }
});

test('original L02 and L06–07 slide conditions reproduce the classroom answers',()=>{
  const balance=model.solve('overview',{load_mw:90,shunt_mvar:12,line_loss_mw:2,line_mvar:8,transformer_mvar:4});
  near(balance.metrics.generator_mw,93);near(balance.metrics.generator_mvar,30);
  const ac=model.solve('single-phase',{voltage_rms:240,current_rms:24,delta_deg:Math.acos(.8)*180/Math.PI});
  near(ac.metrics.p_w,4608);near(ac.metrics.q_var,3456);
  near(ac.metrics.current_after_a,4608/(240*.95));
});

test('invalid input and incompatible type choices are rejected',()=>{
  for(const [id,p] of [['overview',{transmission_kv:0}],['generation',{hours:9000}],['generation',{wind_credit:2}],['single-phase',{target_pf:1.1}],['three-phase',{resistance:0,reactance:0}],['three-phase',{connection:'bad'}],['transformers',{turns_ratio:0}],['per-unit',{system:'bad'}]])assert.throws(()=>model.solve(id,p));
  for(const id of Object.keys(model.defaults)){const number=Object.keys(model.defaults[id]).find(k=>typeof model.defaults[id][k]==='number');for(const value of [NaN,Infinity,'10',true])assert.throws(()=>model.solve(id,{[number]:value}));}
});

test('L17 reproduces the source example and fixed-dot delta joining displacements',()=>{
  const r=model.solve('transformer-banks');near(r.metrics.l_line_kv,138/(Math.sqrt(3)*10));
  near(r.metrics.l_line_a,60000/(Math.sqrt(3)*r.metrics.l_line_kv));near(r.metrics.phase_mva,20);
  const cases=[['wye','wye','abc','abc',0],['wye','delta','abc','abc',-30],['wye','delta','abc','acb',30],
    ['delta','wye','abc','abc',30],['delta','wye','acb','abc',-30],
    ['delta','delta','abc','abc',0],['delta','delta','acb','acb',0],
    ['delta','delta','abc','acb',60],['delta','delta','acb','abc',-60]];
  for(const [h_connection,l_connection,h_delta_order,l_delta_order,angle] of cases){
    const b=model.solve('transformer-banks',{h_connection,l_connection,h_delta_order,l_delta_order});
    near(b.metrics.delta_lh_deg,angle);near(b.phasors.Vab_L.angle_deg,angle);
    Object.values(b.checks).forEach(x=>near(x,0));
    near(b.metrics.line_ratio,10*(h_connection==='wye'?Math.sqrt(3):1)/(l_connection==='wye'?Math.sqrt(3):1));
  }
  assert.throws(()=>model.solve('transformer-banks',{h_delta_order:'invalid'}));
});

test('revised L17 slide 26 standard connections preserve voltage/current ratios and both mixed banks lag',()=>{
  for(const [h_connection,l_connection,h_delta_order,l_delta_order,ratio,angle] of [
    ['wye','wye','abc','abc',10,0],
    ['wye','delta','abc','abc',10*Math.sqrt(3),-30],
    ['delta','wye','acb','abc',10/Math.sqrt(3),-30],
    ['delta','delta','acb','acb',10,0]
  ]){
    const r=model.solve('transformer-banks',{h_connection,l_connection,h_delta_order,l_delta_order});
    near(r.metrics.line_ratio,ratio);near(r.metrics.h_line_a/r.metrics.l_line_a,1/ratio);
    near(r.metrics.delta_lh_deg,angle);Object.values(r.checks).forEach(value=>near(value,0));
  }
});

test('L18 preserves ohms across bases and conserves complex power with directional taps',()=>{
  const r=model.solve('transformer-network');near(r.metrics.winding_ratio,10/Math.sqrt(3));
  near(r.metrics.z_pu_re,.01);near(r.metrics.z_pu_im,.15);near(r.metrics.z_h_re_ohm,1.9044);
  near(r.metrics.z_h_im_ohm,28.566);near(r.metrics.z_l_delta_re_ohm,.057132);
  near(r.metrics.l_line_kv,13.8);near(r.metrics.l_angle_deg,-30);
  const tap=model.solve('transformer-network',{tap:1.05});near(tap.metrics.l_line_kv,13.8/1.05);near(tap.metrics.l_angle_deg,-30);
  const a=model.solve('transformer-network',{tap:1.05,loading:1}),b=model.solve('transformer-network',{tap:1.05,loading:1,s_base_mva:50});
  for(const m of ['z_h_re_ohm','z_h_im_ohm','z_l_delta_re_ohm','l_line_kv','h_line_a','l_line_a','series_loss_mw'])near(a.metrics[m],b.metrics[m]);
  for(const x of [a,b,tap])Object.values(x.checks).forEach(v=>near(v,0));
  near(a.metrics.series_loss_mw,.006*60);assert.ok(a.metrics.l_line_kv<tap.metrics.l_line_kv);
  near(a.phasors.IL_pu.angle_deg,a.phasors.IH_pu.angle_deg-30);
  assert.throws(()=>model.solve('transformer-network',{tap:0}));
});

test('standard-library Python matches every module, its plots, and boundary cases',()=>{
  const cases=Object.keys(model.defaults).map(module=>({module}));
  cases.push({module:'overview',shunt_mvar:80,transmission_kv:69},{module:'generation',cc_fixed:1,cc_variable:100},{module:'generation',gt_variable:26.05},
    {module:'single-phase',delta_deg:-50},{module:'single-phase',current_rms:0},{module:'three-phase',connection:'delta',sequence:'acb'},
    {module:'transformers',h_connection:'delta',l_connection:'wye'},{module:'transformers',loading:0,core_kw:0},
    {module:'per-unit',system:'single-phase',s_base_mva:50},
    {module:'transformer-banks',h_connection:'delta',l_connection:'delta',h_delta_order:'acb',l_delta_order:'abc'},
    {module:'transformer-banks',l_delta_order:'acb'},
    {module:'transformer-network',tap:1.05,loading:1},
    {module:'transformer-network',tap:.9,loading:1.2,power_factor:.6,s_base_mva:50});
  const program=`import sys, json, importlib.util
sys.dont_write_bytecode = True
s=importlib.util.spec_from_file_location('models',sys.argv[1])
m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
try:
    m.solve({'module':'exam-review'})
except ValueError:
    pass
else:
    raise AssertionError('Removed assessment model is still available')
print(json.dumps([m.solve(c) for c in json.load(sys.stdin)],allow_nan=False))
`;
  const py=spawnSync(process.env.PYTHON||'python3',['-c',program,path.resolve(__dirname,'../assets/code/ece685_stage_one.py')],{input:JSON.stringify(cases),encoding:'utf8',maxBuffer:6*1024*1024});
  assert.equal(py.status,0,py.stderr);const results=JSON.parse(py.stdout);
  function compare(a,b,where=''){if(typeof a==='number')near(a,b,(where.startsWith('power-flow-gs.')||where.startsWith('power-flow-nr-worked.'))&&(where.includes('.plots.0.curves.0.values.')||where.endsWith('.plots.0.markers.0.y'))?1e-4:Math.max(1e-8,Math.abs(a)*1e-11));else if(a===null||typeof a==='string'||typeof a==='boolean')assert.equal(a,b);else if(Array.isArray(a)){assert.equal(a.length,b.length);a.forEach((v,i)=>compare(v,b[i],where+'.'+i));}else{assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());Object.keys(a).forEach(k=>compare(a[k],b[k],where+'.'+k));}}
  cases.forEach((c,i)=>{const {module,...p}=c;compare(model.solve(module,p),results[i],module);});
});
