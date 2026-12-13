(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ECE685StageDiagrams=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const palette={ink:'#29262e',purple:'#512888',red:'#a33e3e',blue:'#0877a0',gold:'#b57813',teal:'#087e75',muted:'#696273'};
  const style=`.ed-wire{fill:none;stroke:#29262e;stroke-width:2.3;stroke-linecap:round;stroke-linejoin:round}.ed-axis{fill:none;stroke:#b9b1c3;stroke-width:1}.ed-text{font:14px system-ui,sans-serif;fill:#696273}.ed-label{font:16px system-ui,sans-serif;fill:#29262e}.ed-heading{font:600 17px system-ui,sans-serif;fill:#512888}.ed-math{font:italic 21px "Times New Roman",Times,serif;fill:#29262e}.ed-small{font:12px system-ui,sans-serif;fill:#696273}.ed-quantity{font-family:"Times New Roman",Times,serif;font-style:italic;font-size:1.1em}.ed-core{stroke:#8b8691;stroke-width:1.4;fill:none}.stage-circuit-wire{fill:none;stroke:#29262e;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}.stage-circuit-core{fill:none;stroke:#8b8691;stroke-width:1.4}.stage-circuit-symbol{font:italic 22px "Times New Roman",Times,serif;fill:#29262e}.stage-circuit-value{font:14px system-ui,sans-serif;fill:#5a5363}.stage-circuit-heading{font:600 16px system-ui,sans-serif;fill:#512888}`;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Braced indices belong to authored labels, including the static SVG exported at build time.
  // Escape every literal chunk before adding SVG text spans.
  function labelText(value) {
    return String(value).split(/([A-Za-zΑ-ωΔ′]+_\{[A-Za-zΑ-ω0-9,]+\})/u).map(part=>{
      const match=part.match(/^([A-Za-zΑ-ωΔ′]+)_\{([A-Za-zΑ-ω0-9,]+)\}$/u);
      return match ? `<tspan class="ed-quantity">${sub(match[1],match[2])}</tspan>` : esc(part);
    }).join('');
  }
  const sub=(s,i)=>`${s}<tspan baseline-shift="sub" font-size="72%" font-style="normal">${i}</tspan>`;
  function context(kind,lang){
    const zh=lang==='zh',w=(cn,en)=>zh?cn:en;
    const f=(n,d=2)=>n===null?w('未定义','Undefined'):(Math.abs(n)<.5*10**-d?0:n).toLocaleString(zh?'zh-CN':'en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
    const complex=(re,im,d=3)=>`${f(re,d)} ${im<0?'−':'+'} j${f(Math.abs(im),d)}`;
    const t=(x,y,s,cls='ed-text',anchor='middle',color)=>`<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}"${color?` style="fill:${color}"`:''}>${labelText(s)}</text>`;
    const math=(x,y,s,anchor='middle')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" class="ed-math">${s}</text>`;
    const path=(d,color=palette.ink,width=2.3,dash='')=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"${dash?` stroke-dasharray="${dash}"`:''} stroke-linecap="round" stroke-linejoin="round"/>`;
    const line=(x1,y1,x2,y2,color=palette.ink,width=2.3,dash='')=>path(`M${x1} ${y1}L${x2} ${y2}`,color,width,dash);
    const arrow=(x1,y1,x2,y2,color='purple',dash='')=>`<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${palette[color]}" stroke-width="2.2"${dash?` stroke-dasharray="${dash}"`:''} marker-end="url(#ed-${kind}-${color})"/>`;
    const node=(x,y,open=false,color=palette.ink)=>`<circle cx="${x}" cy="${y}" r="${open?3.5:2.8}" fill="${open?'#fff':color}" stroke="${color}" stroke-width="1.7"/>`;
    function component(x1,y1,x2,y2,type='z',color=palette.ink,dot=false){
      const length=Math.hypot(x2-x1,y2-y1),angle=Math.atan2(y2-y1,x2-x1)*180/Math.PI,start=length*.25,end=length*.75;
      let body=line(0,0,start,0,color)+line(end,0,length,0,color);
      if(type==='coil'){
        const step=(end-start)/4;
        body+=path(`M${start} 0`+Array.from({length:4},()=>`a${step/2} ${step/2} 0 0 1 ${step} 0`).join(''),color);
      }else body+=`<rect x="${start}" y="-8" width="${end-start}" height="16" fill="#fff" stroke="${color}" stroke-width="2.3"/>`;
      if(dot)body+=`<circle cx="${length*.12}" cy="-8" r="3.2" fill="${color}"/>`;
      return `<g transform="translate(${x1} ${y1}) rotate(${angle})">${body}</g>`;
    }
    function pair(x,y,h=120){return component(x,y,x,y+h,'coil')+component(x+50,y+h,x+50,y,'coil')+path(`M${x+22} ${y+20}V${y+h-20} M${x+28} ${y+20}V${y+h-20}`, '#8b8691',1.4);}
    function axes(cx,cy,r=110){return `<circle cx="${cx}" cy="${cy}" r="${r}" class="ed-axis" stroke-dasharray="3 5"/>`+line(cx-r-12,cy,cx+r+12,cy,'#b9b1c3',1)+line(cx,cy-r-12,cx,cy+r+12,'#b9b1c3',1)+t(cx+r+12,cy+19,'Re / V','ed-small')+t(cx+10,cy-r-12,'Im / V','ed-small','start');}
    function vector(cx,cy,z,scale,color,name,label=name){
      if(z.rms<1e-10)return node(cx,cy,false,palette[color]);
      const dx=z.re*scale,dy=-z.im*scale,length=Math.hypot(dx,dy);
      return `<g data-phasor="${name}">`+arrow(cx,cy,cx+dx,cy+dy,color)+t(cx+dx+dx/length*16,cy+dy+dy/length*16+5,label,'ed-label','middle',palette[color])+'</g>';
    }
    // The winding starts are dotted. Delta order names those directed endpoints;
    // it does not change the fixed abc supply or the paired coil colors.
    function connection(cx,cy,connection,type='z',upper=false,order='abc',scale=1){
      const labels=upper?['A','B','C']:['a','b','c'],colors=[palette.red,palette.blue,palette.gold];
      const points=connection==='wye'?[[cx+110*scale,cy],[cx-55*scale,cy+95*scale],[cx-55*scale,cy-95*scale]]:[[cx+110*scale,cy+85*scale],[cx-110*scale,cy+85*scale],[cx,cy-105*scale]];
      let body='';
      points.forEach(([x,y],i)=>{
        const target=connection==='wye'?[cx,cy]:points[order==='abc'?(i+1)%3:(i+2)%3];
        body+=component(x,y,...target,type,colors[i],type==='coil')+node(x,y,true,colors[i]);
        const dx=x-cx,dy=y-cy,n=Math.hypot(dx,dy);
        body+=t(x+dx/n*21,y+dy/n*21+5,labels[i],'ed-label','middle',colors[i]);
      });
      if(connection==='wye')body+=node(cx,cy)+t(cx+12,cy+23,upper?'N':'n','ed-label','start');
      return body;
    }
    const markers=Object.entries(palette).filter(([name])=>name!=='muted'&&name!=='ink').map(([name,color])=>`<marker id="ed-${kind}-${name}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${color}"/></marker>`).join('');
    return{w,f,complex,t,math,path,line,arrow,node,component,pair,axes,vector,connection,defs:`<style>${style}</style><defs>${markers}</defs>`};
  }
  function overview(r,c){
    const {w,f,t,path,line,arrow,node}=c,m=r.metrics,p=r.parameters;
    let b=t(400,29,w('电力系统单线图与功率平衡','One-line diagram and power balance'),'ed-heading');
    b+=path('M98 155H186 M242 155H335 M335 155H615 M615 155H705 M615 155V224');
    b+=`<circle cx="75" cy="155" r="23" fill="#fff" stroke="${palette.ink}" stroke-width="2.3"/>`+path('M60 155q7-17 15 0t15 0');
    b+=`<circle cx="204" cy="155" r="18" fill="#fff" stroke="${palette.ink}" stroke-width="2.3"/><circle cx="224" cy="155" r="18" fill="#fff" stroke="${palette.ink}" stroke-width="2.3"/>`;
    b+=line(335,130,335,180,palette.ink,4)+line(615,130,615,180,palette.ink,4)+node(615,155);
    b+=path('M605 224H625 M605 235H625 M615 235V265 M707 146L723 155L707 164',palette.ink);
    b+=arrow(380,128,530,128,'purple')+t(455,110,w('输电线路','Transmission line'),'ed-label');
    b+=t(75,98,w('发电机','Generator'),'ed-label')+t(214,98,w('变压器','Transformer'),'ed-label')+t(720,98,w('负荷','Load'),'ed-label');
    b+=t(75,210,'PG = '+f(m.generator_mw,1)+' MW')+t(75,233,'QG = '+f(m.generator_mvar,1)+' Mvar');
    b+=t(280,270,w('变压器损耗：','Transformer loss: ')+f(p.transformer_loss_mw,1)+' MW');
    b+=t(455,190,f(p.transmission_kv,0)+' kV · '+f(m.transmission_current_a,1)+' A');
    b+=t(455,213,w('线路损耗：','Line loss: ')+f(p.line_loss_mw,1)+' MW');
    b+=t(711,208,'PL = '+f(p.load_mw,1)+' MW')+t(711,232,'QL = '+f(p.load_mvar,1)+' Mvar');
    b+=t(615,296,'Qc = '+f(p.shunt_mvar,1)+' Mvar','ed-label','middle',palette.teal);
    b+=line(35,321,765,321,'#e5dfec',1)+t(400,349,'PG = PL + Pline,loss + PT,loss','ed-label')+t(400,377,'QG + Qc = QL + Qline + QT','ed-label');
    b+=t(400,407,w('三相系统采用单线表示；并联电容提供无功。','One line represents the three-phase system; the shunt supplies reactive power.'));
    return{height:430,body:b};
  }
  function generation(r,c){
    const {w,f,t,line}=c,m=r.metrics,p=r.parameters,maximum=Math.max(p.accredited_mw,m.capacity_target_mw,m.mix_accredited_mw,m.annual_target_mw)*1.1;
    let b=t(400,29,w('容量规划：日峰值与年度净负荷分别核查','Capacity planning: daily and annual cases'),'ed-heading');
    const x=v=>240+v/maximum*475;
    const bar=(y,name,value,color)=>t(220,y+5,name,'ed-text','end')+`<rect x="240" y="${y-12}" width="${x(value)-240}" height="24" fill="${color}" rx="2"/>`+t(735,y+5,f(value,0),'ed-text','start');
    b+=t(45,65,w('L03 · 日峰值与备用','L03 · Daily peak and reserve'),'ed-label','start')+t(735,65,'MW','ed-text','start');
    b+=bar(105,w('日峰值负荷','Daily peak'),m.daily_peak_mw,palette.blue)+bar(147,w('含备用的容量目标','Target with reserve'),m.capacity_target_mw,palette.purple)+bar(189,w('现有可信容量','Existing accredited'),p.accredited_mw,palette.teal);
    b+=line(x(m.capacity_target_mw),88,x(m.capacity_target_mw),205,palette.purple,1.5,'4 4');
    b+=t(400,229,w('日能量：','Daily energy: ')+f(m.energy_mwh,0)+' MWh · '+w('缺额：','Shortfall: ')+f(m.capacity_gap_mw,0)+' MW');
    b+=line(35,249,765,249,'#e5dfec',1)+t(45,280,w('L04 · 年度组合与容量可信度','L04 · Annual mix and capacity credit'),'ed-label','start');
    b+=bar(320,w('年度容量目标','Annual target'),m.annual_target_mw,palette.purple);
    let start=240;
    const segments=[['CC',m.cc_units*543,palette.blue],['GT',(m.gt_units_load+m.extra_gt_prm)*211,palette.gold],[w('风电','Wind'),p.wind_mw*p.wind_credit,palette.teal],[w('光伏','Solar'),p.solar_mw*p.solar_credit,palette.red]];
    segments.forEach(([,v,color])=>{b+=`<rect x="${start}" y="355" width="${v/maximum*475}" height="24" fill="${color}"/>`;start+=v/maximum*475;});
    b+=t(220,373,w('建成组合可信容量','Planned accredited mix'),'ed-text','end')+t(735,373,f(m.mix_accredited_mw,0),'ed-text','start');
    b+=line(x(m.annual_target_mw),302,x(m.annual_target_mw),388,palette.purple,1.5,'4 4');
    b+=t(400,410,`CC: ${m.cc_units} × 543 MW · GT: (${m.gt_units_load} + ${m.extra_gt_prm}) × 211 MW`);
    b+=t(400,437,w('蓝：CC · 金：GT · 绿：风电信用 · 红：光伏信用；横向长度按 MW 比例。','Blue: CC · Gold: GT · Teal: wind credit · Red: solar credit; bar length scales with MW.'));
    return{height:460,body:b};
  }
  function singlePhase(r,c){
    const {w,f,t,math,path,line,arrow,node,component}=c,m=r.metrics,p=r.parameters;
    let b=t(400,29,w('单相负荷、并联补偿与复功率','Single-phase load, shunt correction and complex power'),'ed-heading');
    b+=t(250,64,w('电容与原负荷并联','Capacitor in parallel with the original load'),'ed-label')+t(640,64,w('功率三角形','Power triangle'),'ed-label');
    b+=path('M90 118H410 M90 246H410 M90 118V158 M90 202V246 M270 118V148 M270 216V246');
    b+=`<circle cx="90" cy="180" r="22" fill="#fff" stroke="${palette.ink}" stroke-width="2.3"/>`+path('M76 180q7-16 14 0t14 0');
    b+=component(270,148,270,216)+math(306,188,'Z');
    b+=arrow(130,98,197,98,'purple')+t(168,83,'I_{s} = '+f(m.current_after_a)+' A');
    b+=t(90,279,f(p.voltage_rms,0)+' V RMS')+t(270,279,'I_{load} = '+f(p.current_rms)+' A');
    b+=`<g opacity="${m.capacitance_uf>0?1:.35}">`+line(410,118,410,174,palette.teal)+line(396,174,424,174,palette.teal)+line(396,186,424,186,palette.teal)+line(410,186,410,246,palette.teal)+node(410,118,false,palette.teal)+node(410,246,false,palette.teal)+'</g>';
    b+=t(410,279,'C = '+f(m.capacitance_uf)+' μF','ed-text','middle',palette.teal)+t(250,312,'Q_{c} = '+f(m.capacitor_var)+' var · '+w('补偿后功率因数：','Corrected pf: ')+f(m.corrected_pf,3));
    const ox=m.p_w<0?720:540,oy=188,scale=Math.min(175/(Math.abs(m.p_w)||1),86/(Math.abs(m.q_var)||1)),px=ox+m.p_w*scale,qy=oy-m.q_var*scale,after=oy-(m.q_var-m.capacitor_var)*scale;
    b+=line(515,oy,756,oy,'#b9b1c3',1)+line(ox,85,ox,291,'#b9b1c3',1)+t(755,oy+22,'+P','ed-small')+t(ox-5,84,'+Q','ed-small','end');
    b+=line(ox,oy,px,oy,palette.blue,3)+line(px,oy,px,qy,palette.gold,3)+`<g data-phasor="S">${arrow(ox,oy,px,qy,'purple')}</g>`;
    if(Math.abs(m.p_w)>1e-8)b+=math((ox+px)/2,oy+(m.q_var<0?-12:25),'P');
    if(Math.abs(m.q_var)>1e-8)b+=math(px+18,(oy+qy)/2+5,'Q');
    if(m.s_va>1e-8)b+=math((ox+px)/2-24,(oy+qy)/2+(m.q_var<0?19:-8),'S');
    if(m.capacitor_var>1e-8)b+=arrow(ox,oy,px,after,'teal','5 4');
    b+=t(645,321,'P = '+f(m.p_w)+' W')+t(645,344,'Q = '+f(m.q_var)+' var')+t(645,367,'|S| = '+f(m.s_va)+' VA');
    b+=t(230,358,w('紫：电源电流 · 绿：并联电容','Purple: supply current · Teal: shunt capacitor'))+t(230,381,w('负荷吸收的 Q 与电容提供的 Q_{c} 分开记账。','Keep load Q and capacitor supply Q_{c} separate.'));
    b+=t(400,418,w('功率向量使用同一比例；虚线为补偿后的复功率。零电容支路淡显。','Power vectors share one scale; dashed vector is corrected power. An inactive capacitor is faded.'));
    return{height:440,body:b};
  }
  function threePhase(r,c){
    const {w,f,t,line,axes,vector,connection}=c,m=r.metrics,p=r.parameters,z=r.phasors;
    let b=t(400,29,w('平衡三相相量与实际负荷接线','Balanced phasors and load connection'),'ed-heading');
    b+=t(200,64,w('相电压与线电压 · RMS','Phase and line voltages · RMS'),'ed-label')+t(595,64,p.connection==='wye'?w('星形 Y 负荷','Wye Y load'):w('三角形 Δ 负荷','Delta Δ load'),'ed-label');
    const scale=104/Math.max(z.Va.rms,z.Vab.rms);
    b+=axes(200,204,110)+vector(200,204,z.Va,scale,'red','Va','V_{a}')+vector(200,204,z.Vb,scale,'blue','Vb','V_{b}')+vector(200,204,z.Vc,scale,'gold','Vc','V_{c}')+vector(200,204,z.Vab,scale,'purple','Vab','V_{ab}');
    b+=line(395,80,395,330,'#e5dfec',1)+connection(595,204,p.connection,'z',true,'abc',.87);
    b+=t(200,351,p.sequence+' · ∠V_{a} = '+f(z.Va.angle_deg,0)+'°')+t(200,376,'|V_{a}| = '+f(z.Va.rms)+' V · |V_{ab}| = '+f(z.Vab.rms)+' V');
    b+=t(595,351,'Z_{branch} = '+c.complex(p.resistance,p.reactance,1)+' Ω')+t(595,376,'V_{branch} = '+f(m.branch_voltage)+' V')+t(595,401,'I_{branch} = '+f(m.branch_current_a)+' A · I_{line} = '+f(m.line_current_a)+' A');
    b+=t(200,401,'∠V_{ab} = '+f(z.Vab.angle_deg,0)+'°');
    b+=t(400,437,p.connection==='wye'?w('相量共享坐标与比例；星点 N 为公共节点，不表示接地。','Phasors share axes and scale; star point N is a common node, with no grounding assumed.'):w('相量共享坐标与比例；Δ 支路形成闭环，没有中性端子。','Phasors share axes and scale; delta branches form a closed loop with no neutral terminal.'));
    return{height:460,body:b};
  }
  function transformers(r,c){
    const {w,f,t,math,path,line,arrow,node,pair}=c,m=r.metrics,p=r.parameters;
    let b=t(400,29,w('理想绕组模型与三相线量','Ideal winding model and three-phase line quantities'),'ed-heading');
    b+=t(225,69,'H: '+(p.h_connection==='wye'?'Y':'Δ'),'ed-label')+t(625,69,'L: '+(p.l_connection==='wye'?'Y':'Δ'),'ed-label');
    b+=path('M95 140H375 M95 260H375 M425 140H705 M425 260H705')+pair(375,140);
    [[95,140],[95,260],[705,140],[705,260]].forEach(([x,y])=>{b+=node(x,y,true);});
    b+=math(73,150,'+')+math(73,269,'−')+math(728,150,'+')+math(728,269,'−');
    b+=math(73,208,sub('E','H'))+math(728,208,sub('E','L'))+math(400,105,'a : 1');
    b+=arrow(130,118,205,118,'red')+arrow(595,118,670,118,'blue')+t(168,98,'I_{coil,H} = '+f(m.h_winding_a,1)+' A')+t(632,98,'I_{coil,L} = '+f(m.l_winding_a,1)+' A');
    b+=t(240,187,'E_{H} = '+f(m.h_winding_kv,3)+' kV')+t(585,187,'E_{L} = '+f(m.l_winding_kv,3)+' kV')+t(240,213,'V_{LL,H} = '+f(p.h_kv,3)+' kV')+t(585,213,'V_{LL,L} = '+f(m.l_line_kv,3)+' kV');
    b+=t(400,294,'a = '+f(p.turns_ratio,3)+' · k_{LL} = '+f(m.line_ratio,3),'ed-label');
    b+=line(35,315,765,315,'#e5dfec',1)+t(230,348,w('绕组关系：E_{H} / E_{L} = a','Winding relation: E_{H} / E_{L} = a'),'ed-label')+t(585,348,w('线电压比：a k_{H} / k_{L}','Line-voltage ratio: a k_{H} / k_{L}'),'ed-label');
    b+=t(230,375,w('图中电流为绕组电流，按理想安匝关系换算。','Arrows show winding currents from ideal ampere-turn balance.'))+t(585,375,'k_{Y} = √3 · k_{Δ} = 1');
    b+=t(400,409,w('图示理想绕组幅值；损耗与电压调整率在下方曲线核查，相移需另给接线约定。','Ideal winding magnitudes shown; inspect losses below. Phase displacement requires connection conventions.'));
    return{height:435,body:b};
  }
  function perUnit(r,c){
    const {w,f,t,math,path,line,node,pair,component}=c,m=r.metrics,p=r.parameters,three=p.system==='three-phase';
    let b=t(400,29,w('阻抗折算与协调电压基准','Impedance referral and coordinated voltage bases'),'ed-heading');
    b+=t(215,65,'H: '+(three?'V_{b,LL}':'V_{b}')+' = '+f(p.v_base_h_kv,2)+' kV','ed-label')+t(610,65,'L: '+(three?'V_{b,LL}':'V_{b}')+' = '+f(m.v_base_l_kv,2)+' kV','ed-label');
    b+=path('M95 135H370 M95 255H370 M420 135H695 M420 255H695')+pair(370,135)+component(695,135,695,255);
    b+=node(95,135,true)+node(95,255,true)+math(395,110,'a : 1')+math(743,208,sub('Z','L'));
    b+=t(215,185,'Z_{H} = a² Z_{L}','ed-label')+t(215,214,w('折算至高压侧','Referred to the HV side'));
    b+=t(585,184,'Z_{L} = '+c.complex(p.z_re_ohm,p.z_im_ohm,2)+' Ω')+t(585,210,'a = '+f(p.turns_ratio,3));
    b+=t(215,288,'Z_{b,H} = '+f(m.z_base_h_ohm,3)+' Ω')+t(585,288,'Z_{b,L} = '+f(m.z_base_l_ohm,3)+' Ω');
    b+=t(215,312,'I_{b,H} = '+f(m.i_base_h_a,1)+' A')+t(585,312,'I_{b,L} = '+f(m.i_base_l_a,1)+' A');
    b+=line(35,333,765,333,'#e5dfec',1)+t(400,363,'z_{pu} = Z_{H} / Z_{b,H} = Z_{L} / Z_{b,L} = '+c.complex(m.z_pu_re,m.z_pu_im,4),'ed-label');
    b+=t(400,390,'S_{b} = '+f(p.s_base_mva,0)+' MVA · '+w('还原 Z_{L} = ','Recovered Z_{L} = ')+c.complex(m.recovered_z_re_ohm,m.recovered_z_im_ohm,2)+' Ω');
    b+=t(400,423,three?w('三相基准使用总三相容量和线电压；单相等效支路表示阻抗折算。','Three-phase bases use total S and line voltage; the branch illustrates impedance referral.'):w('单相基准使用单相容量和端电压；改变基准不改变实际阻抗。','Single-phase bases use terminal V and single-phase S; changing bases preserves physical impedance.'));
    return{height:445,body:b};
  }
  function banks(r,c){
    const {w,f,t,math,line,connection,vector}=c,m=r.metrics,p=r.parameters;
    let b=t(400,29,w('三相绕组接线、同名端与端口相移','Three-phase windings, paired dots and terminal displacement'),'ed-heading');
    b+=t(205,55,'H: '+(p.h_connection==='wye'?'Y':'Δ'),'ed-label')+t(595,55,'L: '+(p.l_connection==='wye'?'Y':'Δ'),'ed-label')+math(400,128,'a = '+esc(f(p.turns_ratio,2)));
    b+=connection(205,185,p.h_connection,'coil',true,p.h_delta_order,.86)+connection(595,185,p.l_connection,'coil',false,p.l_delta_order,.86);
    b+=t(205,308,'V_{LL,H} = '+f(p.h_kv,3)+' kV')+t(595,308,'V_{LL,L} = '+f(m.l_line_kv,3)+' kV');
    b+=t(205,331,'E_{coil,H} = '+f(m.h_winding_kv,3)+' kV')+t(595,331,'E_{coil,L} = '+f(m.l_winding_kv,3)+' kV');
    b+=t(205,354,p.h_connection==='delta'?(p.h_delta_order==='abc'?'AB · BC · CA':'AC · BA · CB'):w('星点 N，不假定接地','Star point N; no grounding assumed'));
    b+=t(595,354,p.l_connection==='delta'?(p.l_delta_order==='abc'?'ab · bc · ca':'ac · ba · cb'):w('星点 n，不假定接地','Star point n; no grounding assumed'));
    b+=line(35,375,765,375,'#e5dfec',1);
    const delta=m.delta_lh_deg*Math.PI/180,base={re:1,im:0,rms:1},lv={re:Math.cos(delta),im:Math.sin(delta),rms:1};
    b+=line(75,434,290,434,'#b9b1c3',1)+vector(105,434,base,90,'red','H')+vector(105,434,lv,55,'blue','L');
    b+=t(485,410,'k_{LL} = '+f(m.line_ratio,3)+' · δ_{LH} = '+f(m.delta_lh_deg,0)+'°','ed-label')+t(485,436,'I_{line,H} = '+f(m.h_line_a,1)+' A · I_{line,L} = '+f(m.l_line_a,1)+' A');
    b+=t(485,464,w('相量只比较方向；H 线电压为 0° 参考。','Phasors compare angles only; H line voltage is the 0° reference.'));
    b+=t(400,525,w('同色绕组为配对线圈，圆点为同名端；相移由端子连接方向决定。','Matching colors pair the coils; dots identify their starts. Directed terminal joining sets displacement.'));
    return{height:550,body:b};
  }
  function transformerNetworkDiagram(svg,r,lang){
    const c=context('transformer-network',lang),words=c.w,fmt=(n,d=3)=>c.f(n,d);
    const m=r.metrics,p=r.parameters;
    const value=(x,y,s)=>`<text x="${x}" y="${y}" text-anchor="middle" class="stage-circuit-value">${labelText(s)}</text>`;
    const symbol=(x,y,s)=>`<text x="${x}" y="${y}" text-anchor="middle" class="stage-circuit-symbol">${s}</text>`;
    // Revised L18 slide 17: H-side series impedance and separate ideal-transformer ports.
    // The complex ratio is in pu on fixed bases, rather than the physical turns ratio.
    svg.setAttribute('viewBox','0 0 800 365');
    svg.innerHTML=`<title>${esc(words('Y–Δ 变压器正序等效电路','Y–Δ transformer positive-sequence equivalent circuit'))}</title>
      <desc>${esc(words('高压侧串联等效阻抗连接理想变压器。高、低压侧回路彼此电气隔离。两侧电压上正下负，高压电流流入、低压电流流出。所有相量采用固定基准的标幺值，忽略励磁支路。','H-side series impedance feeds an ideal transformer with electrically separate H and L ports. Voltage references are positive at the top; H current enters and L current leaves. Phasors use fixed per-unit bases; excitation is neglected.'))}</desc>
      <defs>
        <marker id="stage-circuit-h-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10" fill="none" stroke="#a33e3e" stroke-width="1.5"/></marker>
        <marker id="stage-circuit-l-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10" fill="none" stroke="#0877a0" stroke-width="1.5"/></marker>
      </defs>
      <text x="400" y="28" text-anchor="middle" class="stage-circuit-heading">${esc(words('Y–Δ 正序等效电路','Y–Δ positive-sequence equivalent circuit'))}</text>
      <g class="stage-circuit-wire">
        <path d="M115 140H250 M335 140H475V152 M475 252V265H115 M525 152V140H720 M525 252V265H720"/>
        <rect x="250" y="127" width="85" height="26"/>
        <path d="M475 152a12.5 12.5 0 0 1 0 25a12.5 12.5 0 0 1 0 25a12.5 12.5 0 0 1 0 25a12.5 12.5 0 0 1 0 25 M525 152a12.5 12.5 0 0 0 0 25a12.5 12.5 0 0 0 0 25a12.5 12.5 0 0 0 0 25a12.5 12.5 0 0 0 0 25"/>
        <g fill="#fff"><circle cx="115" cy="140" r="3.5"/><circle cx="115" cy="265" r="3.5"/><circle cx="720" cy="140" r="3.5"/><circle cx="720" cy="265" r="3.5"/></g>
      </g>
      <path d="M497 151V253 M503 151V253" class="stage-circuit-core"/>
      <path d="M145 76H215" fill="none" stroke="#a33e3e" stroke-width="2" marker-end="url(#stage-circuit-h-arrow)"/>
      <path d="M615 76H685" fill="none" stroke="#0877a0" stroke-width="2" marker-end="url(#stage-circuit-l-arrow)"/>
      ${symbol(180,57,sub('i','H'))}${symbol(650,57,sub('i','L'))}
      ${value(180,101,fmt(r.phasors.IH_pu.rms)+' pu ('+fmt(m.h_line_a,1)+' A)')}
      ${value(650,101,fmt(r.phasors.IL_pu.rms)+' pu ('+fmt(m.l_line_a,1)+' A)')}
      ${symbol(293,113,sub('z','eq'))}
      ${value(293,192,fmt(m.z_pu_re)+' + j'+fmt(m.z_pu_im)+' pu')}
      ${value(293,215,words('折算至高压侧的串联阻抗','H-side series impedance'))}
      ${symbol(500,65,(p.tap===1?'':'τ')+'e<tspan baseline-shift="super" font-size="70%">j30°</tspan> : 1')}
      ${value(500,90,p.tap===1?words('额定：τ = 1 · 第 17 页','Nominal: τ = 1 · slide 17'):words('分接扩展：τ = ','Tap extension: τ = ')+fmt(p.tap))}
      ${value(500,113,words('标幺理想变压器','Per-unit ideal transformer'))}
      ${symbol(82,149,'+')}${symbol(82,273,'−')}${symbol(82,207,sub('v','H'))}
      ${symbol(751,149,'+')}${symbol(751,273,'−')}${symbol(751,207,sub('v','L'))}
      ${value(225,298,'v_{H} = 1.000∠0° pu')}
      ${value(625,298,'v_{L} = '+fmt(m.l_voltage_pu)+'∠'+fmt(m.l_angle_deg,1)+'° pu')}
      ${value(225,320,words('高压线电压：','HV line voltage: ')+fmt(p.h_kv)+' kV')}
      ${value(625,320,words('低压线电压：','LV line voltage: ')+fmt(m.l_line_kv)+' kV')}
      ${value(400,351,words('平衡正序 · 忽略励磁支路 · 保持电压基准不变','Balanced positive sequence · excitation neglected · fixed voltage bases'))}`;
  }
  function review(r,c){
    const p=r.parameters,m=r.metrics;
    if(p.focus==='single-phase')return singlePhase({parameters:{...p,delta_deg:p.v_phase_deg-p.i_phase_deg},metrics:{...m,s_va:p.voltage_rms*p.current_rms,capacitor_var:0,capacitance_uf:0,current_after_a:p.current_rms,corrected_pf:m.pf}},c);
    if(p.focus==='three-phase')return threePhase({parameters:{connection:'delta',sequence:'abc',resistance:p.delta_r,reactance:p.delta_x},phasors:r.phasors,metrics:{branch_voltage:p.delta_voltage_ll,branch_current_a:p.delta_voltage_ll/Math.hypot(p.delta_r,p.delta_x),line_current_a:m.delta_line_a}},c);
    const {w,f,t,line,path}=c,max=Math.max(p.gt_fixed+p.gt_variable*8760,p.cc_fixed+p.cc_variable*8760,1),x=h=>90+h/8760*620,y=v=>315-v/max*220;
    let b=t(400,29,w('经济性筛选曲线与可信容量目标','Screening curves and accredited capacity target'),'ed-heading');
    b+=line(90,85,90,315,'#b9b1c3',1)+line(90,315,725,315,'#b9b1c3',1)+t(90,70,'$/MW-year','ed-text','start')+t(725,340,'h/year','ed-text','end');
    for(const [name,color,fixed,variable] of [['GT',palette.gold,p.gt_fixed,p.gt_variable],['CC',palette.blue,p.cc_fixed,p.cc_variable]]){
      b+=line(x(0),y(fixed),x(8760),y(fixed+variable*8760),color,2.8)+t(740,y(fixed+variable*8760)+5,name,'ed-label','start',color);
    }
    b+=line(x(p.hours),85,x(p.hours),315,palette.purple,1.5,'4 4')+t(x(p.hours),338,f(p.hours,0),'ed-text');
    b+=t(400,376,'T* = '+f(m.crossover_hours,0)+' h · '+w('容量目标：','Capacity target: ')+f(m.required_capacity_mw,1)+' MW','ed-label');
    b+=t(400,407,w('按运行时长比较成本；容量目标按峰值与规划备用率计算。','Compare costs at the operating duration; the capacity target includes planning reserve.'));
    return{height:435,body:b};
  }
  function phaseGeometry(r,c,box={x:50,y:65,w:390,h:180}){
    const {t,line,f}=c,points=r.geometry.positions,xs=points.map(q=>q.x),ys=points.map(q=>q.y);
    const xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
    const scale=Math.min((box.w-50)/Math.max(xmax-xmin,1),(box.h-45)/Math.max(ymax-ymin,1));
    const coords=points.map(q=>[box.x+box.w/2+(q.x-(xmin+xmax)/2)*scale,box.y+box.h/2-(q.y-(ymin+ymax)/2)*scale]);
    let body='';for(const [i,j] of [[0,1],[1,2],[2,0]])body+=line(...coords[i],...coords[j],'#b9b1c3',1.3,'4 5');
    coords.forEach(([x,y],i)=>{body+=`<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="${[palette.red,palette.blue,palette.gold][i]}" stroke-width="2.5"/>`+t(x,y-20,'P_{'+(i+1)+'}','ed-label');});
    body+=t(box.x+box.w/2,box.y+box.h+15,c.w('相位置按距离比例绘制；导线尺寸放大。','Positions to scale; conductor sizes enlarged.'),'ed-small');
    return body;
  }
  function piCircuit(c,{top=345,R=null,X=null,B=0,left='S',right='R',label='Zφ',neutral=true}={}){
    const {t,line,node,component,arrow,f}=c,y=top,x1=140,x2=660,bottom=y+100;
    let b=line(70,y,245,y)+line(555,y,730,y)+node(70,y,true)+node(730,y,true)+node(x1,y)+node(x2,y);
    b+=component(245,y,375,y,'z')+line(375,y,415,y)+component(415,y,555,y,'coil');
    for(const x of [x1,x2]){b+=line(x,y,x,y+43)+line(x-15,y+43,x+15,y+43)+line(x-15,y+54,x+15,y+54)+line(x,y+54,x,bottom)+node(x,bottom);}
    b+=line(x1-30,bottom,x2+30,bottom,'#8b8691',1.7)+t(70,y-18,left,'ed-label')+t(730,y-18,right,'ed-label');
    b+=t(310,y-25,R===null?'R_{φ}':f(R,3)+' Ω','ed-label')+t(485,y-25,X===null?'jX_{φ}':'j'+f(X,3)+' Ω','ed-label');
    b+=t(x1-22,y+77,'j'+f(B/2,4)+' mS','ed-text','end')+t(x2+22,y+77,'j'+f(B/2,4)+' mS','ed-text','start');
    b+=arrow(x1+24,y+8,x1+24,y+39,'teal')+arrow(x2-24,y+8,x2-24,y+39,'teal');
    b+=t(400,bottom+27,c.w('n：平衡三相中性参考','n: balanced three-phase neutral reference'),'ed-small');
    return b;
  }
  function lineConductor(r,c){
    const {w,f,t,line,path,arrow,component}=c,m=r.metrics,p=r.parameters;
    let b=t(400,29,w('双线回路：电阻与磁通链','Two-wire loop: resistance and flux linkage'),'ed-heading');
    for(const [x,sign,color] of [[190,'+I',palette.red],[590,'−I',palette.blue]]){
      for(const rr of [52,78])b+=`<circle cx="${x}" cy="135" r="${rr}" fill="none" stroke="${color}" stroke-width="1" stroke-dasharray="3 5" opacity=".5"/>`;
      b+=`<circle cx="${x}" cy="135" r="30" fill="#fff" stroke="${color}" stroke-width="2.5"/>`;
      b+=sign==='+I'?`<circle cx="${x}" cy="135" r="4" fill="${color}"/>`:path(`M${x-6} 129l12 12 M${x-6} 141l12-12`,color);
      b+=t(x,95,sign,'ed-label','middle',color);
    }
    b+=line(190,229,590,229)+line(190,220,190,238)+line(590,220,590,238)+t(390,252,'D = '+f(p.spacing_m,2)+' m','ed-label');
    b+=arrow(190,135,219,135,'gold')+t(190,183,'r = '+f(p.radius_mm,2)+' mm');
    b+=t(590,183,w('磁场环线示意','Magnetic field contours'),'ed-small');
    b+=t(400,280,w('尺寸不按比例；D 是回流参考距离，磁场不会在 D 处截断。','Not to scale; D sets the return reference, not a field cutoff.'),'ed-small');
    b+=line(60,300,740,300,'#e5dfec',1)+t(400,331,w('同一线路的串联电路（两根导线均计入）','Series circuit of the same loop (both conductors included)'),'ed-heading');
    b+=path('M105 390H180 M430 390H695V485H430 M180 485H105V456 M105 419V390');
    b+=`<circle cx="105" cy="437.5" r="18.5" fill="#fff" stroke="${palette.ink}" stroke-width="2.3"/>`+path('M93 437.5q6-13 12 0t12 0')+t(70,443,'V_{s}','ed-label');
    b+=component(180,390,300,390)+component(300,390,430,390,'coil')+component(430,485,300,485,'coil')+component(300,485,180,485);
    b+=arrow(115,364,166,364,'red')+arrow(685,508,634,508,'blue')+t(245,364,'R = '+f(m.resistance_ohm,3)+' Ω')+t(375,364,'X = '+f(m.reactance_ohm,3)+' Ω');
    b+=t(245,519,'R = '+f(m.resistance_ohm,3)+' Ω')+t(375,519,'X = '+f(m.reactance_ohm,3)+' Ω');
    b+=t(400,552,'Zloop = '+f(m.loop_resistance_ohm,3)+' + j'+f(m.loop_reactance_ohm,3)+' Ω','ed-label');
    b+=t(400,579,'L′cond = '+f(m.internal_mh_km,3)+' + '+f(m.external_mh_km,3)+' = '+f(m.inductance_mh_km,3)+' mH/km');
    return{height:605,body:b};
  }
  function lineInductance(r,c){
    const {w,f,t,line,path}=c,m=r.metrics;
    let b=t(400,29,w('三相位置与一个完整换位循环','Three phase positions and one complete transposition'),'ed-heading')+phaseGeometry(r,c);
    b+=t(605,95,'D12 = '+f(m.d_ab_m,3)+' m','ed-label')+t(605,131,'D23 = '+f(m.d_bc_m,3)+' m','ed-label')+t(605,167,'D31 = '+f(m.d_ca_m,3)+' m','ed-label')+t(605,211,'GMD = '+f(m.gmd_m,4)+' m','ed-heading');
    b+=t(400,284,'L′φ = 0.2 ln(GMD / GMR) = '+f(m.inductance_mh_km,5)+' mH/km','ed-label');
    b+=line(45,309,755,309,'#e5dfec',1);
    const columns=[140,390,640],orders=[['A','B','C'],['C','A','B'],['B','C','A']],ys=[380,425,470],colors=[palette.red,palette.blue,palette.gold];
    columns.forEach((x,i)=>{b+=t(x,339,w('第 ','Section ')+(i+1)+' · ℓ/3','ed-label');orders[i].forEach((phase,j)=>b+=t(x,ys[j]-12,phase,'ed-label','middle',colors['ABC'.indexOf(phase)]));});
    for(let k=0;k<3;k++){const phase='ABC'[k],route=columns.map((x,i)=>[x,ys[orders[i].indexOf(phase)]]);b+=path(`M70 ${route[0][1]}L${route[0][0]+50} ${route[0][1]}L${route[1][0]-50} ${route[1][1]}H${route[1][0]+50}L${route[2][0]-50} ${route[2][1]}H700`,colors[k],2.5);}
    ys.forEach((y,i)=>b+=t(745,y+5,'P'+(i+1),'ed-small'));
    b+=t(400,518,w('每相各占据每个位置 ℓ/3；图中交叉处没有电气连接。','Each phase occupies every position for ℓ/3; crossings are not connections.'),'ed-small');
    b+=t(400,550,'GMD = (D12 D23 D31)⅓ · X_{φ} = '+f(m.reactance_ohm,4)+' Ω','ed-label');
    b+=t(400,577,w('平衡回流已包含在每相公式中，无须再乘 2。','Balanced return is included in the phase formula; do not multiply by two.'),'ed-small');
    return{height:600,body:b};
  }
  function lineCapacitance(r,c){
    const {w,f,t,line,arrow,path}=c,m=r.metrics,p=r.parameters;
    let b=t(400,29,w('物理半径决定电容，充电电流超前电压','Physical radius sets capacitance; charging current leads voltage'),'ed-heading')+phaseGeometry(r,c,{x:35,y:65,w:350,h:145});
    b+=t(207,254,'r = '+f(p.radius_mm,2)+' mm · D_{m} = '+f(m.gmd_m,4)+' m','ed-label');
    b+=line(495,213,705,213,'#b9b1c3',1)+line(525,85,525,230,'#b9b1c3',1)+arrow(525,213,670,213,'purple')+arrow(525,213,525,97,'teal')+path('M560 213 A35 35 0 0 0 525 178',palette.gold,1.5);
    b+=t(605,241,'Vφ = '+f(m.phase_voltage_kv,2)+' kV')+t(590,95,'I_{ch} = '+f(m.charging_current_a,2)+' A','ed-label','start',palette.teal)+t(552,166,'90°','ed-small');
    b+=t(610,269,w('幅值分别归一化','Magnitudes normalized separately'),'ed-small');
    b+=t(400,304,w('标称 π：总并联电纳平均分到两端','Nominal π: split total shunt susceptance between the ends'),'ed-heading');
    b+=piCircuit(c,{top:365,B:m.susceptance_ms});
    b+=t(400,526,'B_{total} = '+f(m.susceptance_ms,6)+' mS · Q_{C} = '+f(m.capacitive_mvar,4)+' Mvar','ed-label');
    b+=t(400,555,w('Q_{C} 为线路电容提供的无功功率；吸收的无功功率 Q = −Q_{C}。','Q_{C} is the reactive power supplied by the line capacitance; absorbed reactive power Q = −Q_{C}.'),'ed-small');
    b+=t(400,579,w('充电估算采用全线相同电压；两端实际电流应各使用本端电压。','Charging estimate uses uniform voltage; each end current uses its local voltage.'),'ed-small');
    return{height:602,body:b};
  }
  function lineBundles(r,c){
    const {w,f,t,line}=c,m=r.metrics,p=r.parameters,n=p.bundle_count;
    let b=t(400,29,w('一个相间 GMD，，以及分裂导线的 GMR 与等效半径','One phase GMD, the bundle GMR and the equivalent bundle radius'),'ed-heading')+phaseGeometry(r,c,{x:30,y:75,w:330,h:135});
    b+=t(195,61,w('相束中心：相间互距','Phase-bundle centers: mutual geometry'),'ed-small');
    b+=t(195,255,'D_{m} = '+f(m.gmd_m,4)+' m','ed-label');
    b+=t(195,278,w('同一 D_{m} 用于电感与电容','Same D_{m} for inductance and capacitance'),'ed-small');
    const cx=560,cy=140,d=65,points=n===1?[[cx,cy]]:n===2?[[cx-d/2,cy],[cx+d/2,cy]]:n===3?[[cx-d/2,cy+d*Math.sqrt(3)/6],[cx+d/2,cy+d*Math.sqrt(3)/6],[cx,cy-d*Math.sqrt(3)/3]]:[[cx-d/2,cy-d/2],[cx+d/2,cy-d/2],[cx+d/2,cy+d/2],[cx-d/2,cy+d/2]];
    if(n>1)for(let i=0;i<n;i++)b+=line(...points[i],...points[(i+1)%n],'#b9b1c3',1,'4 4');
    if(n===4)b+=line(...points[0],...points[2],palette.gold,1,'4 5');
    points.forEach(([x,y],i)=>b+=`<circle cx="${x}" cy="${y}" r="11" fill="#fff" stroke="${palette.purple}" stroke-width="2.5"/>`+t(x,y+5,String(i+1),'ed-small'));
    b+=t(cx,73,n+w(' 根／相（局部放大）',' per phase (detail enlarged)'),'ed-label');
    b+=t(cx,213,n===1?w('单根导线','Single conductor'):'d = '+f(p.bundle_spacing_m,4)+' m'+(n===4?w('；对角线 √2d','; diagonal √2d'):''));
    b+=t(cx,244,'D_{s,L} = '+f(m.bundle_gmr_m,6)+' m','ed-label')+t(cx,272,'D_{s,C} = '+f(m.bundle_radius_m,6)+' m','ed-label');
    b+=line(45,292,755,292,'#e5dfec',1)+t(400,321,p.circuits===1?w('一条物理回路的每相标称 π','Per-phase nominal π of one physical circuit'):w('两条相同且互不耦合回路的并联等效','Parallel equivalent of two identical uncoupled circuits'),'ed-heading');
    b+=piCircuit(c,{top:378,R:m.equivalent_r_ohm,X:m.equivalent_x_ohm,B:m.equivalent_b_ms});
    b+=t(400,534,'Z_{B} = '+f(m.z_base_ohm,1)+' Ω · z = '+f(m.equivalent_r_pu,6)+' + j'+f(m.equivalent_x_pu,6)+' pu','ed-label');
    b+=t(400,562,'b_{total} = '+f(m.equivalent_b_pu,5)+' pu · '+w('每端 b/2','b/2 at each end'),'ed-label');
    b+=t(400,590,w('分裂导线数改变每相参数；物理回路数改变支路并联关系。','Bundle count changes phase parameters; circuit count changes parallel branches.'),'ed-small');
    return{height:613,body:b};
  }
  function lineTerminal(result, c) {
    const {w, t, f} = c;
    const m = result.metrics;
    const circuit = piCircuit(c, {top: 95, R: m.resistance_ohm, X: m.reactance_ohm,
      B: m.susceptance_ms, left: 'V_{s}', right: 'V_{r}'});
    const readings = [
      [145, w('短线路', 'Short line'), m.short_kv],
      [400, w('标称 π', 'Nominal π'), m.nominal_pi_kv],
      [655, w('分布参数', 'Distributed parameters'), m.distributed_kv]
    ];
    const values = readings.map(([x, label, voltage]) =>
      t(x, 285, label, 'ed-label') + t(x, 312, f(voltage, 3) + ' kV')).join('');
    return {height: 340, body: t(400, 30, w('空载标称 π 电路', 'Open-circuit nominal π model'), 'ed-heading')
      + circuit + t(400, 252, w('同一送端电压下的受端线电压', 'Receiving-end line voltages at the same sending-end voltage'), 'ed-heading') + values};
  }
  const handlers={'line-terminal':lineTerminal,overview,generation,'single-phase':singlePhase,'three-phase':threePhase,transformers,'per-unit':perUnit,'transformer-banks':banks,'exam-review':review,'line-conductor':lineConductor,'line-inductance':lineInductance,'line-capacitance':lineCapacitance,'line-bundles':lineBundles};
  function powerFlowNetwork(r,c,solved=false,caption=null){
    const {w,f,t,line,path,arrow,node,component,complex}=c,p={tap12:1,shift12_deg:0,branch23:1,charging23_pu:0,shunt3_pu:0,...r.parameters},n=r.network;
    let b=t(400,28,w('三母线网络：端点、设备与参考方向','Three-bus network: terminals, devices and references'),'ed-heading');
    b+=t(400,53,caption||(solved?w('已求解 AC 运行点 · Slack 1 / PV 2 / PQ 3','Solved AC operating point · Slack 1 / PV 2 / PQ 3'):w('试探电压求值 · 尚未求解指定负荷','Trial-voltage evaluation · specified load is not solved')),'ed-small');
    const label=(x,y,i)=>t(x,y,'V_{'+i+'} = '+(solved?f(n.voltages[i-1].rms,5)+' ∠ '+f(n.voltages[i-1].angle_deg,4)+'°':complex(n.voltages[i-1].re,n.voltages[i-1].im,3)),'ed-small');
    // Actual electrical connections: paired generator terminals, series
    // impedances, three busbars and separately connected shunt devices.
    for(const [x,cx,name] of [[140,65,'G_{1}'],[660,735,'G_{2}']]){
      b+=`<circle cx="${cx}" cy="140" r="22" fill="#fff" stroke="${palette.ink}" stroke-width="2"/>`;
      b+=path(`M${cx-12} 140q6-14 12 0t12 0`)+line(cx+(x>cx?22:-22),140,x,140)+t(cx,181,name,'ed-label');
      b+=line(x,121,x,159,palette.purple,5);
    }
    b+=label(140,83,1)+label(660,83,2)+t(140,115,'1','ed-label')+t(660,115,'2','ed-label');
    const tapped=p.tap12!==1||p.shift12_deg!==0;
    if(tapped){
      b+=line(140,140,195,140)+`<circle cx="211" cy="140" r="16" fill="#fff" stroke="${palette.ink}" stroke-width="2"/><circle cx="231" cy="140" r="16" fill="#fff" stroke="${palette.ink}" stroke-width="2"/>`+line(247,140,300,140);
      b+=t(248,108,'t_{12} = '+f(p.tap12,3)+' ∠ '+f(p.shift12_deg,0)+'°','ed-small');
    }else b+=line(140,140,300,140);
    b+=component(300,140,550,140)+line(550,140,660,140)+t(430,119,'z_{12} = '+complex(n.branches[0].z.re,n.branches[0].z.im),'ed-small');
    b+=`<g data-network-branch="1-3">${component(140,140,400,345)}</g>`;
    b+=t(164,258,'z_{13} = '+complex(n.branches[1].z.re,n.branches[1].z.im),'ed-small');
    if(p.branch23){
      const z=n.branches.find(v=>v.from===2&&v.to===3).z;
      b+=`<g data-network-branch="2-3">${component(660,140,400,345)}</g>`+t(636,258,'z_{23} = '+complex(z.re,z.im),'ed-small');
    }else b+=`<g data-network-open="2-3">${path('M660 140L547 229 M521 250L400 345','#aaa',2,'5 5')+node(547,229,true)+node(521,250,true)}</g>`+t(640,258,w('2–3 断开','2–3 open'),'ed-small');
    b+=arrow(340,176,390,176,'purple')+t(365,199,'I_{12}, S_{12}','ed-small');
    b+=arrow(520,176,470,176,'teal')+t(495,199,'I_{21}, S_{21}','ed-small');
    b+=line(380,345,420,345,palette.purple,5)+t(400,329,'3','ed-label')+node(400,345);
    b+=arrow(400,348,400,418,'red')+t(400,444,w('指定负荷：','Specified load: ')+f(p.load_p_mw,0)+' MW + j'+f(p.load_q_mvar,0)+' Mvar','ed-label');
    b+=label(400,470,3);
    function shunt(x,y,bs,label,captionX){
      let s=line(x,y,x,y+28,palette.teal);
      if(bs>=0)s+=line(x-12,y+28,x+12,y+28,palette.teal)+line(x-12,y+38,x+12,y+38,palette.teal)+line(x,y+38,x,y+66,palette.teal);
      else s+=component(x,y+28,x,y+58,'coil',palette.teal)+line(x,y+58,x,y+66,palette.teal);
      s+=line(x-12,y+66,x+12,y+66,palette.teal)+line(x-8,y+72,x+8,y+72,palette.teal)+line(x-4,y+78,x+4,y+78,palette.teal);
      return s+t(captionX,y+57,label,'ed-small');
    }
    if(p.branch23&&p.charging23_pu){
      b+=line(660,140,680,140)+shunt(680,140,p.charging23_pu/2,'jb_{c}/2 = j'+f(p.charging23_pu/2,3),739);
      b+=line(400,345,550,345,palette.teal)+shunt(550,345,p.charging23_pu/2,'jb_{c}/2 = j'+f(p.charging23_pu/2,3),650);
    }
    if(p.shunt3_pu)b+=line(400,345,250,345,palette.teal)+shunt(250,345,p.shunt3_pu,'y_{3,sh} = j'+f(p.shunt3_pu,3),150);
    return b;
  }
  function powerFlowBalance(r,c){
    const {w,f,t,line,complex}=c,m=r.metrics,branch=r.network.branches[0];
    let b=powerFlowNetwork(r,c)+line(40,491,760,491,'#e5dfec',1);
    b+=t(400,523,w('同一支路两端：均以进入支路为正','Two ports of one branch: both references enter the branch'),'ed-heading');
    b+=t(225,558,'I_{12} = '+complex(branch.i_from.re,branch.i_from.im,6),'ed-label');
    b+=t(575,558,'I_{21} = '+complex(branch.i_to.re,branch.i_to.im,6),'ed-label');
    b+=t(225,588,'S_{12} = '+complex(branch.s_from.re,branch.s_from.im,6),'ed-label');
    b+=t(575,588,'S_{21} = '+complex(branch.s_to.re,branch.s_to.im,6),'ed-label');
    b+=t(400,628,w('母线 3 的计算注入：','Calculated bus 3 injection: ')+complex(m.p3_pu,m.q3_pu,6)+' pu','ed-label');
    b+=t(400,660,'ΔP_{3} = '+f(m.mismatch_p_pu,6)+' pu · ΔQ_{3} = '+f(m.mismatch_q_pu,6)+' pu','ed-label');
    b+=t(400,697,w('Δ = 指定注入 − 计算注入；KCL 自洽并不意味着负荷条件已满足。','Δ = specified − calculated injection; consistent KCL does not establish load matching.'),'ed-small');
    b+=t(400,723,w('端口功率由本端电压与电流共轭计算；交付功率为 −S_{21}。','Each port power uses its own voltage and conjugated current; delivered power is −S_{21}.'),'ed-small');
    return{height:744,body:b};
  }
  function powerFlowYbus(r,c){
    const {w,f,t,line,path,complex}=c,n=r.network;
    let b=powerFlowNetwork(r,c)+line(40,491,760,491,'#e5dfec',1);
    b+=t(400,521,w('Y-bus · 行、列顺序均为母线 1、2、3','Y-bus · row and column order: buses 1, 2, 3'),'ed-heading');
    [1,2,3].forEach((i,k)=>{b+=t(177+224*k,553,String(i),'ed-small');b+=t(38,587+43*k,String(i),'ed-small');});
    b+=path('M67 566H57V685H67 M733 566H743V685H733',palette.purple,1.8);
    n.ybus.forEach((row,i)=>row.forEach((z,k)=>{b+=`<g data-ybus-entry="${i+1}${k+1}">${t(177+224*k,587+43*i,complex(z.re,z.im,5),'ed-text')}</g>`;}));
    b+=t(400,716,'I = Ybus V · S = diag(V) I* · '+w('均为标幺值','all quantities in pu'),'ed-label');
    b+=t(193,751,w('母线','Bus'),'ed-small')+t(385,751,w('注入电流 I','Current injection I'),'ed-small')+t(650,751,w('注入功率 S','Power injection S'),'ed-small');
    n.currents.forEach((z,i)=>{b+=t(193,781+30*i,String(i+1),'ed-label')+t(385,781+30*i,complex(z.re,z.im,5),'ed-text')+t(650,781+30*i,complex(n.powers[i].re,n.powers[i].im,5),'ed-text');});
    b+=t(400,878,w('有并联或非额定分接时行和可非零；移相时互元素可不对称。','Shunts or taps can change row sums; phase shifting can make mutual entries asymmetric.'),'ed-small');
    return{height:900,body:b};
  }
  function powerFlowOperating(r,c){
    const {w,f,t,line,component,arrow}=c,m=r.metrics,p=r.parameters;
    let b=powerFlowNetwork(r,c,true)+line(40,491,760,491,'#e5dfec',1);
    b+=t(400,522,w('蓝：指定量 · 紫：由网络计算的量','Blue: specified · Purple: calculated from the network'),'ed-heading');
    const rows=[
      {name:'1 · Slack',known:'|V_{1}| = '+f(p.v1_mag,3)+' · θ_{1} = 0°',found:'P_{1} = '+f(m.pg1_mw,4)+' MW · Q_{1} = '+f(m.qg1_mvar,4)+' Mvar'},
      {name:'2 · PV',known:'P_{2} = '+f(p.pg2_mw,1)+' MW · |V_{2}| = '+f(p.v2_mag,3),found:'θ_{2} = '+f(m.theta2_deg,4)+'° · Q_{2} = '+f(m.qg2_mvar,4)+' Mvar'},
      {name:'3 · PQ',known:'P_{3} = −'+f(p.load_p_mw,1)+' MW · Q_{3} = −'+f(p.load_q_mvar,1)+' Mvar',found:'|V_{3}| = '+f(m.v3_mag,5)+' · θ_{3} = '+f(m.theta3_deg,4)+'°'}
    ];
    rows.forEach((row,i)=>{const y=561+60*i;b+=t(76,y+8,row.name,'ed-label')+t(420,y,row.known,'ed-text','middle',palette.blue)+t(420,y+24,row.found,'ed-text','middle',palette.purple);});
    b+=t(400,744,'P_{G,1} + P_{G,2} − P_{L} = '+f(m.real_loss_mw,5)+' MW · '+w('有功损耗','real power losses'),'ed-label');
    b+=t(400,771,w('Q_{2} < 0 表示发电机吸收无功；此模型不施加 Q 限值。','Negative Q_{2} means generator reactive power absorption; Q limits are not imposed.'),'ed-small');
    b+=line(40,792,760,792,'#e5dfec',1)+t(400,821,w('独立的两端无损线路 · 与上方三母线算例分开','Separate two-terminal lossless line · independent of the network above'),'ed-heading');
    b+=line(140,886,140,922,palette.purple,5)+line(660,886,660,922,palette.purple,5)+component(140,904,660,904,'coil');
    b+=t(140,868,'i · |V_{i}| = '+f(p.line_vi,3),'ed-label')+t(660,868,'k · |V_{k}| = '+f(p.line_vk,3),'ed-label')+t(400,852,'jX = j'+f(p.line_x_pu,3)+' pu','ed-small');
    b+=arrow(173,930,225,930,'purple')+arrow(627,930,575,930,'teal');
    b+=t(195,956,'P_{ik} = '+f(m.line_pi_mw,3)+' MW','ed-text')+t(605,956,'P_{ki} = '+f(-m.line_pi_mw,3)+' MW','ed-text');
    b+=t(195,979,'Q_{ik} = '+f(m.line_qi_mvar,3)+' Mvar','ed-text')+t(605,979,'Q_{ki} = '+f(m.line_qk_mvar,3)+' Mvar','ed-text');
    b+=t(400,1007,'δ = '+f(p.line_angle_deg,0)+'° · '+w('两端正功率均指向线路内部','positive terminal powers enter the line'),'ed-small');
    b+=t(400,1032,w('P_{max} 是固定电压幅值下的理想上限，不是安全运行额定值。','P_{max} is an ideal fixed-magnitude ceiling, not a secure operating rating.'),'ed-small');
    return{height:1053,body:b};
  }
  handlers['power-flow-balance']=powerFlowBalance;handlers['power-flow-ybus']=powerFlowYbus;handlers['power-flow-operating']=powerFlowOperating;
  handlers['power-flow-gs']=function(r,c){
    const {w,f,t,line,path,complex}=c,it=r.iteration,m=r.metrics,p=r.parameters,selected=it.history[it.selected_sweep];
    const state=it.selected_converged?w('该状态已通过判据','this state passes the test'):w('该状态尚未被接受','this state is not accepted');
    let b=powerFlowNetwork(r,c,false,'GS · '+w('迭代次数 ','iteration ')+it.selected_sweep+' · '+state);
    b+=line(40,491,760,491,'#e5dfec',1)+t(400,522,w('当前存储状态 · 母线 2 类型：','Stored state · bus 2 role: ')+it.selected_mode,'ed-heading');
    b+=t(400,555,'|V_{2}| = '+f(m.v2_mag,7)+' · Q_{2} = '+f(m.qg2_mvar,6)+' Mvar','ed-label');
    b+=t(400,585,'max |Δ| = '+m.selected_mismatch_pu.toExponential(5)+' pu · ε = '+it.epsilon.toExponential(0),'ed-label');
    b+=t(400,615,(it.converged?w('完整运行首次通过于 ','Full run first passes at '):w('完整运行达到上限，未收敛：','Full run capped, not converged: '))+m.run_sweeps+w(' 次迭代',' iterations'),'ed-small');
    b+=t(400,645,w('有效功率不平衡量：','Mismatches in the stopping test: ')+(it.selected_mode==='PV'?'ΔP_{2}, ΔP_{3}, ΔQ_{3}':'ΔP_{2}, ΔP_{3}, ΔQ_{3}, ΔQ_{2}'),'ed-small');
    b+=line(40,669,760,669,'#e5dfec',1)+t(400,701,w('本次迭代的更新顺序：','Bus updates in this iteration: ')+it.order.join(' → '),'ed-heading');
    const visit=it.selected_visits.find(v=>v.bus===2),pq=it.selected_visits.find(v=>v.bus===3);
    if(!visit){b+=t(400,743,w('初始电压；尚未访问任何非平衡母线。','Initial voltages; no non-slack bus has been visited.'),'ed-label');return{height:1055,body:b};}
    b+=t(400,737,'V_{3} stored = '+complex(pq.stored.re,pq.stored.im,7)+' pu','ed-text');
    b+=t(400,768,'Q_{2,est} = '+f(visit.q_estimate_pu*100,6)+' Mvar · Q_{2,end} = '+f(m.qg2_mvar,6)+' Mvar','ed-text');
    b+=t(400,798,w('更新时的 Q 估计与迭代后的 Q 对应不同的电压状态。','Q at the update and Q after the iteration use different voltages.'),'ed-small');
    b+=t(190,849,w('母线 2 临时与存储相量','Bus 2 temporary and stored phasors'),'ed-heading');
    b+=t(190,883,'V_{temp} = '+complex(visit.temporary.re,visit.temporary.im,7),'ed-text');
    b+=t(190,913,'V_{stored} = '+complex(visit.stored.re,visit.stored.im,7),'ed-text');
    b+=t(190,946,'|V_{temp}| = '+f(visit.temporary.rms,9),'ed-text');
    b+=t(190,976,'|V_{stored}| = '+f(visit.stored.rms,9),'ed-text');
    b+=t(190,1010,it.selected_mode==='PV'?w('只恢复幅值，保持新相角。','Restore magnitude, retain the new angle.'):w('Q 限值下作为 PQ；不作幅值投影。','At a Q limit: PQ, no magnitude projection.'),'ed-small');
    // Equal-scale rectangular inset around the positive-real setpoint.
    // Values remain quantitative even when the phasor angle is very small.
    const a=visit.temporary,z=visit.stored,target=p.v2_mag,e=1.3*Math.max(.006,Math.abs(a.re-target),Math.abs(a.im),Math.abs(z.re-target),Math.abs(z.im));
    const scale=96/e,x=value=>605+(value-target)*scale,y=value=>927-value*scale;
    b+=t(605,813,w('复平面局部放大（等尺度）','Equal-scale complex-plane inset'),'ed-small');
    b+=line(500,927,710,927,'#b9b0c3',1)+line(605,821,605,1033,'#b9b0c3',1);
    b+=t(712,946,'Re','ed-small')+t(724,855,'Im','ed-small');
    for(const k of [-1,0,1]){b+=t(605+k*90,1048,f(target+k*90/scale,4),'ed-small');}
    for(const k of [-1,0,1]){b+=t(470,931-k*90,f(k*90/scale,4),'ed-small');}
    const circle=[];for(let k=0;k<=60;k++){const q=-e+(2*e*k/60);if(Math.abs(q)<target){const real=Math.sqrt(target*target-q*q);circle.push([x(real),y(q)]);}}
    b+=path(circle.map(([px,py],i)=>(i?'L':'M')+px+' '+py).join(' '),palette.teal,2);
    b+=line(x(a.re),y(a.im),x(z.re),y(z.im),palette.purple,2);
    b+=`<circle cx="${x(a.re)}" cy="${y(a.im)}" r="5" fill="${palette.blue}"><title>Temporary V2</title></circle><circle cx="${x(z.re)}" cy="${y(z.im)}" r="4" fill="${palette.purple}"><title>Stored V2</title></circle>`;
    b+=t(400,1084,it.selected_mode==='PV'?w('蓝点：临时值 · 紫点：存储值 · 绿弧：指定幅值圆','Blue: temporary · Purple: stored · Green arc: specified-magnitude circle'):w('蓝点：临时值 · 紫点：存储值 · 绿弧：原 PV 幅值参考','Blue: temporary · Purple: stored · Green arc: former PV voltage setpoint'),'ed-small');
    return{height:1106,body:b};
  };
  handlers['power-flow-nr']=function(r,c){
    const {w,t,f,line,complex}=c,n=r.nr;
    let b=powerFlowNetwork({...r,parameters:{...r.parameters,load_p_mw:90,load_q_mvar:30}},c,false,r.trace?('Newton state '+r.trace.selected_step+' · '+(r.trace.selected_converged?w('方程通过判据','equations pass'):w('尚未被接受','not accepted'))):w('Newton 修正前的试探状态','Trial state before a Newton correction'))+line(40,491,760,491,'#e5dfec',1);
    b+=t(400,525,w('行：P_{2}, P_{3}, Q_{3} · 列：θ_{2}, θ_{3}, v_{3}','Rows: P_{2}, P_{3}, Q_{3} · Columns: θ_{2}, θ_{3}, v_{3}'),'ed-heading');
    n.J.forEach((row,i)=>row.forEach((v,k)=>{b+=t(180+k*220,568+i*38,f(v,7),'ed-text');}));
    b+=t(400,697,r.trace&&r.trace.selected_converged?w('诊断用下一修正（rad, rad, pu）· 未执行','Diagnostic next dx (rad, rad, pu) · not applied'):'J dx = −f · '+w('相角修正采用弧度','angle corrections in radians'),'ed-heading');
    b+=t(400,735,'f = ['+n.f.map(v=>f(v,6)).join(', ')+']','ed-text');
    b+=t(400,773,'dx = ['+n.dx.map(v=>f(v,7)).join(', ')+']','ed-text');
    b+=t(400,815,(r.trace?w('当前状态原残差范数：','Original residual norm at this state: '):w('一次修正后的原残差范数：','Original residual norm after one correction: '))+(r.trace?r.metrics.selected_norm:r.metrics.power_after).toExponential(5)+' pu','ed-label');
    b+=t(400,853,w('线性模型到零之后，仍需重新检验非线性方程。','Zero in the linear model still requires checking the nonlinear equations.'),'ed-small');
    return{height:880,body:b};
  };
  handlers['power-flow-nr-worked']=handlers['power-flow-nr'];
  function render(kind,r,lang='en'){
    const c=context(kind,lang);
    if(kind==='transformer-network'){
      const svg={setAttribute(k,v){this[k]=v;},innerHTML:''};
      transformerNetworkDiagram(svg,r,lang);
      return{viewBox:svg.viewBox,markup:c.defs+svg.innerHTML};
    }
    if(!handlers[kind])throw Error('Unknown diagram: '+kind);
    const d=handlers[kind](r,c);
    return{viewBox:`0 0 800 ${d.height}`,markup:`<title>${esc(c.w('ECE 685 教学模型图','ECE 685 teaching model diagram'))}</title>${c.defs}${d.body}`};
  }
  function standalone(kind,r,lang='en'){
    const d=render(kind,r,lang);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${d.viewBox}" role="img">${d.markup}</svg>\n`;
  }
  function representations(lang='en'){
    const {w,t,math,path,line,arrow,axes}=context('representations',lang),phi=35*Math.PI/180;
    let body=t(145,31,w('时域 · 峰值','Time domain · peak'),'ed-heading')+t(435,31,w('极坐标相量 · RMS','Polar phasor · RMS'),'ed-heading')+t(695,31,w('直角坐标相量 · RMS','Rectangular phasor · RMS'),'ed-heading');
    body+=line(45,132,250,132,'#b9b1c3',1)+line(45,64,45,201,'#b9b1c3',1);
    const wave=Array.from({length:161},(_,i)=>`${i?'L':'M'}${45+i/160*205} ${132-55*Math.cos(i/160*2*Math.PI+phi)}`).join(' ');
    body+=path(wave,palette.purple,2.8)+t(35,80,'1','ed-small','end')+t(35,191,'−1','ed-small','end')+t(45,218,'0','ed-small')+t(148,218,'π','ed-small')+t(250,218,'2π','ed-small')+t(148,59,'v(t) / V_{peak}','ed-text');
    body+=line(337,191,519,191,'#b9b1c3',1)+line(362,64,362,212,'#b9b1c3',1)+arrow(362,191,362+95*Math.cos(phi),191-95*Math.sin(phi),'purple');
    body+=path('M398 191 A36 36 0 0 0 '+(362+36*Math.cos(phi))+' '+(191-36*Math.sin(phi)),palette.gold,1.5)+math(411,183,'φ')+math(422,116,'V<tspan baseline-shift="sub" font-size="72%" font-style="normal">RMS</tspan>');
    body+=line(598,191,791,191,'#b9b1c3',1)+line(619,64,619,212,'#b9b1c3',1)+arrow(619,191,619+95*Math.cos(phi),191-95*Math.sin(phi),'purple');
    body+=path(`M${619+95*Math.cos(phi)} ${191-95*Math.sin(phi)}V191H619`,palette.teal,1.5,'4 4')+math(658,211,'a')+math(721,167,'b');
    body+=t(145,250,'v(t) = √2 V_{RMS} cos(ωt + φ)','ed-label')+t(435,250,'V = V_{RMS} ∠φ','ed-label')+t(695,250,'V = a + jb','ed-label');
    body+=t(430,282,w('同一信号，φ = 35°；波形按峰值归一化，相量采用 RMS 幅值。','One signal at φ = 35°; the waveform is peak-normalized and the phasors use RMS magnitude.'));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 860 305" role="img"><title>${esc(w('同一个正弦电压的三种数学表示','Three mathematical representations of one sinusoidal voltage'))}</title><style>${style}</style>${context('representations',lang).defs}${body}</svg>\n`;
  }
  return{render,standalone,representations,labelText};
});
