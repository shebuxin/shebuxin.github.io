(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ECE685StageModel=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const defaults={
    overview:{load_mw:80,load_mvar:30,shunt_mvar:10,line_loss_mw:3,line_mvar:5,transformer_loss_mw:1,transformer_mvar:2,transmission_kv:138},
    generation:{demand_scale:1,accredited_mw:4850,prm_percent:15,hours:2000,gt_fixed:217000,gt_variable:40.901,cc_fixed:284000,cc_variable:26.05,wind_mw:500,solar_mw:300,wind_credit:1,solar_credit:1},
    'single-phase':{voltage_rms:120,current_rms:10,delta_deg:50,omega:377,target_pf:0.95},
    'three-phase':{voltage_ll:400,resistance:20,reactance:15,connection:'wye',sequence:'abc',phase_ref_deg:0,omega:377},
    transformers:{h_kv:138,turns_ratio:10,s_mva:30,loading:0.8,power_factor:0.9,h_connection:'wye',l_connection:'wye',r_pu:0.01,x_pu:0.08,core_kw:30,oc_v:240,oc_a:2,oc_w:120,sc_v:120,sc_a:4.1667,sc_w:180},
    'per-unit':{system:'three-phase',s_base_mva:100,v_base_h_kv:138,turns_ratio:10,v_actual_l_kv:13.8,current_a:600,z_re_ohm:1,z_im_ohm:4,power_factor:0.9},
    'transformer-banks':{h_kv:138,turns_ratio:10,s_mva:60,h_connection:'wye',l_connection:'delta',h_delta_order:'abc',l_delta_order:'abc'},
    'transformer-network':{h_kv:138,l_rated_kv:13.8,s_mva:60,s_base_mva:100,r_pu:0.006,x_pu:0.09,tap:1,loading:0,power_factor:0.9},
    'line-conductor':{area_mm2:500,radius_mm:14,spacing_m:6,length_km:120.7008,temperature_c:75,rho20:2.8264e-8,alpha20:.00403,path_factor:1.02,ac_factor:1.03,frequency_hz:60},
    'line-inductance':{spacing_ab_m:4,spacing_bc_m:6,position_angle_deg:0,gmr_mm:10.9,length_km:120.7008,frequency_hz:60},
    'line-capacitance':{spacing_ab_m:4,spacing_bc_m:6,position_angle_deg:0,radius_mm:14,length_km:120.7008,frequency_hz:60,voltage_ll_kv:138,epsilon_r:1},
    'line-bundles':{spacing_ab_m:9.7536,spacing_bc_m:9.7536,position_angle_deg:0,bundle_count:2,bundle_spacing_m:.4572,gmr_mm:17.92224,radius_mm:22.3774,resistance_sub_ohm_km:.0344488188976378,length_km:128.74752,frequency_hz:60,voltage_ll_kv:500,voltage_base_kv:500,s_base_mva:100,circuits:1},
    'power-flow-balance':{v1_re:1.02,v2_re:1,v3_re:.98,v3_im:-.02,angle_ref_deg:0,impedance_scale:1,branch23:1,charging23_pu:0,shunt3_pu:0,tap12:1,shift12_deg:0,load_p_mw:90,load_q_mvar:30},
    'power-flow-ybus':{v1_re:1.02,v2_re:1,v3_re:.98,v3_im:-.02,angle_ref_deg:0,impedance_scale:1,branch23:1,charging23_pu:0,shunt3_pu:0,tap12:1,shift12_deg:0,load_p_mw:90,load_q_mvar:30},
    'power-flow-operating':{v1_mag:1.03,v2_mag:1.01,pg2_mw:55,load_p_mw:90,load_q_mvar:30,impedance_scale:1,line_vi:1.03,line_vk:1,line_x_pu:.2,line_angle_deg:20},
    'power-flow-gs':{sweep:1,load_p_mw:90,load_q_mvar:30,pg2_mw:55,v2_mag:1.01,qmin_mvar:-25,qmax_mvar:50,v3_start:1,start_angle_deg:0,order:0,enforce_limits:1,tolerance_exp:-8,max_sweeps:100},
    'power-flow-nr':{scalar_start:1.5,iteration:0,theta2_deg:0,theta3_deg:0,v3_mag:1},
    'power-flow-nr-worked':{step:2,max_steps:100,tolerance_exp:-3,theta2_deg:0,theta3_deg:0,v3_mag:1},
    'line-terminal':{length_km:128.74752,sending_kv:500,r_rate:.01722441,x_rate:.37027005,b_rate:4.3695},
  };
  Object.values(defaults).forEach(Object.freeze);Object.freeze(defaults);
  const rad=x=>x*Math.PI/180, wrap=x=>((x+180)%360+360)%360-180;
  const polar=(m,a)=>({re:m*Math.cos(rad(a)),im:m*Math.sin(rad(a))});
  const add=(a,b)=>({re:a.re+b.re,im:a.im+b.im}), sub=(a,b)=>({re:a.re-b.re,im:a.im-b.im});
  const mul=(a,b)=>({re:a.re*b.re-a.im*b.im,im:a.re*b.im+a.im*b.re});
  const conj=a=>({re:a.re,im:-a.im}), div=(a,b)=>{const d=b.re*b.re+b.im*b.im;return{re:(a.re*b.re+a.im*b.im)/d,im:(a.im*b.re-a.re*b.im)/d};};
  const describe=z=>({re:z.re,im:z.im,rms:Math.hypot(z.re,z.im),angle_deg:Math.hypot(z.re,z.im)<1e-12?null:wrap(Math.atan2(z.im,z.re)*180/Math.PI)});
  const positive=(p,keys)=>keys.forEach(k=>{if(p[k]<=0)throw Error(k+' must be positive');});
  const nonnegative=(p,keys)=>keys.forEach(k=>{if(p[k]<0)throw Error(k+' must be nonnegative');});
  const range=(p,key,min,max)=>{if(p[key]<min||p[key]>max)throw Error(key+' must be in ['+min+', '+max+']');};
  const choice=(p,key,values)=>{if(!values.includes(p[key]))throw Error(key+' must be one of '+values.join(', '));};
  function plot(x,curves,x_unit,y_unit){return{x,curves:Object.entries(curves).map(([name,values])=>({name,values})),x_unit,y_unit};}
  // Position 1 is (-a,0), position 2 (0,0), position 3 (b cos θ,b sin θ).
  // Deriving distances from coordinates prevents impossible input triangles.
  function lineGeometry(p){
    positive(p,['spacing_ab_m','spacing_bc_m']);range(p,'position_angle_deg',0,150);
    const a=p.spacing_ab_m,b=p.spacing_bc_m,x=b*Math.cos(rad(p.position_angle_deg)),y=b*Math.sin(rad(p.position_angle_deg));
    const ac=Math.hypot(a+x,y),gmd=Math.cbrt(a*b*ac);
    return{positions:[{x:-a,y:0},{x:0,y:0},{x,y}],distances:[a,b,ac],gmd_m:gmd};
  }
  function lineRates(p,geometry,magnetic_m,electric_m){
    positive(p,['frequency_hz','length_km']);
    // Guard the thin-conductor/phase-center approximation before taking logs.
    if(Math.min(...geometry.distances)<=20*Math.max(magnetic_m||0,electric_m||0))throw Error('Phase spacing must exceed 20 times the effective self radius');
    const l=magnetic_m?2e-7*Math.log(geometry.gmd_m/magnetic_m):0;
    const cap=electric_m?2*Math.PI*8.8541878e-12*(p.epsilon_r||1)/Math.log(geometry.gmd_m/electric_m):0;
    return{l_mh_km:l*1e6,x_ohm_km:2*Math.PI*p.frequency_hz*l*1000,c_nf_km:cap*1e12,b_us_km:2*Math.PI*p.frequency_hz*cap*1e9};
  }
  function lineConductor(p){
    positive(p,['area_mm2','radius_mm','spacing_m','length_km','rho20','path_factor','ac_factor','frequency_hz']);nonnegative(p,['alpha20']);
    const kt=1+p.alpha20*(p.temperature_c-20);if(kt<=0)throw Error('Temperature correction must be positive');
    const r=p.radius_mm/1000;if(p.spacing_m<=20*r)throw Error('Return spacing must exceed 20 conductor radii');
    const dc=p.rho20/(p.area_mm2*1e-6)*1000,R=dc*kt*p.path_factor*p.ac_factor;
    const lint=.05,lext=.2*Math.log(p.spacing_m/r),L=lint+lext,X=2*Math.PI*p.frequency_hz*L/1000;
    const temps=Array.from({length:41},(_,i)=>20+i*2),spacings=Array.from({length:41},(_,i)=>Math.max(.5,25*r)+i*.5);
    return{metrics:{temperature_factor:kt,dc20_ohm_km:dc,resistance_ohm_km:R,resistance_ohm:R*p.length_km,internal_mh_km:lint,external_mh_km:lext,inductance_mh_km:L,inductance_h:L*p.length_km/1000,reactance_ohm_km:X,reactance_ohm:X*p.length_km,loop_resistance_ohm:2*R*p.length_km,loop_reactance_ohm:2*X*p.length_km,gmr_mm:p.radius_mm*Math.exp(-.25)},
      checks:{loop_resistance_ratio:2*R*p.length_km-2*(R*p.length_km),gmr_inductance_identity:L-.2*Math.log(p.spacing_m/(r*Math.exp(-.25)))},
      plots:[plot(temps,{'Corrected AC resistance':temps.map(T=>dc*(1+p.alpha20*(T-20))*p.path_factor*p.ac_factor)},'temperature / °C','Ω/km'),plot(spacings,{'Internal':spacings.map(()=>lint),'External':spacings.map(D=>.2*Math.log(D/r)),'Total':spacings.map(D=>lint+.2*Math.log(D/r))},'return spacing / m','mH/km')]};
  }
  function lineInductance(p){
    positive(p,['gmr_mm']);const geometry=lineGeometry(p),s=lineRates(p,geometry,p.gmr_mm/1000,0),L=s.l_mh_km*p.length_km/1000,X=s.x_ohm_km*p.length_km;
    const scales=Array.from({length:41},(_,i)=>.5+i*.0375),freq=Array.from({length:31},(_,i)=>40+i);
    const avg=geometry.distances.reduce((a,b)=>a+b,0)/3,wrong=2*Math.PI*p.frequency_hz*2e-7*Math.log(avg/(p.gmr_mm/1000))*p.length_km*1000;
    return{geometry,metrics:{gmd_m:geometry.gmd_m,d_ab_m:geometry.distances[0],d_bc_m:geometry.distances[1],d_ca_m:geometry.distances[2],inductance_mh_km:s.l_mh_km,inductance_h:L,reactance_ohm_km:s.x_ohm_km,reactance_ohm:X,arithmetic_error_percent:100*(wrong/X-1)},
      checks:{transposition_log_identity:Math.log(geometry.gmd_m)-geometry.distances.reduce((v,d)=>v+Math.log(d),0)/3,reactance_identity:X-2*Math.PI*p.frequency_hz*L},
      plots:[plot(scales,{'Per-phase inductance':scales.map(k=>.2*Math.log(k*geometry.gmd_m/(p.gmr_mm/1000)))},'all phase spacings / baseline','mH/km'),plot(freq,{'Per-phase series reactance':freq.map(f=>2*Math.PI*f*L)},'frequency / Hz','Ω')]};
  }
  function lineCapacitance(p){
    positive(p,['radius_mm','voltage_ll_kv','epsilon_r']);const geometry=lineGeometry(p),s=lineRates(p,geometry,0,p.radius_mm/1000);
    const C=s.c_nf_km*p.length_km/1000,B=s.b_us_km*p.length_km/1000,I=B*p.voltage_ll_kv/Math.sqrt(3),Q=B*p.voltage_ll_kv**2/1000;
    const voltages=Array.from({length:41},(_,i)=>p.voltage_ll_kv*(.7+i*.01)),radii=Array.from({length:41},(_,i)=>5+i*.625);
    return{geometry,metrics:{gmd_m:geometry.gmd_m,capacitance_nf_km:s.c_nf_km,susceptance_us_km:s.b_us_km,capacitance_uf:C,susceptance_ms:B,pi_end_ms:B/2,phase_voltage_kv:p.voltage_ll_kv/Math.sqrt(3),charging_current_a:I,capacitive_mvar:Q,absorbed_mvar:-Q},
      checks:{three_phase_power_identity:Q-Math.sqrt(3)*p.voltage_ll_kv*I/1000,pi_shunt_sum:B/2+B/2-B},
      plots:[plot(voltages,{'Charging reactive power QC':voltages.map(V=>B*V*V/1000)},'line voltage / kV','Mvar'),plot(radii,{'Phase-to-neutral capacitance':radii.map(r=>2*Math.PI*8.8541878e-12*p.epsilon_r/Math.log(geometry.gmd_m/(r/1000))*1e12)},'physical radius / mm','nF/km')]};
  }
  function bundleSelf(radius,d,n){return n===1?radius:n===2?Math.sqrt(radius*d):n===3?Math.cbrt(radius*d*d):(Math.SQRT2*radius*d**3)**.25;}
  // At open circuit Ir = 0, hence Vr = Vs/A. The total Z and Y of the line
  // enter A through their product, also for identical parallel circuits.
  function openCircuitVoltages(resistance, reactance, susceptance, sendingKV) {
    const product = {re: -reactance * susceptance, im: resistance * susceptance};
    const nominalA = Math.hypot(1 + product.re / 2, product.im / 2);
    // Principal square root of ZY. ZY lies in the upper half-plane.
    const magnitude = Math.hypot(product.re, product.im);
    const imag = Math.sqrt((magnitude - product.re) / 2);
    const real = imag === 0 ? 0 : product.im / (2 * imag);
    const exactA = Math.hypot(Math.cosh(real) * Math.cos(imag),
                              Math.sinh(real) * Math.sin(imag));
    return {short_kv: sendingKV, nominal_pi_kv: sendingKV / nominalA,
            distributed_kv: sendingKV / exactA};
  }
  function lineTerminal(p) {
    positive(p, ['sending_kv']);
    nonnegative(p, ['length_km', 'r_rate', 'x_rate', 'b_rate']);
    function atLength(km) {
      return openCircuitVoltages(p.r_rate * km, p.x_rate * km, p.b_rate * km / 1e6, p.sending_kv);
    }
    const voltages = atLength(p.length_km);
    const lengths = Array.from({length: 41}, (_, i) => i * 10);
    const sweep = lengths.map(atLength);
    const voltagePlot = plot(lengths, {
      'Short line': sweep.map(v => v.short_kv),
      'Nominal π': sweep.map(v => v.nominal_pi_kv),
      'Distributed parameters': sweep.map(v => v.distributed_kv)
    }, 'km', 'kV');
    voltagePlot.zero_base = false;
    return {
      metrics: {...voltages, resistance_ohm: p.r_rate * p.length_km,
        reactance_ohm: p.x_rate * p.length_km, susceptance_ms: p.b_rate * p.length_km / 1000},
      checks: {zero_length_voltage_error: atLength(0).distributed_kv - p.sending_kv},
      plots: [voltagePlot, plot(lengths, {
        'Short minus distributed': sweep.map(v => v.short_kv - v.distributed_kv),
        'Nominal π minus distributed': sweep.map(v => v.nominal_pi_kv - v.distributed_kv)
      }, 'km', 'kV')]
    };
  }
  function lineBundles(p){
    positive(p,['gmr_mm','radius_mm','bundle_spacing_m','voltage_ll_kv','voltage_base_kv','s_base_mva']);nonnegative(p,['resistance_sub_ohm_km']);
    if(!Number.isInteger(p.bundle_count)||p.bundle_count<1||p.bundle_count>4)throw Error('bundle_count must be an integer from 1 to 4');
    if(![1,2].includes(p.circuits))throw Error('circuits must be 1 or 2');
    if(p.bundle_spacing_m<=2*p.radius_mm/1000)throw Error('Subconductors must not overlap');
    const geometry=lineGeometry(p);if(p.bundle_spacing_m*Math.SQRT2>=Math.min(...geometry.distances)/5)throw Error('Bundle size must be small relative to phase spacing');
    const ds=bundleSelf(p.gmr_mm/1000,p.bundle_spacing_m,p.bundle_count),rc=bundleSelf(p.radius_mm/1000,p.bundle_spacing_m,p.bundle_count),s=lineRates(p,geometry,ds,rc);
    const R=p.resistance_sub_ohm_km/p.bundle_count*p.length_km,X=s.x_ohm_km*p.length_km,B=s.b_us_km*p.length_km/1000,zb=p.voltage_base_kv**2/p.s_base_mva,nc=p.circuits;
    const ns=[1,2,3,4],rate=n=>lineRates(p,geometry,bundleSelf(p.gmr_mm/1000,p.bundle_spacing_m,n),bundleSelf(p.radius_mm/1000,p.bundle_spacing_m,n));
    return{geometry,metrics:{gmd_m:geometry.gmd_m,bundle_gmr_m:ds,bundle_radius_m:rc,resistance_ohm_km:p.resistance_sub_ohm_km/p.bundle_count,reactance_ohm_km:s.x_ohm_km,capacitance_nf_km:s.c_nf_km,inductance_mh_km:s.l_mh_km,resistance_ohm:R,reactance_ohm:X,capacitance_uf:s.c_nf_km*p.length_km/1000,susceptance_ms:B,charging_current_a:B*p.voltage_ll_kv/Math.sqrt(3),capacitive_mvar:B*p.voltage_ll_kv**2/1000,z_base_ohm:zb,resistance_pu:R/zb,reactance_pu:X/zb,susceptance_pu:B*zb/1000,equivalent_r_ohm:R/nc,equivalent_x_ohm:X/nc,equivalent_b_ms:B*nc,equivalent_r_pu:R/nc/zb,equivalent_x_pu:X/nc/zb,equivalent_b_pu:B*nc*zb/1000},
      checks:{recover_resistance:R/zb*zb-R,recover_susceptance:B*zb/1000/zb*1000-B},
      plots:[plot(ns,{'Per-phase series reactance':ns.map(n=>rate(n).x_ohm_km)},'subconductors per phase','Ω/km'),plot(ns,{'Phase-to-neutral capacitance':ns.map(n=>rate(n).c_nf_km)},'subconductors per phase','nF/km')]};
  }
  // Positive supply sequence and fixed paired dots. Delta order names coil
  // endpoint directions (ABC: AB,BC,CA; ACB: AC,BA,CB), not supply sequence.
  function transformerBanks(p){
    positive(p,['h_kv','turns_ratio','s_mva']);
    choice(p,'h_connection',['wye','delta']);choice(p,'l_connection',['wye','delta']);
    choice(p,'h_delta_order',['abc','acb']);choice(p,'l_delta_order',['abc','acb']);
    const kh=p.h_connection==='wye'?Math.sqrt(3):1,kl=p.l_connection==='wye'?Math.sqrt(3):1;
    const ratio=p.turns_ratio*kh/kl,hcoil=p.h_kv/kh,lcoil=hcoil/p.turns_ratio,lv=p.h_kv/ratio;
    const ehAngle=p.h_connection==='wye'?-30:(p.h_delta_order==='abc'?0:-60);
    const delta=wrap(ehAngle+(p.l_connection==='wye'?30:(p.l_delta_order==='abc'?0:60)));
    const ih=p.s_mva*1000/(Math.sqrt(3)*p.h_kv),il=p.s_mva*1000/(Math.sqrt(3)*lv);
    const iwh=p.s_mva*1000/(3*hcoil),iwl=p.s_mva*1000/(3*lcoil);
    const xs=Array.from({length:41},(_,i)=>2+i*.45);
    return{metrics:{line_ratio:ratio,l_line_kv:lv,h_winding_kv:hcoil,l_winding_kv:lcoil,h_line_a:ih,l_line_a:il,h_winding_a:iwh,l_winding_a:iwl,phase_mva:p.s_mva/3,delta_lh_deg:delta},
      phasors:{VAB_H:describe(polar(p.h_kv,0)),EH_A:describe(polar(hcoil,ehAngle)),EL_a:describe(polar(lcoil,ehAngle)),Vab_L:describe(polar(lv,delta))},
      checks:{h_bank_mva:Math.sqrt(3)*p.h_kv*ih/1000-p.s_mva,l_bank_mva:Math.sqrt(3)*lv*il/1000-p.s_mva,winding_current_ratio:iwl/iwh-p.turns_ratio,line_current_ratio:il/ih-ratio},
      plots:[plot(xs,{'LV line voltage':xs.map(a=>p.h_kv/(a*kh/kl)),'LV winding voltage':xs.map(a=>hcoil/a)},'winding ratio a','kV'),plot(xs,{'LV line current':xs.map(a=>p.s_mva*1000*a*kh/kl/(Math.sqrt(3)*p.h_kv)),'LV winding current':xs.map(a=>p.s_mva*1000*a/(3*hcoil))},'winding ratio a','A')]};
  }
  function transformerNetwork(p){
    positive(p,['h_kv','l_rated_kv','s_mva','s_base_mva','tap']);
    nonnegative(p,['r_pu','x_pu','loading']);range(p,'power_factor',0.01,1);
    // L18's Y–delta ABC/abc bank: delta_LH = -30°, theta_HL = +30°.
    // Per-unit H phase is the angle reference; line voltages share this
    // relative displacement. H current enters, L current leaves the branch.
    const ratio=p.h_kv/p.l_rated_kv,a=ratio/Math.sqrt(3),zbH=p.h_kv**2/p.s_base_mva,zbL=p.l_rated_kv**2/p.s_base_mva;
    const z={re:p.r_pu*p.s_base_mva/p.s_mva,im:p.x_pu*p.s_base_mva/p.s_mva},t=polar(p.tap,30);
    const ih=polar(p.loading*p.s_mva/p.s_base_mva,-Math.acos(p.power_factor)*180/Math.PI);
    const vl=div(sub({re:1,im:0},mul(z,ih)),t),il=mul(conj(t),ih),sh=conj(ih),sl=mul(vl,conj(il));
    const loss=mul(z,{re:ih.re**2+ih.im**2,im:0}),v=describe(vl),loading=Array.from({length:41},(_,i)=>i*.03),taps=Array.from({length:41},(_,i)=>.9+i*.005);
    const drop=sub({re:1,im:0},mul(z,ih));
    const loadV=k=>{const i=polar(k*p.s_mva/p.s_base_mva,-Math.acos(p.power_factor)*180/Math.PI);return Math.hypot(...Object.values(sub({re:1,im:0},mul(z,i))))/p.tap;};
    return{metrics:{winding_ratio:a*p.tap,rated_line_ratio:ratio,actual_ideal_line_ratio:ratio*p.tap,theta_hl_deg:30,delta_lh_deg:-30,z_pu_re:z.re,z_pu_im:z.im,z_base_h_ohm:zbH,z_base_l_ohm:zbL,z_h_re_ohm:z.re*zbH,z_h_im_ohm:z.im*zbH,z_l_delta_re_ohm:3*z.re*zbL,z_l_delta_im_ohm:3*z.im*zbL,l_voltage_pu:v.rms,l_line_kv:v.rms*p.l_rated_kv,l_angle_deg:v.angle_deg,h_line_a:Math.hypot(ih.re,ih.im)*p.s_base_mva*1000/(Math.sqrt(3)*p.h_kv),l_line_a:Math.hypot(il.re,il.im)*p.s_base_mva*1000/(Math.sqrt(3)*p.l_rated_kv),input_p_mw:sh.re*p.s_base_mva,output_p_mw:sl.re*p.s_base_mva,series_loss_mw:loss.re*p.s_base_mva},
      phasors:{VH_pu:describe({re:1,im:0}),VL_pu:v,IH_pu:describe(ih),IL_pu:describe(il)},
      checks:{voltage_equation:Math.hypot(...Object.values(sub({re:1,im:0},add(mul(z,ih),mul(t,vl))))),real_power_balance:sh.re-sl.re-loss.re,reactive_power_balance:sh.im-sl.im-loss.im,ohmic_base_invariance:z.re*zbH-p.r_pu*p.h_kv**2/p.s_mva},
      plots:[plot(taps,{'LV line voltage':taps.map(tau=>Math.hypot(drop.re,drop.im)/tau*p.l_rated_kv)},'HV-side tap ratio magnitude tau','kV'),plot(loading,{'LV terminal voltage':loading.map(loadV)},'rated input-current loading','pu')]};
  }
  // L32/L33: evaluate the physical network at trial voltages. No bus control
  // specification or nonlinear voltage solve is implied. All data use 100 MVA.
  function powerFlowState(p,voltageOverride=null){
    const zero=()=>({re:0,im:0}),scale=(z,k)=>({re:z.re*k,im:z.im*k});
    const rotation=polar(1,p.angle_ref_deg),v=(voltageOverride||[{re:p.v1_re,im:0},{re:p.v2_re,im:0},{re:p.v3_re,im:p.v3_im}]).map(z=>mul(z,rotation));
    const Y=Array.from({length:3},()=>Array.from({length:3},zero)),currents=Array.from({length:3},zero),branches=[];
    for(const [i,k,R,X] of [[0,1,.018,.060],[0,2,.070,.210],[1,2,.045,.135]]){
      if(i===1&&!p.branch23)continue;
      const z={re:R*p.impedance_scale,im:X*p.impedance_scale},y=div({re:1,im:0},z);
      const tap=i===0&&k===1?polar(p.tap12,p.shift12_deg):{re:1,im:0},tap2=tap.re**2+tap.im**2;
      const bc=i===1?p.charging23_pu:0,h={re:0,im:bc/2};
      // Complex tap is at the from bus; charging exists only on untapped 2–3.
      Y[i][i]=add(Y[i][i],add(scale(y,1/tap2),h));Y[k][k]=add(Y[k][k],add(y,h));
      Y[i][k]=sub(Y[i][k],div(y,conj(tap)));Y[k][i]=sub(Y[k][i],div(y,tap));
      const series=mul(y,sub(div(v[i],tap),v[k]));
      const iFrom=add(div(series,conj(tap)),mul(h,v[i])),iTo=add(scale(series,-1),mul(h,v[k]));
      currents[i]=add(currents[i],iFrom);currents[k]=add(currents[k],iTo);
      branches.push({from:i+1,to:k+1,z:describe(z),tap:describe(tap),charging_b:bc,
        i_from:describe(iFrom),i_to:describe(iTo),s_from:describe(mul(v[i],conj(iFrom))),s_to:describe(mul(v[k],conj(iTo))),
        series_loss:describe(scale(z,series.re**2+series.im**2))});
    }
    const sh={re:0,im:p.shunt3_pu};Y[2][2]=add(Y[2][2],sh);currents[2]=add(currents[2],mul(sh,v[2]));
    const matrixCurrent=Y.map(row=>row.map((y,k)=>mul(y,v[k])).reduce(add,zero()));
    const S=v.map((voltage,i)=>mul(voltage,conj(matrixCurrent[i]))),total=S.reduce(add,zero());
    const loss=branches.map(b=>b.series_loss).reduce(add,zero());
    const charging=(p.branch23?p.charging23_pu/2*(v[1].re**2+v[1].im**2+v[2].re**2+v[2].im**2):0)+p.shunt3_pu*(v[2].re**2+v[2].im**2);
    const metrics={p3_pu:S[2].re,q3_pu:S[2].im,p3_mw:100*S[2].re,q3_mvar:100*S[2].im,
      mismatch_p_pu:-p.load_p_mw/100-S[2].re,mismatch_q_pu:-p.load_q_mvar/100-S[2].im,
      real_loss_mw:100*loss.re,reactive_absorption_mvar:100*total.im,
      symmetry_max:Math.max(...Y.flatMap((row,i)=>row.map((value,k)=>Math.hypot(...Object.values(sub(value,Y[k][i])))))),
      row_sum_max:Math.max(...Y.map(row=>Math.hypot(...Object.values(row.reduce(add,zero())))))};
    S.forEach((s,i)=>{metrics['p'+(i+1)+'_pu']=s.re;metrics['q'+(i+1)+'_pu']=s.im;});
    Y.forEach((row,i)=>row.forEach((y,k)=>{metrics['y'+(i+1)+(k+1)+'_re']=y.re;metrics['y'+(i+1)+(k+1)+'_im']=y.im;}));
    return{metrics,network:{ybus:Y.map(row=>row.map(describe)),voltages:v.map(describe),currents:matrixCurrent.map(describe),powers:S.map(describe),branches},
      checks:{matrix_kcl_residual:Math.max(...matrixCurrent.map((z,i)=>Math.hypot(...Object.values(sub(z,currents[i]))))),
        real_power_balance:total.re-loss.re,reactive_power_balance:total.im-loss.im+charging}};
  }
  function powerFlow(p){
    positive(p,['v1_re','v2_re','impedance_scale','tap12']);
    range(p,'v3_re',.5,1.5);range(p,'v3_im',-.5,.5);
    range(p,'tap12',.8,1.2);range(p,'shift12_deg',-30,30);
    range(p,'charging23_pu',0,.5);range(p,'shunt3_pu',-.5,.5);
    choice(p,'branch23',[0,1]);nonnegative(p,['load_p_mw','load_q_mvar']);
    const r=powerFlowState(p),angles=Array.from({length:41},(_,i)=>-12+i*.4),volts=Array.from({length:41},(_,i)=>.9+i*.005),magnitude=Math.hypot(p.v3_re,p.v3_im),angle=Math.atan2(p.v3_im,p.v3_re);
    const samples=angles.map(a=>powerFlowState({...p,v3_re:magnitude*Math.cos(rad(a)),v3_im:magnitude*Math.sin(rad(a))}).metrics);
    const q=volts.map(v=>powerFlowState({...p,v3_re:v*Math.cos(angle),v3_im:v*Math.sin(angle)}).metrics.q3_pu);
    return{...r,plots:[plot(angles,{'Calculated P3':samples.map(m=>m.p3_pu),'Specified P3':angles.map(()=>-p.load_p_mw/100)},'trial V3 angle / deg','pu'),
      plot(volts,{'Calculated Q3':q,'Specified Q3':volts.map(()=>-p.load_q_mvar/100)},'trial |V3| / pu','pu')]};
  }
  function powerFlowGS(p){
    positive(p,['v3_start','v2_mag']);nonnegative(p,['load_p_mw','load_q_mvar','pg2_mw']);
    range(p,'v3_start',.9,1.1);range(p,'start_angle_deg',-10,10);range(p,'v2_mag',.97,1.08);
    for(const [k,lo,hi] of [['sweep',0,100],['max_sweeps',1,100],['tolerance_exp',-12,-4]]){range(p,k,lo,hi);if(!Number.isInteger(p[k]))throw Error(k+' must be an integer');}
    choice(p,'order',[0,1]);choice(p,'enforce_limits',[0,1]);
    if(p.qmin_mvar>p.qmax_mvar)throw Error('Qmin must not exceed Qmax');
    const base={...defaults['power-flow-balance'],load_p_mw:p.load_p_mw,load_q_mvar:p.load_q_mvar};
    const Y=powerFlowState(base).network.ybus,epsilon=10**p.tolerance_exp;
    const powers=v=>Y.map((row,i)=>mul(v[i],conj(row.map((y,k)=>mul(y,v[k])).reduce(add,{re:0,im:0}))));
    let v=[{re:1.03,im:0},{re:p.v2_mag,im:0},polar(p.v3_start,p.start_angle_deg)],mode='PV',qBound=null;
    const history=[];
    function snapshot(sweep,visits){
      const s=powers(v),mismatch=[p.pg2_mw/100-s[1].re,-p.load_p_mw/100-s[2].re,-p.load_q_mvar/100-s[2].im];
      if(mode!=='PV')mismatch.push(qBound-s[1].im);
      const norm=Math.max(...mismatch.map(Math.abs));
      const capability=!p.enforce_limits||mode!=='PV'||(s[1].im*100>=p.qmin_mvar-1e-8&&s[1].im*100<=p.qmax_mvar+1e-8);
      return{sweep,mode,q_bound_pu:qBound,voltages:v.map(describe),powers:s.map(describe),mismatch,norm,converged:norm<=epsilon&&capability,visits};
    }
    history.push(snapshot(0,[]));
    for(let sweep=1;!history.at(-1).converged&&sweep<=p.max_sweeps;sweep++){
      const visits=[];
      for(const i of p.order===0?[2,1]:[1,2]){
        const old={...v[i]};if(Math.hypot(old.re,old.im)<1e-8)throw Error('Zero voltage encountered during Gauss–Seidel update');
        const neighbors=Y[i].map((y,k)=>k===i?{re:0,im:0}:mul(y,v[k])).reduce(add,{re:0,im:0});
        let q=-p.load_q_mvar/100,qEstimate=null;
        if(i===1){
          qEstimate=mul(old,conj(add(mul(Y[i][i],old),neighbors))).im;
          if(mode==='PV'&&p.enforce_limits&&(qEstimate*100<p.qmin_mvar||qEstimate*100>p.qmax_mvar)){
            qBound=(qEstimate*100<p.qmin_mvar?p.qmin_mvar:p.qmax_mvar)/100;mode=qEstimate*100<p.qmin_mvar?'PQ-min':'PQ-max';
          }
          q=mode==='PV'?qEstimate:qBound;
        }
        const P=i===1?p.pg2_mw/100:-p.load_p_mw/100;
        const temporary=div(sub(div({re:P,im:-q},conj(old)),neighbors),Y[i][i]);
        const length=Math.hypot(temporary.re,temporary.im);
        if(!Number.isFinite(length)||length<1e-8||length>5)throw Error('Gauss–Seidel update failed; restore baseline or reduce loading');
        v[i]=i===1&&mode==='PV'?{re:p.v2_mag*temporary.re/length,im:p.v2_mag*temporary.im/length}:temporary;
        visits.push({bus:i+1,mode:i===1?mode:'PQ',old:describe(old),neighbors:describe(neighbors),q_estimate_pu:qEstimate,q_used_pu:q,temporary:describe(temporary),stored:describe(v[i])});
      }
      history.push(snapshot(sweep,visits));
    }
    const final=history.at(-1),selected=history[Math.min(p.sweep,final.sweep)],r=powerFlowState(base,selected.voltages);
    const pvVisit=selected.visits.find(s=>s.bus===2)||null;
    Object.assign(r.metrics,{selected_sweep:selected.sweep,run_sweeps:final.sweep,selected_mismatch_pu:selected.norm,final_mismatch_pu:final.norm,
      v3_mag:selected.voltages[2].rms,theta3_deg:selected.voltages[2].angle_deg,v2_mag:selected.voltages[1].rms,theta2_deg:selected.voltages[1].angle_deg,
      pg1_mw:100*selected.powers[0].re,qg1_mvar:100*selected.powers[0].im,qg2_mvar:100*selected.powers[1].im,
      visit_q2_mvar:pvVisit?100*pvVisit.q_estimate_pu:null,pv_temporary_mag:pvVisit?pvVisit.temporary.rms:null});
    r.checks.slack_voltage=Math.hypot(selected.voltages[0].re-1.03,selected.voltages[0].im);
    r.checks.pv_projection=selected.mode==='PV'?selected.voltages[1].rms-p.v2_mag:0;
    r.iteration={method:'Gauss–Seidel',order:p.order===0?[3,2]:[2,3],epsilon,converged:final.converged,selected_converged:selected.converged,
      selected_sweep:selected.sweep,selected_mode:selected.mode,final_mode:final.mode,selected_visits:selected.visits,history,
      limit_policy:'A violated generator Q bound is latched as PQ for the rest of this run; changing an input starts a new run. No PV restoration or relaxation.'};
    const xs=history.map(s=>s.sweep);if(xs.length===1)xs.push(1);
    const extend=values=>values.length===1?[values[0],values[0]]:values;
    r.plots=[{...plot(xs,{'Power mismatch':extend(history.map(s=>Math.log10(Math.max(s.norm,1e-16)))),'Tolerance':xs.map(()=>p.tolerance_exp)},'iterations','log10(max mismatch / pu)'),markers:[{x:selected.sweep,y:Math.log10(Math.max(selected.norm,1e-16)),label:'Selected iteration'}]},
      plot(xs,{'Bus 3 magnitude':extend(history.map(s=>s.voltages[2].rms)),'Bus 2 magnitude':extend(history.map(s=>s.voltages[1].rms)),'PV setpoint (released at limit)':xs.map(()=>p.v2_mag)},'iterations','pu')];
    r.plots[1].zero_base=false;
    return r;
  }

  function powerFlowNR(p){
    range(p,'scalar_start',.2,3);range(p,'iteration',0,8);if(!Number.isInteger(p.iteration))throw Error('Iteration must be an integer');
    range(p,'theta2_deg',-5,5);range(p,'theta3_deg',-10,5);range(p,'v3_mag',.9,1.1);
    let x=p.scalar_start;const history=[x];for(let k=0;k<p.iteration;k++){x=(x+1/x)/2;history.push(x);}
    const next=(x+1/x)/2,base={...defaults['power-flow-balance'],load_p_mw:90,load_q_mvar:30};
    const vm=[1.03,1.01,p.v3_mag],theta=[0,rad(p.theta2_deg),rad(p.theta3_deg)],volts=vm.map((v,i)=>polar(v,theta[i]*180/Math.PI));
    const r=powerFlowState(base,volts),Y=r.network.ybus,{P,Q}=operatingInjections(Y,vm,theta),f=[P[1]-.55,P[2]+.9,Q[2]+.3];
    const J=[[1,false],[2,false],[2,true]].map(([i,q])=>[1,2,3].map(variable=>{
      const k=variable===3?2:variable,d=theta[i]-theta[k],g=Y[i][k].re,b=Y[i][k].im;
      if(variable===3)return i===k?(q?Q[i]/vm[i]-b*vm[i]:P[i]/vm[i]+g*vm[i]):vm[i]*(q?g*Math.sin(d)-b*Math.cos(d):g*Math.cos(d)+b*Math.sin(d));
      return i===k?(q?P[i]-g*vm[i]**2:-Q[i]-b*vm[i]**2):(q?-vm[i]*vm[k]*(g*Math.cos(d)+b*Math.sin(d)):vm[i]*vm[k]*(g*Math.sin(d)-b*Math.cos(d)));
    }));
    const dx=operatingLinear(J,f.map(v=>-v)),newVm=[vm[0],vm[1],vm[2]+dx[2]],newTheta=[0,theta[1]+dx[0],theta[2]+dx[1]],s=operatingInjections(Y,newVm,newTheta),after=[s.P[1]-.55,s.P[2]+.9,s.Q[2]+.3];
    r.metrics={...r.metrics,scalar_x:x,scalar_residual:x*x-1,scalar_next:next,scalar_next_residual:next*next-1,delta_theta2_rad:dx[0],delta_theta3_rad:dx[1],delta_v3:dx[2],power_residual:Math.max(...f.map(Math.abs)),power_after:Math.max(...after.map(Math.abs)),coupled_u:2.125,coupled_v:1.125,coupled_residual:.78125};
    r.nr={f,J,dx,after,history};r.checks.newton_linear=Math.max(...J.map((row,i)=>Math.abs(row.reduce((a,v,k)=>a+v*dx[k],f[i]))));
    const xs=Array.from({length:81},(_,i)=>.1+i*.04);
    r.plots=[plot(xs,{'Original f(x)=x²−1':xs.map(v=>v*v-1),'Tangent at selected x':xs.map(v=>x*x-1+2*x*(v-x))},'x','function value'),plot(Array.from({length:9},(_,i)=>i),{'Original residual magnitude':Array.from({length:9},(_,i)=>{let a=p.scalar_start;for(let k=0;k<i;k++)a=(a+1/a)/2;return Math.log10(Math.max(Math.abs(a*a-1),1e-16));})},'Newton corrections','log10 absolute residual')];return r;
  }

  function powerFlowNRWorked(p){
    for(const [k,a,b] of [['step',0,10],['max_steps',1,100],['tolerance_exp',-8,-3]]){range(p,k,a,b);if(!Number.isInteger(p[k]))throw Error(k+' must be an integer');}
    const eps=10**p.tolerance_exp;let state={scalar_start:1.5,iteration:0,theta2_deg:p.theta2_deg,theta3_deg:p.theta3_deg,v3_mag:p.v3_mag};const history=[];
    for(let k=0;k<=p.max_steps;k++){
      const r=powerFlowNR(state),norm=r.metrics.power_residual;history.push({step:k,norm,f:r.nr.f,J:r.nr.J,dx:r.nr.dx,voltages:r.network.voltages,q2_mvar:100*r.network.powers[1].im});
      if(norm<=eps||k===p.max_steps)break;
      state={...state,theta2_deg:state.theta2_deg+r.nr.dx[0]*180/Math.PI,theta3_deg:state.theta3_deg+r.nr.dx[1]*180/Math.PI,v3_mag:state.v3_mag+r.nr.dx[2]};
    }
    const last=history.at(-1),selected=history[Math.min(p.step,last.step)],v=selected.voltages;
    const r=powerFlowNR({scalar_start:1.5,iteration:0,theta2_deg:v[1].angle_deg,theta3_deg:v[2].angle_deg,v3_mag:v[2].rms});
    Object.assign(r.metrics,{selected_step:selected.step,run_steps:last.step,selected_norm:selected.norm,final_norm:last.norm,v3_mag:v[2].rms,theta2_deg:v[1].angle_deg,theta3_deg:v[2].angle_deg,pg1_mw:100*r.network.powers[0].re,qg1_mvar:100*r.network.powers[0].im,qg2_mvar:100*r.network.powers[1].im});
    r.trace={history,epsilon:eps,converged:last.norm<=eps,selected_converged:selected.norm<=eps,capability_ok:last.q2_mvar>=-25&&last.q2_mvar<=50,selected_step:selected.step};
    const xs=history.map(h=>h.step);if(xs.length===1)xs.push(1);const ext=a=>a.length===1?[a[0],a[0]]:a;
    r.plots=[plot(xs,{'Max original residual':ext(history.map(h=>Math.log10(Math.max(h.norm,1e-16)))),'Tolerance':xs.map(()=>p.tolerance_exp)},'completed corrections','log10 residual / pu'),plot(xs,{'Bus 3 magnitude':ext(history.map(h=>h.voltages[2].rms))},'completed corrections','pu')];r.plots[1].zero_base=false;return r;
  }

  function operatingLinear(matrix,rhs){
    const a=matrix.map((row,i)=>[...row,rhs[i]]),n=rhs.length;
    for(let k=0;k<n;k++){
      let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;
      if(Math.abs(a[pivot][k])<1e-12)throw Error('Singular voltage-equation Jacobian');
      [a[k],a[pivot]]=[a[pivot],a[k]];
      for(let i=k+1;i<n;i++){const factor=a[i][k]/a[k][k];for(let j=k;j<=n;j++)a[i][j]-=factor*a[k][j];}
    }
    const answer=Array(n).fill(0);
    for(let i=n-1;i>=0;i--)answer[i]=(a[i][n]-a[i].slice(i+1,n).reduce((s,v,j)=>s+v*answer[i+1+j],0))/a[i][i];
    return answer;
  }
  function operatingInjections(Y,vm,theta){
    const P=[0,0,0],Q=[0,0,0];
    for(let i=0;i<3;i++)for(let k=0;k<3;k++){
      const d=theta[i]-theta[k],s=vm[i]*vm[k],y=Y[i][k];
      P[i]+=s*(y.re*Math.cos(d)+y.im*Math.sin(d));Q[i]+=s*(y.re*Math.sin(d)-y.im*Math.cos(d));
    }
    return{P,Q};
  }
  function powerFlowOperating(p){
    positive(p,['v1_mag','v2_mag','impedance_scale','line_vi','line_vk','line_x_pu']);
    range(p,'v1_mag',.9,1.15);range(p,'v2_mag',.9,1.15);range(p,'impedance_scale',.5,2);
    nonnegative(p,['load_p_mw','load_q_mvar','pg2_mw']);range(p,'line_angle_deg',-180,180);
    const base={...defaults['power-flow-balance'],impedance_scale:p.impedance_scale,load_p_mw:p.load_p_mw,load_q_mvar:p.load_q_mvar};
    const Y=powerFlowState(base).network.ybus,spec=[p.pg2_mw/100,-p.load_p_mw/100,-p.load_q_mvar/100];
    const calculate=x=>{const vm=[p.v1_mag,p.v2_mag,x[2]],theta=[0,x[0],x[1]],s=operatingInjections(Y,vm,theta);return{vm,theta,...s,f:[spec[0]-s.P[1],spec[1]-s.P[2],spec[2]-s.Q[2]]};};
    const norm=s=>Math.max(...s.f.map(Math.abs));let x=[0,0,1],state=calculate(x),iterations=0;
    for(;norm(state)>1e-11&&iterations<30;iterations++){
      const {vm,theta,P,Q}=state;
      const J=[[1,false],[2,false],[2,true]].map(([i,reactive])=>[1,2,3].map(variable=>{
        const k=variable===3?2:variable,d=theta[i]-theta[k],g=Y[i][k].re,b=Y[i][k].im;
        if(variable===3)return i===k?(reactive?Q[i]/vm[i]-b*vm[i]:P[i]/vm[i]+g*vm[i]):vm[i]*(reactive?g*Math.sin(d)-b*Math.cos(d):g*Math.cos(d)+b*Math.sin(d));
        return i===k?(reactive?P[i]-g*vm[i]**2:-Q[i]-b*vm[i]**2):(reactive?-vm[i]*vm[k]*(g*Math.cos(d)+b*Math.sin(d)):vm[i]*vm[k]*(g*Math.sin(d)-b*Math.cos(d)));
      }));
      const step=operatingLinear(J,state.f);let accepted=false;
      for(let damping=1;damping>=1/1024;damping/=2){
        const trial=x.map((v,i)=>v+damping*step[i]);if(trial[2]<.2||trial[2]>1.6)continue;
        const next=calculate(trial);if(norm(next)<norm(state)){x=trial;state=next;accepted=true;break;}
      }
      if(!accepted)throw Error('Voltage solve did not converge; reduce loading or restore baseline inputs');
    }
    if(norm(state)>1e-11)throw Error('Voltage solve did not converge; no solved operating point is displayed');
    const volts=state.vm.map((v,i)=>polar(v,state.theta[i]*180/Math.PI)),r=powerFlowState(base,volts),m=r.metrics;
    const delta=rad(p.line_angle_deg),ceiling=p.line_vi*p.line_vk/p.line_x_pu;
    const pi=ceiling*Math.sin(delta),qi=(p.line_vi**2-p.line_vi*p.line_vk*Math.cos(delta))/p.line_x_pu,qk=(p.line_vk**2-p.line_vi*p.line_vk*Math.cos(delta))/p.line_x_pu;
    Object.assign(m,{v3_mag:state.vm[2],theta2_deg:x[0]*180/Math.PI,theta3_deg:x[1]*180/Math.PI,
      pg1_mw:100*state.P[0],qg1_mvar:100*state.Q[0],qg2_mvar:100*state.Q[1],max_mismatch_pu:norm(state),
      line_pi_mw:100*pi,line_qi_mvar:100*qi,line_qk_mvar:100*qk,line_pmax_mw:100*ceiling});
    Object.assign(r.checks,{polar_complex_agreement:Math.max(...state.P.map((v,i)=>Math.abs(v-r.network.powers[i].re)),...state.Q.map((v,i)=>Math.abs(v-r.network.powers[i].im))),
      specified_p2:spec[0]-m.p2_pu,specified_p3:spec[1]-m.p3_pu,specified_q3:spec[2]-m.q3_pu,
      lossless_line_q:qi+qk-(p.line_vi**2+p.line_vk**2-2*p.line_vi*p.line_vk*Math.cos(delta))/p.line_x_pu});
    const angles=Array.from({length:121},(_,i)=>-180+3*i),receiving=Array.from({length:41},(_,i)=>.9+i*.005);
    return{...r,operating:{iterations,voltage_unknowns:['theta2','theta3','|V3|'],dependent_quantities:['P1','Q1','Q2'],specifications:spec},
      plots:[{...plot(angles,{'Lossless P at fixed magnitudes':angles.map(a=>100*ceiling*Math.sin(rad(a))),'Ideal Pmax':angles.map(()=>100*ceiling)},'separate line angle / deg','MW'),markers:[{x:p.line_angle_deg,y:100*pi,label:'Selected line angle'}]},
        plot(receiving,{'Qik at equal angles':receiving.map(v=>100*p.line_vi*(p.line_vi-v)/p.line_x_pu),'Delivered -Qki at equal angles':receiving.map(v=>100*v*(p.line_vi-v)/p.line_x_pu)},'separate line |Vk| / pu (delta = 0)','Mvar')]};
  }
  function screening(p){
    const difference=p.gt_variable-p.cc_variable, fixedDifference=p.cc_fixed-p.gt_fixed;
    const crossover=difference===0?null:fixedDifference/difference;
    return{crossover_hours:crossover,gt_cost:p.gt_fixed+p.gt_variable*p.hours,cc_cost:p.cc_fixed+p.cc_variable*p.hours};
  }
  function power(p){
    positive(p,['voltage_rms','omega']);nonnegative(p,['current_rms']);range(p,'delta_deg',-89,89);range(p,'target_pf',0.01,1);
    const P=p.voltage_rms*p.current_rms*Math.cos(rad(p.delta_deg)),Q=p.voltage_rms*p.current_rms*Math.sin(rad(p.delta_deg));
    const targetQ=P*Math.tan(Math.acos(p.target_pf)),qc=Q>0?Math.max(0,Q-targetQ):0;
    const correctedQ=Q-qc,correctedS=Math.hypot(P,correctedQ);
    const x=Array.from({length:241},(_,i)=>i/240*4*Math.PI/p.omega*1000);
    const vn=x.map(t=>Math.cos(p.omega*t/1000)),inorm=x.map(t=>Math.cos(p.omega*t/1000-rad(p.delta_deg)));
    return{metrics:{p_w:P,q_var:Q,s_va:p.voltage_rms*p.current_rms,pf:p.current_rms===0?null:Math.cos(rad(p.delta_deg)),capacitor_var:qc,capacitance_uf:qc/(p.omega*p.voltage_rms**2)*1e6,corrected_pf:correctedS===0?null:P/correctedS,current_after_a:correctedS/p.voltage_rms,frequency_hz:p.omega/(2*Math.PI)},
      phasors:{V:describe(polar(p.voltage_rms,0)),I:describe(polar(p.current_rms,-p.delta_deg))},
      checks:{power_triangle:p.voltage_rms*p.current_rms-Math.hypot(P,Q)},
      plots:[plot(x,p.current_rms>0?{'v / peak':vn,'i / peak':inorm}:{'v / peak':vn},'ms','normalized'),plot(x,{'p(t)':vn.map((v,i)=>2*p.voltage_rms*p.current_rms*v*inorm[i]),'P (average)':x.map(()=>P)},'ms','W')]};
  }
  function threePhase(p){
    positive(p,['voltage_ll','omega']);nonnegative(p,['resistance']);if(Math.hypot(p.resistance,p.reactance)===0)throw Error('Load impedance must be nonzero');choice(p,'connection',['wye','delta']);choice(p,'sequence',['abc','acb']);
    const shift=p.sequence==='abc'?-120:120,V=p.voltage_ll/Math.sqrt(3),z={re:p.resistance,im:p.reactance};
    const va=polar(V,p.phase_ref_deg),vb=polar(V,p.phase_ref_deg+shift),vc=polar(V,p.phase_ref_deg+2*shift);
    const vab=sub(va,vb),vbc=sub(vb,vc),vca=sub(vc,va);
    const branch=p.connection==='wye'?[div(va,z),div(vb,z),div(vc,z)]:[div(vab,z),div(vbc,z),div(vca,z)];
    const line=p.connection==='wye'?branch:[sub(branch[0],branch[2]),sub(branch[1],branch[0]),sub(branch[2],branch[1])];
    const s=[va,vb,vc].map((v,i)=>mul(v,conj(line[i]))).reduce(add,{re:0,im:0});
    const x=Array.from({length:241},(_,i)=>i/240*4*Math.PI/p.omega*1000);
    const volts=[va,vb,vc].map(v=>describe(v)),amps=line.map(v=>describe(v));
    const wave=(q)=>x.map(t=>Math.SQRT2*q.rms*Math.cos(p.omega*t/1000+rad(q.angle_deg||0)));
    const vwave=volts.map(wave),iwave=amps.map(wave);
    const totalInstantaneous=x.map((_,i)=>vwave.reduce((sum,row,j)=>sum+row[i]*iwave[j][i],0));
    return{metrics:{voltage_ll:p.voltage_ll,branch_voltage:p.connection==='wye'?V:p.voltage_ll,branch_current_a:describe(branch[0]).rms,line_current_a:amps[0].rms,p_w:s.re,q_var:s.im,s_va:Math.hypot(s.re,s.im),pf:p.resistance/Math.hypot(p.resistance,p.reactance),neutral_current_a:Math.hypot(...Object.values(line.reduce(add,{re:0,im:0}))),line_angle_deg:amps[0].angle_deg},
      phasors:{Va:volts[0],Vb:volts[1],Vc:volts[2],Vab:describe(vab),Ia:amps[0],Ibranch:describe(branch[0])},
      checks:{instantaneous_power_ripple:Math.max(...totalInstantaneous)-Math.min(...totalInstantaneous),real_power_balance:s.re-3*(p.connection==='wye'?V:p.voltage_ll)**2*p.resistance/(p.resistance**2+p.reactance**2)},
      plots:[plot(x,{Va:vwave[0],Vb:vwave[1],Vc:vwave[2]},'ms','V'),plot(x,{Ia:iwave[0],Ib:iwave[1],Ic:iwave[2]},'ms','A')]};
  }
  const handlers={
    'line-terminal':lineTerminal,
    'power-flow-nr-worked':powerFlowNRWorked,
    'power-flow-nr':powerFlowNR,
    'power-flow-gs':powerFlowGS,
    'power-flow-operating':powerFlowOperating,
    'power-flow-balance':powerFlow,'power-flow-ybus':powerFlow,
    'line-conductor':lineConductor,'line-inductance':lineInductance,'line-capacitance':lineCapacitance,'line-bundles':lineBundles,
    'transformer-banks':transformerBanks,
    'transformer-network':transformerNetwork,
    overview(p){
      positive(p,['transmission_kv']);nonnegative(p,['load_mw','shunt_mvar','line_loss_mw','transformer_loss_mw']);
      const receiveQ=p.load_mvar-p.shunt_mvar,lineP=p.load_mw+p.line_loss_mw,lineQ=receiveQ+p.line_mvar;
      const P=lineP+p.transformer_loss_mw,Q=lineQ+p.transformer_mvar;
      return{metrics:{generator_mw:P,generator_mvar:Q,net_load_mvar:receiveQ,generator_mva:Math.hypot(P,Q),transmission_current_a:Math.hypot(lineP,lineQ)*1e3/(Math.sqrt(3)*p.transmission_kv)},
        checks:{p_balance:P-p.load_mw-p.line_loss_mw-p.transformer_loss_mw,q_balance:Q+p.shunt_mvar-p.load_mvar-p.line_mvar-p.transformer_mvar},
        plots:[plot([0,1,2,3],{P:[P,lineP,p.load_mw,p.load_mw],Q:[Q,lineQ,receiveQ,p.load_mvar]},'node','MW / Mvar')]};
    },
    generation(p){
      positive(p,['demand_scale']);nonnegative(p,['accredited_mw','prm_percent','hours','gt_fixed','gt_variable','cc_fixed','cc_variable','wind_mw','solar_mw']);range(p,'hours',0,8760);range(p,'wind_credit',0,1);range(p,'solar_credit',0,1);
      const chronological=[2500,2300,2200,2400,2900,3500,4000,4200,3900,4380,3700,3000].map(v=>v*p.demand_scale);
      const sorted=[...chronological].sort((a,b)=>b-a),peak=sorted[0],capacityTarget=peak*(1+p.prm_percent/100),screen=screening(p);
      const annualX=[0,1000,4000,7000,8760],annualLoad=[4200,3400,2600,1800,1800].map(v=>v*p.demand_scale);
      const net=annualLoad.map(v=>Math.max(0,v-p.wind_mw-p.solar_mw));
      let ccCapacity=0;
      // Assign each MW layer at its own annual operating duration; this also
      // handles reversed, parallel, and out-of-year screening curves.
      for(let i=0;i<annualX.length-1;i++){
        const next=i===annualX.length-2?0:net[i+1],layer=Math.max(0,net[i]-next),duration=annualX[i+1];
        if(p.cc_fixed+p.cc_variable*duration<p.gt_fixed+p.gt_variable*duration)ccCapacity+=layer;
      }
      const ccUnits=Math.ceil(ccCapacity/543),gtUnits=Math.ceil(Math.max(0,net[0]-ccUnits*543)/211);
      const accredited=ccUnits*543+gtUnits*211+p.wind_mw*p.wind_credit+p.solar_mw*p.solar_credit;
      const annualTarget=annualLoad[0]*(1+p.prm_percent/100),extraGT=Math.ceil(Math.max(0,annualTarget-accredited)/211);
      const hours=Array.from({length:45},(_,i)=>8760*i/44);
      return{metrics:{energy_mwh:chronological.reduce((a,b)=>a+b,0)*2,daily_peak_mw:peak,capacity_target_mw:capacityTarget,capacity_gap_mw:Math.max(0,capacityTarget-p.accredited_mw),current_prm_percent:(p.accredited_mw/peak-1)*100,...screen,cc_units:ccUnits,gt_units_load:gtUnits,extra_gt_prm:extraGT,mix_accredited_mw:accredited+extraGT*211,annual_target_mw:annualTarget},
        checks:{sorted_energy_difference:(chronological.reduce((a,b)=>a+b,0)-sorted.reduce((a,b)=>a+b,0))*2,annual_load_covered:ccUnits*543+gtUnits*211>=net[0]?1:0,reserve_met:accredited+extraGT*211>=annualTarget?1:0},
        plots:[Object.assign(plot(Array.from({length:13},(_,i)=>2*i),{'clock-time load':[...chronological,chronological[11]],'sorted duration load':[...sorted,sorted[11]]},'h','MW'),{step:true}),plot(hours,{GT:hours.map(t=>p.gt_fixed+p.gt_variable*t),CC:hours.map(t=>p.cc_fixed+p.cc_variable*t)},'h/year','$/MW-year')],annual:{hours:annualX,load:annualLoad,net_load:net}};
    },
    'single-phase':power,'three-phase':threePhase,
    transformers(p){
      positive(p,['h_kv','turns_ratio','s_mva','oc_v','oc_a','oc_w','sc_v','sc_a','sc_w']);nonnegative(p,['loading','r_pu','x_pu','core_kw']);range(p,'power_factor',0.01,1);choice(p,'h_connection',['wye','delta']);choice(p,'l_connection',['wye','delta']);
      if(p.oc_w>=p.oc_v*p.oc_a||p.sc_w>p.sc_v*p.sc_a)throw Error('Test real power must not exceed apparent power; OC needs a magnetizing component');
      const kh=p.h_connection==='wye'?Math.sqrt(3):1,kl=p.l_connection==='wye'?Math.sqrt(3):1;
      const hW=p.h_kv/kh,lW=hW/p.turns_ratio,lLine=lW*kl,S=p.s_mva*p.loading;
      const iH=S*1000/(Math.sqrt(3)*p.h_kv),iL=S*1000/(Math.sqrt(3)*lLine);
      const sin=Math.sqrt(1-p.power_factor**2),reg=p.loading*(p.r_pu*p.power_factor+p.x_pu*sin);
      const outputMW=S*p.power_factor,copper=p.r_pu*p.s_mva*p.loading**2,core=p.core_kw/1000;
      const ic=p.oc_w/p.oc_v,im=Math.sqrt(p.oc_a**2-ic**2),rc=p.oc_v**2/p.oc_w,xm=p.oc_v/im;
      const z=p.sc_v/p.sc_a,r=p.sc_w/p.sc_a**2,x=Math.sqrt(Math.max(0,z*z-r*r));
      const fractions=Array.from({length:41},(_,i)=>i/40);
      const efficiencyLoads=core===0?fractions.slice(1):fractions;
      const inputMW=outputMW+copper+core;
      return{metrics:{h_winding_kv:hW,l_winding_kv:lW,l_line_kv:lLine,line_ratio:p.h_kv/lLine,h_line_a:iH,l_line_a:iL,h_winding_a:iH/(p.h_connection==='delta'?Math.sqrt(3):1),l_winding_a:iL/(p.l_connection==='delta'?Math.sqrt(3):1),output_mw:outputMW,copper_loss_mw:copper,efficiency_percent:inputMW===0?null:100*outputMW/inputMW,regulation_percent:reg*100,loaded_l_line_kv:lLine*(1-reg),rc_lv_ohm:rc,xm_lv_ohm:xm,req_hv_ohm:r,xeq_hv_ohm:x,rc_hv_ohm:100*rc,xm_hv_ohm:100*xm},
        checks:{ideal_bank_power:S-Math.sqrt(3)*lLine*iL/1000,ampere_turn_ratio:p.turns_ratio*(iH/(p.h_connection==='delta'?Math.sqrt(3):1))-(iL/(p.l_connection==='delta'?Math.sqrt(3):1))},
        plots:[plot(fractions,{'approx. voltage regulation':fractions.map(v=>100*v*(p.r_pu*p.power_factor+p.x_pu*sin))},'loading pu','%'),plot(efficiencyLoads,{'efficiency':efficiencyLoads.map(v=>{const out=p.s_mva*v*p.power_factor;return out===0?0:100*out/(out+p.r_pu*p.s_mva*v*v+core);})},'loading pu','%')]};
    },
    'per-unit'(p){
      positive(p,['s_base_mva','v_base_h_kv','turns_ratio','v_actual_l_kv']);nonnegative(p,['current_a']);range(p,'power_factor',0.01,1);choice(p,'system',['single-phase','three-phase']);
      const factor=p.system==='three-phase'?Math.sqrt(3):1,vb=p.v_base_h_kv/p.turns_ratio,ib=p.s_base_mva*1000/(factor*vb),zb=vb*vb/p.s_base_mva,zhb=p.v_base_h_kv**2/p.s_base_mva;
      const zre=p.z_re_ohm/zb,zim=p.z_im_ohm/zb,S=factor*p.v_actual_l_kv*p.current_a/1000;
      const bases=Array.from({length:41},(_,i)=>20+i*4.5);
      return{metrics:{v_base_l_kv:vb,i_base_l_a:ib,i_base_h_a:ib/p.turns_ratio,z_base_l_ohm:zb,z_base_h_ohm:zhb,v_pu:p.v_actual_l_kv/vb,i_pu:p.current_a/ib,z_pu_re:zre,z_pu_im:zim,s_pu:S/p.s_base_mva,physical_s_mva:S,physical_p_mw:S*p.power_factor,recovered_z_re_ohm:zre*zb,recovered_z_im_ohm:zim*zb,referred_z_re_ohm:p.z_re_ohm*p.turns_ratio**2},
        checks:{reconstruction_re:zre*zb-p.z_re_ohm,reconstruction_im:zim*zb-p.z_im_ohm,referral_invariance:p.z_re_ohm*p.turns_ratio**2/zhb-zre,power_base_identity:(p.v_actual_l_kv/vb)*(p.current_a/ib)-S/p.s_base_mva},
        plots:[plot(bases,{'Re(Zpu)':bases.map(b=>p.z_re_ohm*b/vb**2),'Im(Zpu)':bases.map(b=>p.z_im_ohm*b/vb**2)},'Sbase / MVA','pu'),plot(bases,{'recovered Re(Z)':bases.map(()=>p.z_re_ohm),'recovered Im(Z)':bases.map(()=>p.z_im_ohm)},'Sbase / MVA','ohm')]};
    }
  };
  function solve(module,parameters={}){
    if(!defaults[module])throw Error('Unknown teaching module');
    const p={...defaults[module],...parameters};
    Object.entries(defaults[module]).forEach(([key,value])=>{if(typeof value==='number'&&(typeof p[key]!=='number'||!Number.isFinite(p[key])))throw Error(key+' must be finite');});
    const r=handlers[module](p);return{module,parameters:p,...r};
  }
  return{defaults,solve,wrap};
});
