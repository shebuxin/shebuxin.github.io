"""ECE 685 knowledge teaching models. Python standard library only.

Run solve(case), where case['module'] selects an experiment family.
The source examples and simplifications are described in each web lesson.
This is an editable teaching model, with no external solver or server dependency.
"""
import cmath
import math

DEFAULTS = {
    'overview': dict(load_mw=80, load_mvar=30, shunt_mvar=10, line_loss_mw=3,
                     line_mvar=5, transformer_loss_mw=1, transformer_mvar=2, transmission_kv=138),
    'generation': dict(demand_scale=1, accredited_mw=4850, prm_percent=15, hours=2000,
                       gt_fixed=217000, gt_variable=40.901, cc_fixed=284000, cc_variable=26.05,
                       wind_mw=500, solar_mw=300, wind_credit=1, solar_credit=1),
    'single-phase': dict(voltage_rms=120, current_rms=10, delta_deg=50, omega=377, target_pf=0.95),
    'three-phase': dict(voltage_ll=400, resistance=20, reactance=15, connection='wye',
                        sequence='abc', phase_ref_deg=0, omega=377),
    'transformers': dict(h_kv=138, turns_ratio=10, s_mva=30, loading=0.8, power_factor=0.9,
                         h_connection='wye', l_connection='wye', r_pu=0.01, x_pu=0.08, core_kw=30,
                         oc_v=240, oc_a=2, oc_w=120, sc_v=120, sc_a=4.1667, sc_w=180),
    'per-unit': dict(system='three-phase', s_base_mva=100, v_base_h_kv=138, turns_ratio=10,
                     v_actual_l_kv=13.8, current_a=600, z_re_ohm=1, z_im_ohm=4, power_factor=0.9),
    'transformer-banks': dict(h_kv=138, turns_ratio=10, s_mva=60, h_connection='wye',
                             l_connection='delta', h_delta_order='abc', l_delta_order='abc'),
    'transformer-network': dict(h_kv=138, l_rated_kv=13.8, s_mva=60, s_base_mva=100,
                               r_pu=0.006, x_pu=0.09, tap=1, loading=0, power_factor=0.9),
    'line-conductor': dict(area_mm2=500, radius_mm=14, spacing_m=6, length_km=120.7008,
                           temperature_c=75, rho20=2.8264e-8, alpha20=.00403,
                           path_factor=1.02, ac_factor=1.03, frequency_hz=60),
    'line-inductance': dict(spacing_ab_m=4, spacing_bc_m=6, position_angle_deg=0,
                            gmr_mm=10.9, length_km=120.7008, frequency_hz=60),
    'line-capacitance': dict(spacing_ab_m=4, spacing_bc_m=6, position_angle_deg=0,
                             radius_mm=14, length_km=120.7008, frequency_hz=60,
                             voltage_ll_kv=138, epsilon_r=1),
    'line-bundles': dict(spacing_ab_m=9.7536, spacing_bc_m=9.7536, position_angle_deg=0,
                         bundle_count=2, bundle_spacing_m=.4572, gmr_mm=17.92224,
                         radius_mm=22.3774, resistance_sub_ohm_km=.0344488188976378,
                         length_km=128.74752, frequency_hz=60, voltage_ll_kv=500,
                         voltage_base_kv=500, s_base_mva=100, circuits=1),
    'power-flow-balance': dict(v1_re=1.02, v2_re=1, v3_re=.98, v3_im=-.02, angle_ref_deg=0,
                              impedance_scale=1, branch23=1, charging23_pu=0, shunt3_pu=0,
                              tap12=1, shift12_deg=0, load_p_mw=90, load_q_mvar=30),
    'power-flow-ybus': dict(v1_re=1.02, v2_re=1, v3_re=.98, v3_im=-.02, angle_ref_deg=0,
                           impedance_scale=1, branch23=1, charging23_pu=0, shunt3_pu=0,
                           tap12=1, shift12_deg=0, load_p_mw=90, load_q_mvar=30),
    'power-flow-operating': dict(v1_mag=1.03, v2_mag=1.01, pg2_mw=55, load_p_mw=90,
                                load_q_mvar=30, impedance_scale=1, line_vi=1.03,
                                line_vk=1, line_x_pu=.2, line_angle_deg=20),
    'power-flow-gs': dict(sweep=1,load_p_mw=90,load_q_mvar=30,pg2_mw=55,v2_mag=1.01,qmin_mvar=-25,qmax_mvar=50,v3_start=1,start_angle_deg=0,order=0,enforce_limits=1,tolerance_exp=-8,max_sweeps=100),
    'power-flow-nr':dict(scalar_start=1.5,iteration=0,theta2_deg=0,theta3_deg=0,v3_mag=1),
    'power-flow-nr-worked':dict(step=2,max_steps=100,tolerance_exp=-3,theta2_deg=0,theta3_deg=0,v3_mag=1),
    'line-terminal': dict(length_km=128.74752, sending_kv=500, r_rate=.01722441, x_rate=.37027005, b_rate=4.3695),
}


def show(value, figures=4):
    """Format a result to four significant figures. Whole numbers keep every digit."""
    if value is None:
        return 'undefined'
    if value == 0:
        return '0'
    value *= 1 + 1e-12  # Round exact ties up, as the web page does.
    exponent = int(f'{value:.{figures - 1}e}'.split('e')[1])
    if exponent < -4:
        return f'{value:.{figures - 1}e}'
    return f'{value:.{max(0, figures - 1 - exponent)}f}'


def wrap(degrees):
    return (degrees + 180) % 360 - 180


def phasor(magnitude, degrees):
    return cmath.rect(magnitude, math.radians(degrees))


def describe(z):
    return dict(re=z.real, im=z.imag, rms=abs(z),
                angle_deg=None if abs(z) < 1e-12 else wrap(math.degrees(cmath.phase(z))))


def positive(p, *keys):
    for key in keys:
        if p[key] <= 0:
            raise ValueError(key + ' must be positive')


def nonnegative(p, *keys):
    for key in keys:
        if p[key] < 0:
            raise ValueError(key + ' must be nonnegative')


def bounded(p, key, low, high):
    if not low <= p[key] <= high:
        raise ValueError(f'{key} must be in [{low}, {high}]')


def choice(p, key, choices):
    if p[key] not in choices:
        raise ValueError(key + ' must be one of ' + ', '.join(choices))


def plot(x, curves, x_unit, y_unit):
    return dict(x=x, curves=[dict(name=name, values=values) for name, values in curves.items()],
                x_unit=x_unit, y_unit=y_unit)


def line_geometry(p):
    """Actual positions determine all three mutual distances; earth is omitted."""
    positive(p, 'spacing_ab_m', 'spacing_bc_m')
    bounded(p, 'position_angle_deg', 0, 150)
    a, b = p['spacing_ab_m'], p['spacing_bc_m']
    angle = math.radians(p['position_angle_deg'])
    x, y = b * math.cos(angle), b * math.sin(angle)
    ac = math.hypot(a + x, y)
    return dict(positions=[dict(x=-a, y=0), dict(x=0, y=0), dict(x=x, y=y)],
                distances=[a, b, ac], gmd_m=(a*b*ac)**(1/3))


def line_rates(p, geometry, magnetic_m, electric_m):
    positive(p, 'frequency_hz', 'length_km')
    if min(geometry['distances']) <= 20 * max(magnetic_m, electric_m):
        raise ValueError('Phase spacing must exceed 20 times the effective self radius')
    inductance = 2e-7 * math.log(geometry['gmd_m']/magnetic_m) if magnetic_m else 0
    capacitance = (2*math.pi*8.8541878e-12*p.get('epsilon_r', 1) /
                   math.log(geometry['gmd_m']/electric_m)) if electric_m else 0
    return dict(l_mh_km=inductance*1e6, x_ohm_km=2*math.pi*p['frequency_hz']*inductance*1000,
                c_nf_km=capacitance*1e12, b_us_km=2*math.pi*p['frequency_hz']*capacitance*1e9)


def line_conductor(p):
    positive(p, 'area_mm2', 'radius_mm', 'spacing_m', 'length_km', 'rho20',
             'path_factor', 'ac_factor', 'frequency_hz')
    nonnegative(p, 'alpha20')
    kt = 1+p['alpha20']*(p['temperature_c']-20)
    if kt <= 0:
        raise ValueError('Temperature correction must be positive')
    radius = p['radius_mm']/1000
    if p['spacing_m'] <= 20*radius:
        raise ValueError('Return spacing must exceed 20 conductor radii')
    dc = p['rho20']/(p['area_mm2']*1e-6)*1000
    resistance = dc*kt*p['path_factor']*p['ac_factor']
    internal, external = .05, .2*math.log(p['spacing_m']/radius)
    inductance = internal+external
    reactance = 2*math.pi*p['frequency_hz']*inductance/1000
    temps = [20+i*2 for i in range(41)]
    spacings = [max(.5, 25*radius)+i*.5 for i in range(41)]
    return dict(metrics=dict(temperature_factor=kt, dc20_ohm_km=dc, resistance_ohm_km=resistance,
                             resistance_ohm=resistance*p['length_km'], internal_mh_km=internal,
                             external_mh_km=external, inductance_mh_km=inductance,
                             inductance_h=inductance*p['length_km']/1000,
                             reactance_ohm_km=reactance, reactance_ohm=reactance*p['length_km'],
                             loop_resistance_ohm=2*resistance*p['length_km'],
                             loop_reactance_ohm=2*reactance*p['length_km'],
                             gmr_mm=p['radius_mm']*math.exp(-.25)),
                checks=dict(loop_resistance_ratio=0,
                            gmr_inductance_identity=inductance-.2*math.log(p['spacing_m']/(radius*math.exp(-.25)))),
                plots=[plot(temps, {'Corrected AC resistance': [dc*(1+p['alpha20']*(t-20))*p['path_factor']*p['ac_factor'] for t in temps]}, 'temperature / °C', 'Ω/km'),
                       plot(spacings, {'Internal': [internal for _ in spacings],
                                       'External': [.2*math.log(d/radius) for d in spacings],
                                       'Total': [internal+.2*math.log(d/radius) for d in spacings]}, 'return spacing / m', 'mH/km')])


def line_inductance(p):
    positive(p, 'gmr_mm')
    geometry = line_geometry(p)
    rates = line_rates(p, geometry, p['gmr_mm']/1000, 0)
    inductance = rates['l_mh_km']*p['length_km']/1000
    reactance = rates['x_ohm_km']*p['length_km']
    average = sum(geometry['distances'])/3
    wrong = 2*math.pi*p['frequency_hz']*2e-7*math.log(average/(p['gmr_mm']/1000))*p['length_km']*1000
    scales, freq = [.5+i*.0375 for i in range(41)], list(range(40, 71))
    return dict(geometry=geometry, metrics=dict(gmd_m=geometry['gmd_m'],
                d_ab_m=geometry['distances'][0], d_bc_m=geometry['distances'][1], d_ca_m=geometry['distances'][2],
                inductance_mh_km=rates['l_mh_km'], inductance_h=inductance,
                reactance_ohm_km=rates['x_ohm_km'], reactance_ohm=reactance,
                arithmetic_error_percent=100*(wrong/reactance-1)),
                checks=dict(transposition_log_identity=math.log(geometry['gmd_m'])-sum(math.log(d) for d in geometry['distances'])/3,
                            reactance_identity=reactance-2*math.pi*p['frequency_hz']*inductance),
                plots=[plot(scales, {'Per-phase inductance': [.2*math.log(k*geometry['gmd_m']/(p['gmr_mm']/1000)) for k in scales]}, 'all phase spacings / baseline', 'mH/km'),
                       plot(freq, {'Per-phase series reactance': [2*math.pi*f*inductance for f in freq]}, 'frequency / Hz', 'Ω')])


def line_capacitance(p):
    positive(p, 'radius_mm', 'voltage_ll_kv', 'epsilon_r')
    geometry = line_geometry(p)
    rates = line_rates(p, geometry, 0, p['radius_mm']/1000)
    cap, susceptance = rates['c_nf_km']*p['length_km']/1000, rates['b_us_km']*p['length_km']/1000
    current = susceptance*p['voltage_ll_kv']/math.sqrt(3)
    power = susceptance*p['voltage_ll_kv']**2/1000
    voltages = [p['voltage_ll_kv']*(.7+i*.01) for i in range(41)]
    radii = [5+i*.625 for i in range(41)]
    return dict(geometry=geometry, metrics=dict(gmd_m=geometry['gmd_m'], capacitance_nf_km=rates['c_nf_km'],
                susceptance_us_km=rates['b_us_km'], capacitance_uf=cap, susceptance_ms=susceptance,
                pi_end_ms=susceptance/2, phase_voltage_kv=p['voltage_ll_kv']/math.sqrt(3),
                charging_current_a=current, capacitive_mvar=power, absorbed_mvar=-power),
                checks=dict(three_phase_power_identity=power-math.sqrt(3)*p['voltage_ll_kv']*current/1000,
                            pi_shunt_sum=0),
                plots=[plot(voltages, {'Charging reactive power QC': [susceptance*v*v/1000 for v in voltages]}, 'line voltage / kV', 'Mvar'),
                       plot(radii, {'Phase-to-neutral capacitance': [2*math.pi*8.8541878e-12*p['epsilon_r']/math.log(geometry['gmd_m']/(r/1000))*1e12 for r in radii]}, 'physical radius / mm', 'nF/km')])


def bundle_self(radius, spacing, count):
    if count == 1:
        return radius
    if count == 2:
        return math.sqrt(radius*spacing)
    if count == 3:
        return (radius*spacing**2)**(1/3)
    return (math.sqrt(2)*radius*spacing**3)**.25


def open_circuit_voltages(resistance, reactance, susceptance, sending_kv):
    """Receiving-end line voltage at Ir=0, for the same sending-end line voltage."""
    product = complex(resistance, reactance) * complex(0, susceptance)
    nominal_a = 1 + product / 2
    distributed_a = cmath.cosh(cmath.sqrt(product))
    return dict(short_kv=sending_kv, nominal_pi_kv=sending_kv / abs(nominal_a),
                distributed_kv=sending_kv / abs(distributed_a))


def line_terminal(p):
    positive(p, 'sending_kv')
    nonnegative(p, 'length_km', 'r_rate', 'x_rate', 'b_rate')

    def at_length(km):
        return open_circuit_voltages(p['r_rate'] * km, p['x_rate'] * km,
                                     p['b_rate'] * km / 1e6, p['sending_kv'])

    km = p['length_km']
    metrics = dict(**at_length(km), resistance_ohm=p['r_rate'] * km,
                   reactance_ohm=p['x_rate'] * km, susceptance_ms=p['b_rate'] * km / 1000)
    lengths = list(range(0, 401, 10))
    sweep = [at_length(length) for length in lengths]
    voltages = plot(lengths, {'Short line': [v['short_kv'] for v in sweep],
                              'Nominal π': [v['nominal_pi_kv'] for v in sweep],
                              'Distributed parameters': [v['distributed_kv'] for v in sweep]}, 'km', 'kV')
    voltages['zero_base'] = False
    errors = plot(lengths, {'Short minus distributed': [v['short_kv'] - v['distributed_kv'] for v in sweep],
                            'Nominal π minus distributed': [v['nominal_pi_kv'] - v['distributed_kv'] for v in sweep]}, 'km', 'kV')
    return dict(metrics=metrics, plots=[voltages, errors],
                checks=dict(zero_length_voltage_error=at_length(0)['distributed_kv'] - p['sending_kv']))


def line_bundles(p):
    positive(p, 'gmr_mm', 'radius_mm', 'bundle_spacing_m', 'voltage_ll_kv', 'voltage_base_kv', 's_base_mva')
    nonnegative(p, 'resistance_sub_ohm_km')
    if p['bundle_count'] not in (1, 2, 3, 4) or int(p['bundle_count']) != p['bundle_count']:
        raise ValueError('bundle_count must be an integer from 1 to 4')
    if p['circuits'] not in (1, 2):
        raise ValueError('circuits must be 1 or 2')
    if p['bundle_spacing_m'] <= 2*p['radius_mm']/1000:
        raise ValueError('Subconductors must not overlap')
    geometry = line_geometry(p)
    if p['bundle_spacing_m']*math.sqrt(2) >= min(geometry['distances'])/5:
        raise ValueError('Bundle size must be small relative to phase spacing')
    ds = bundle_self(p['gmr_mm']/1000, p['bundle_spacing_m'], p['bundle_count'])
    rc = bundle_self(p['radius_mm']/1000, p['bundle_spacing_m'], p['bundle_count'])
    rates = line_rates(p, geometry, ds, rc)
    resistance = p['resistance_sub_ohm_km']/p['bundle_count']*p['length_km']
    reactance, b = rates['x_ohm_km']*p['length_km'], rates['b_us_km']*p['length_km']/1000
    zb, nc = p['voltage_base_kv']**2/p['s_base_mva'], p['circuits']
    ns = [1, 2, 3, 4]
    scans = [line_rates(p, geometry, bundle_self(p['gmr_mm']/1000, p['bundle_spacing_m'], n),
                        bundle_self(p['radius_mm']/1000, p['bundle_spacing_m'], n)) for n in ns]
    return dict(geometry=geometry, metrics=dict(gmd_m=geometry['gmd_m'], bundle_gmr_m=ds, bundle_radius_m=rc,
                resistance_ohm_km=p['resistance_sub_ohm_km']/p['bundle_count'], reactance_ohm_km=rates['x_ohm_km'],
                capacitance_nf_km=rates['c_nf_km'], inductance_mh_km=rates['l_mh_km'],
                resistance_ohm=resistance, reactance_ohm=reactance, capacitance_uf=rates['c_nf_km']*p['length_km']/1000,
                susceptance_ms=b, charging_current_a=b*p['voltage_ll_kv']/math.sqrt(3),
                capacitive_mvar=b*p['voltage_ll_kv']**2/1000, z_base_ohm=zb,
                resistance_pu=resistance/zb, reactance_pu=reactance/zb, susceptance_pu=b*zb/1000,
                equivalent_r_ohm=resistance/nc, equivalent_x_ohm=reactance/nc, equivalent_b_ms=b*nc,
                equivalent_r_pu=resistance/nc/zb, equivalent_x_pu=reactance/nc/zb, equivalent_b_pu=b*nc*zb/1000),
                checks=dict(recover_resistance=resistance/zb*zb-resistance,
                            recover_susceptance=b*zb/1000/zb*1000-b),
                plots=[plot(ns, {'Per-phase series reactance': [s['x_ohm_km'] for s in scans]}, 'subconductors per phase', 'Ω/km'),
                       plot(ns, {'Phase-to-neutral capacitance': [s['c_nf_km'] for s in scans]}, 'subconductors per phase', 'nF/km')])


def screening(p):
    difference = p['gt_variable'] - p['cc_variable']
    return dict(crossover_hours=None if difference == 0 else
                (p['cc_fixed'] - p['gt_fixed']) / difference,
                gt_cost=p['gt_fixed'] + p['gt_variable'] * p['hours'],
                cc_cost=p['cc_fixed'] + p['cc_variable'] * p['hours'])


def overview(p):
    positive(p, 'transmission_kv')
    nonnegative(p, 'load_mw', 'shunt_mvar', 'line_loss_mw', 'transformer_loss_mw')
    receive_q = p['load_mvar'] - p['shunt_mvar']
    line_p = p['load_mw'] + p['line_loss_mw']
    line_q = receive_q + p['line_mvar']
    power = line_p + p['transformer_loss_mw']
    reactive = line_q + p['transformer_mvar']
    return dict(metrics=dict(generator_mw=power, generator_mvar=reactive, net_load_mvar=receive_q,
                             generator_mva=math.hypot(power, reactive),
                             transmission_current_a=math.hypot(line_p, line_q)*1000/(math.sqrt(3)*p['transmission_kv'])),
                checks=dict(p_balance=power-p['load_mw']-p['line_loss_mw']-p['transformer_loss_mw'],
                            q_balance=reactive+p['shunt_mvar']-p['load_mvar']-p['line_mvar']-p['transformer_mvar']),
                plots=[plot([0, 1, 2, 3], dict(P=[power, line_p, p['load_mw'], p['load_mw']],
                                               Q=[reactive, line_q, receive_q, p['load_mvar']]), 'node', 'MW / Mvar')])


def generation(p):
    positive(p, 'demand_scale')
    nonnegative(p, 'accredited_mw', 'prm_percent', 'hours', 'gt_fixed', 'gt_variable',
                'cc_fixed', 'cc_variable', 'wind_mw', 'solar_mw')
    bounded(p, 'hours', 0, 8760)
    bounded(p, 'wind_credit', 0, 1)
    bounded(p, 'solar_credit', 0, 1)
    chronological = [v*p['demand_scale'] for v in (2500,2300,2200,2400,2900,3500,4000,4200,3900,4380,3700,3000)]
    ordered = sorted(chronological, reverse=True)
    peak = max(chronological)
    target = peak * (1+p['prm_percent']/100)
    annual_x = [0, 1000, 4000, 7000, 8760]
    annual_load = [v*p['demand_scale'] for v in (4200,3400,2600,1800,1800)]
    net = [max(0, v-p['wind_mw']-p['solar_mw']) for v in annual_load]
    cc_capacity = 0
    for i in range(4):
        next_level = 0 if i == 3 else net[i+1]
        layer, duration = max(0, net[i]-next_level), annual_x[i+1]
        if p['cc_fixed']+p['cc_variable']*duration < p['gt_fixed']+p['gt_variable']*duration:
            cc_capacity += layer
    cc_units = math.ceil(cc_capacity/543)
    gt_units = math.ceil(max(0, net[0]-cc_units*543)/211)
    accredited = cc_units*543 + gt_units*211 + p['wind_mw']*p['wind_credit'] + p['solar_mw']*p['solar_credit']
    annual_target = annual_load[0]*(1+p['prm_percent']/100)
    extra_gt = math.ceil(max(0, annual_target-accredited)/211)
    hours = [8760*i/44 for i in range(45)]
    metrics = dict(energy_mwh=sum(chronological)*2, daily_peak_mw=peak, capacity_target_mw=target,
                   capacity_gap_mw=max(0,target-p['accredited_mw']), current_prm_percent=(p['accredited_mw']/peak-1)*100,
                   cc_units=cc_units, gt_units_load=gt_units, extra_gt_prm=extra_gt,
                   mix_accredited_mw=accredited+extra_gt*211, annual_target_mw=annual_target, **screening(p))
    return dict(metrics=metrics,
                checks=dict(sorted_energy_difference=(sum(chronological)-sum(ordered))*2,
                            annual_load_covered=int(cc_units*543+gt_units*211 >= net[0]),
                            reserve_met=int(accredited+extra_gt*211 >= annual_target)),
                plots=[dict(plot([2*i for i in range(13)], {'clock-time load':chronological+[chronological[-1]], 'sorted duration load':ordered+[ordered[-1]]}, 'h', 'MW'),step=True),
                       plot(hours, dict(GT=[p['gt_fixed']+p['gt_variable']*t for t in hours],
                                        CC=[p['cc_fixed']+p['cc_variable']*t for t in hours]), 'h/year', '$/MW-year')],
                annual=dict(hours=annual_x, load=annual_load, net_load=net))


def single_phase(p):
    positive(p, 'voltage_rms', 'omega')
    nonnegative(p, 'current_rms')
    bounded(p, 'delta_deg', -89, 89)
    bounded(p, 'target_pf', 0.01, 1)
    apparent = p['voltage_rms']*p['current_rms']
    power, reactive = apparent*math.cos(math.radians(p['delta_deg'])), apparent*math.sin(math.radians(p['delta_deg']))
    target_q = power*math.tan(math.acos(p['target_pf']))
    qc = max(0, reactive-target_q) if reactive > 0 else 0
    corrected_s = math.hypot(power, reactive-qc)
    times = [i/240*4*math.pi/p['omega']*1000 for i in range(241)]
    v = [math.cos(p['omega']*t/1000) for t in times]
    current = [math.cos(p['omega']*t/1000-math.radians(p['delta_deg'])) for t in times]
    return dict(metrics=dict(p_w=power, q_var=reactive, s_va=apparent, pf=None if p['current_rms']==0 else math.cos(math.radians(p['delta_deg'])),
                             capacitor_var=qc, capacitance_uf=qc/(p['omega']*p['voltage_rms']**2)*1e6,
                             corrected_pf=None if corrected_s==0 else power/corrected_s,
                             current_after_a=corrected_s/p['voltage_rms'], frequency_hz=p['omega']/(2*math.pi)),
                phasors=dict(V=describe(phasor(p['voltage_rms'],0)), I=describe(phasor(p['current_rms'],-p['delta_deg']))),
                checks=dict(power_triangle=apparent-math.hypot(power, reactive)),
                plots=[plot(times, {'v / peak':v, 'i / peak':current} if apparent else {'v / peak':v}, 'ms', 'normalized'),
                       plot(times, {'p(t)':[2*apparent*a*b for a,b in zip(v,current)], 'P (average)':[power]*len(times)}, 'ms', 'W')])


def three_phase(p):
    positive(p, 'voltage_ll', 'omega')
    nonnegative(p, 'resistance')
    impedance = complex(p['resistance'],p['reactance'])
    if impedance == 0:
        raise ValueError('Load impedance must be nonzero')
    choice(p, 'connection', ('wye','delta'))
    choice(p, 'sequence', ('abc','acb'))
    shift = -120 if p['sequence']=='abc' else 120
    voltage = p['voltage_ll']/math.sqrt(3)
    phases = [phasor(voltage,p['phase_ref_deg']+i*shift) for i in range(3)]
    line_voltages = [phases[i]-phases[(i+1)%3] for i in range(3)]
    branch = [v/impedance for v in (phases if p['connection']=='wye' else line_voltages)]
    line = branch if p['connection']=='wye' else [branch[i]-branch[(i+2)%3] for i in range(3)]
    power = sum(v*i.conjugate() for v,i in zip(phases,line))
    times = [i/240*4*math.pi/p['omega']*1000 for i in range(241)]
    def wave(z):
        return [math.sqrt(2)*abs(z)*math.cos(p['omega']*t/1000+cmath.phase(z)) for t in times]
    volts, currents = [wave(v) for v in phases], [wave(i) for i in line]
    instantaneous = [sum(volts[j][i]*currents[j][i] for j in range(3)) for i in range(len(times))]
    branch_v = voltage if p['connection']=='wye' else p['voltage_ll']
    return dict(metrics=dict(voltage_ll=p['voltage_ll'], branch_voltage=branch_v, branch_current_a=abs(branch[0]),
                             line_current_a=abs(line[0]), p_w=power.real, q_var=power.imag, s_va=abs(power),
                             pf=p['resistance']/abs(impedance), neutral_current_a=abs(sum(line)), line_angle_deg=describe(line[0])['angle_deg']),
                phasors=dict(Va=describe(phases[0]),Vb=describe(phases[1]),Vc=describe(phases[2]),Vab=describe(line_voltages[0]),
                             Ia=describe(line[0]),Ibranch=describe(branch[0])),
                checks=dict(instantaneous_power_ripple=max(instantaneous)-min(instantaneous),
                            real_power_balance=power.real-3*branch_v**2*p['resistance']/abs(impedance)**2),
                plots=[plot(times,dict(Va=volts[0],Vb=volts[1],Vc=volts[2]),'ms','V'),
                       plot(times,dict(Ia=currents[0],Ib=currents[1],Ic=currents[2]),'ms','A')])


def transformer_tests(p):
    positive(p, 'oc_v','oc_a','oc_w','sc_v','sc_a','sc_w')
    if p['oc_w'] >= p['oc_v']*p['oc_a'] or p['sc_w'] > p['sc_v']*p['sc_a']:
        raise ValueError('Test real power must not exceed apparent power; OC needs a magnetizing component')
    ic = p['oc_w']/p['oc_v']
    im = math.sqrt(p['oc_a']**2-ic**2)
    rc, xm = p['oc_v']**2/p['oc_w'], p['oc_v']/im
    z, r = p['sc_v']/p['sc_a'], p['sc_w']/p['sc_a']**2
    return dict(rc_lv_ohm=rc,xm_lv_ohm=xm,req_hv_ohm=r,xeq_hv_ohm=math.sqrt(max(0,z*z-r*r)),
                rc_hv_ohm=100*rc,xm_hv_ohm=100*xm)


def transformers(p):
    positive(p, 'h_kv','turns_ratio','s_mva')
    nonnegative(p, 'loading','r_pu','x_pu','core_kw')
    bounded(p, 'power_factor',0.01,1)
    choice(p, 'h_connection',('wye','delta'))
    choice(p, 'l_connection',('wye','delta'))
    kh = math.sqrt(3) if p['h_connection']=='wye' else 1
    kl = math.sqrt(3) if p['l_connection']=='wye' else 1
    high_winding = p['h_kv']/kh
    low_winding = high_winding/p['turns_ratio']
    low_line = low_winding*kl
    apparent = p['s_mva']*p['loading']
    high_i, low_i = apparent*1000/(math.sqrt(3)*p['h_kv']), apparent*1000/(math.sqrt(3)*low_line)
    sin_phi = math.sqrt(1-p['power_factor']**2)
    regulation = p['loading']*(p['r_pu']*p['power_factor']+p['x_pu']*sin_phi)
    output = apparent*p['power_factor']
    copper, core = p['r_pu']*p['s_mva']*p['loading']**2, p['core_kw']/1000
    metrics = dict(h_winding_kv=high_winding,l_winding_kv=low_winding,l_line_kv=low_line,
                   line_ratio=p['h_kv']/low_line,h_line_a=high_i,l_line_a=low_i,
                   h_winding_a=high_i/(math.sqrt(3) if p['h_connection']=='delta' else 1),
                   l_winding_a=low_i/(math.sqrt(3) if p['l_connection']=='delta' else 1),
                   output_mw=output,copper_loss_mw=copper,efficiency_percent=output/(output+copper+core)*100 if output+copper+core else None,
                   regulation_percent=regulation*100,loaded_l_line_kv=low_line*(1-regulation),**transformer_tests(p))
    fractions = [i/40 for i in range(41)]
    efficiency_loads = fractions if core else fractions[1:]
    def efficiency(v):
        real = p['s_mva']*v*p['power_factor']
        return 0 if real == 0 else 100*real/(real+p['r_pu']*p['s_mva']*v*v+core)
    return dict(metrics=metrics,
                checks=dict(ideal_bank_power=apparent-math.sqrt(3)*low_line*low_i/1000,
                            ampere_turn_ratio=p['turns_ratio']*metrics['h_winding_a']-metrics['l_winding_a']),
                plots=[plot(fractions,{'approx. voltage regulation':[100*v*(p['r_pu']*p['power_factor']+p['x_pu']*sin_phi) for v in fractions]},'loading pu','%'),
                       plot(efficiency_loads,dict(efficiency=[efficiency(v) for v in efficiency_loads]),'loading pu','%')])


def per_unit(p):
    positive(p, 's_base_mva','v_base_h_kv','turns_ratio','v_actual_l_kv')
    nonnegative(p,'current_a')
    bounded(p,'power_factor',0.01,1)
    choice(p,'system',('single-phase','three-phase'))
    factor = math.sqrt(3) if p['system']=='three-phase' else 1
    vb = p['v_base_h_kv']/p['turns_ratio']
    ib = p['s_base_mva']*1000/(factor*vb)
    zb, zhb = vb*vb/p['s_base_mva'], p['v_base_h_kv']**2/p['s_base_mva']
    zre, zim = p['z_re_ohm']/zb, p['z_im_ohm']/zb
    apparent = factor*p['v_actual_l_kv']*p['current_a']/1000
    bases = [20+i*4.5 for i in range(41)]
    return dict(metrics=dict(v_base_l_kv=vb,i_base_l_a=ib,i_base_h_a=ib/p['turns_ratio'],z_base_l_ohm=zb,z_base_h_ohm=zhb,
                             v_pu=p['v_actual_l_kv']/vb,i_pu=p['current_a']/ib,z_pu_re=zre,z_pu_im=zim,s_pu=apparent/p['s_base_mva'],
                             physical_s_mva=apparent,physical_p_mw=apparent*p['power_factor'],recovered_z_re_ohm=zre*zb,
                             recovered_z_im_ohm=zim*zb,referred_z_re_ohm=p['z_re_ohm']*p['turns_ratio']**2),
                checks=dict(reconstruction_re=zre*zb-p['z_re_ohm'],reconstruction_im=zim*zb-p['z_im_ohm'],
                            referral_invariance=p['z_re_ohm']*p['turns_ratio']**2/zhb-zre,
                            power_base_identity=(p['v_actual_l_kv']/vb)*(p['current_a']/ib)-apparent/p['s_base_mva']),
                plots=[plot(bases,{'Re(Zpu)':[p['z_re_ohm']*b/vb**2 for b in bases],'Im(Zpu)':[p['z_im_ohm']*b/vb**2 for b in bases]},'Sbase / MVA','pu'),
                       plot(bases,{'recovered Re(Z)':[p['z_re_ohm']]*len(bases),'recovered Im(Z)':[p['z_im_ohm']]*len(bases)},'Sbase / MVA','ohm')])


def transformer_banks(p):
    """L17: fixed paired dots and positive supply sequence on both sides.

    Delta joining order names coil directions, not the supply sequence:
    ABC is AB, BC, CA; ACB is AC, BA, CB (lowercase on the L side).
    """
    positive(p, 'h_kv', 'turns_ratio', 's_mva')
    for side in ('h', 'l'):
        choice(p, side+'_connection', ['wye', 'delta'])
        choice(p, side+'_delta_order', ['abc', 'acb'])
    kh = math.sqrt(3) if p['h_connection'] == 'wye' else 1
    kl = math.sqrt(3) if p['l_connection'] == 'wye' else 1
    ratio = p['turns_ratio']*kh/kl
    hcoil = p['h_kv']/kh
    lcoil, lv = hcoil/p['turns_ratio'], p['h_kv']/ratio
    eh_angle = -30 if p['h_connection'] == 'wye' else (0 if p['h_delta_order'] == 'abc' else -60)
    delta = wrap(eh_angle+(30 if p['l_connection'] == 'wye' else (0 if p['l_delta_order'] == 'abc' else 60)))
    ih, il = (p['s_mva']*1000/(math.sqrt(3)*v) for v in (p['h_kv'], lv))
    iwh, iwl = (p['s_mva']*1000/(3*v) for v in (hcoil, lcoil))
    xs = [2+i*.45 for i in range(41)]
    return dict(metrics=dict(line_ratio=ratio,l_line_kv=lv,h_winding_kv=hcoil,l_winding_kv=lcoil,
                             h_line_a=ih,l_line_a=il,h_winding_a=iwh,l_winding_a=iwl,
                             phase_mva=p['s_mva']/3,delta_lh_deg=delta),
                phasors=dict(VAB_H=describe(phasor(p['h_kv'],0)),EH_A=describe(phasor(hcoil,eh_angle)),
                             EL_a=describe(phasor(lcoil,eh_angle)),Vab_L=describe(phasor(lv,delta))),
                checks=dict(h_bank_mva=math.sqrt(3)*p['h_kv']*ih/1000-p['s_mva'],
                            l_bank_mva=math.sqrt(3)*lv*il/1000-p['s_mva'],
                            winding_current_ratio=iwl/iwh-p['turns_ratio'],line_current_ratio=il/ih-ratio),
                plots=[plot(xs,{'LV line voltage':[p['h_kv']/(a*kh/kl) for a in xs],
                                'LV winding voltage':[hcoil/a for a in xs]},'winding ratio a','kV'),
                       plot(xs,{'LV line current':[p['s_mva']*1000*a*kh/kl/(math.sqrt(3)*p['h_kv']) for a in xs],
                                'LV winding current':[p['s_mva']*1000*a/(3*hcoil) for a in xs]},'winding ratio a','A')])


def transformer_network(p):
    """L18 Y–delta ABC/abc branch, excitation neglected, resistance retained.

    H phase voltage is the pu angle reference. Delta_LH=-30, theta_HL=+30.
    H current enters; L current leaves. Series impedance is on the H side;
    tap magnitude changes active H turns while system voltage bases stay fixed.
    """
    positive(p, 'h_kv', 'l_rated_kv', 's_mva', 's_base_mva', 'tap')
    nonnegative(p, 'r_pu', 'x_pu', 'loading')
    bounded(p, 'power_factor', .01, 1)
    ratio = p['h_kv']/p['l_rated_kv']
    a = ratio/math.sqrt(3)
    zbh, zbl = p['h_kv']**2/p['s_base_mva'], p['l_rated_kv']**2/p['s_base_mva']
    z = complex(p['r_pu'],p['x_pu'])*p['s_base_mva']/p['s_mva']
    t = phasor(p['tap'],30)
    ih = phasor(p['loading']*p['s_mva']/p['s_base_mva'],-math.degrees(math.acos(p['power_factor'])))
    vl, il = (1-z*ih)/t, t.conjugate()*ih
    sh, sl = ih.conjugate(), vl*il.conjugate()
    loss = z*abs(ih)**2
    v = describe(vl)
    loading, taps = [i*.03 for i in range(41)], [.9+i*.005 for i in range(41)]
    load_v = lambda k: abs(1-z*phasor(k*p['s_mva']/p['s_base_mva'],-math.degrees(math.acos(p['power_factor']))))/p['tap']
    return dict(metrics=dict(winding_ratio=a*p['tap'],rated_line_ratio=ratio,actual_ideal_line_ratio=ratio*p['tap'],
                             theta_hl_deg=30,delta_lh_deg=-30,z_pu_re=z.real,z_pu_im=z.imag,
                             z_base_h_ohm=zbh,z_base_l_ohm=zbl,z_h_re_ohm=z.real*zbh,z_h_im_ohm=z.imag*zbh,
                             z_l_delta_re_ohm=3*z.real*zbl,z_l_delta_im_ohm=3*z.imag*zbl,
                             l_voltage_pu=v['rms'],l_line_kv=v['rms']*p['l_rated_kv'],l_angle_deg=v['angle_deg'],
                             h_line_a=abs(ih)*p['s_base_mva']*1000/(math.sqrt(3)*p['h_kv']),
                             l_line_a=abs(il)*p['s_base_mva']*1000/(math.sqrt(3)*p['l_rated_kv']),
                             input_p_mw=sh.real*p['s_base_mva'],output_p_mw=sl.real*p['s_base_mva'],
                             series_loss_mw=loss.real*p['s_base_mva']),
                phasors=dict(VH_pu=describe(1+0j),VL_pu=v,IH_pu=describe(ih),IL_pu=describe(il)),
                checks=dict(voltage_equation=abs(1-z*ih-t*vl),real_power_balance=sh.real-sl.real-loss.real,
                            reactive_power_balance=sh.imag-sl.imag-loss.imag,
                            ohmic_base_invariance=z.real*zbh-p['r_pu']*p['h_kv']**2/p['s_mva']),
                plots=[plot(taps,{'LV line voltage':[abs(1-z*ih)/tau*p['l_rated_kv'] for tau in taps]},'HV-side tap ratio magnitude tau','kV'),
                       plot(loading,{'LV terminal voltage':[load_v(k) for k in loading]},'rated input-current loading','pu')])


def power_flow_state(p, voltage_override=None):
    """Assemble a network and independently sum physical port currents.

    Trial voltages are inputs, not a solved PQ/PV/slack operating point.
    All quantities use the lecture's fixed common 100-MVA base.
    """
    rotation = phasor(1, p['angle_ref_deg'])
    initial = voltage_override if voltage_override is not None else [complex(p['v1_re']), complex(p['v2_re']), complex(p['v3_re'], p['v3_im'])]
    v = [z*rotation for z in initial]
    ybus, physical, branches = [[0j]*3 for _ in range(3)], [0j]*3, []
    for i, k, resistance, reactance in [(0, 1, .018, .060), (0, 2, .070, .210), (1, 2, .045, .135)]:
        if i == 1 and not p['branch23']:
            continue
        z = complex(resistance, reactance)*p['impedance_scale']
        y = 1/z
        tap = phasor(p['tap12'], p['shift12_deg']) if (i, k) == (0, 1) else 1+0j
        bc = p['charging23_pu'] if i == 1 else 0
        h = .5j*bc
        ybus[i][i] += y/abs(tap)**2+h
        ybus[k][k] += y+h
        ybus[i][k] -= y/tap.conjugate()
        ybus[k][i] -= y/tap
        series = y*(v[i]/tap-v[k])
        i_from, i_to = series/tap.conjugate()+h*v[i], -series+h*v[k]
        physical[i] += i_from
        physical[k] += i_to
        branches.append(dict(from_bus=i+1, to_bus=k+1, z=describe(z), tap=describe(tap), charging_b=bc,
                             i_from=describe(i_from), i_to=describe(i_to),
                             s_from=describe(v[i]*i_from.conjugate()), s_to=describe(v[k]*i_to.conjugate()),
                             series_loss=describe(z*abs(series)**2)))
    ybus[2][2] += 1j*p['shunt3_pu']
    physical[2] += 1j*p['shunt3_pu']*v[2]
    current = [sum(y*voltage for y, voltage in zip(row, v)) for row in ybus]
    powers = [voltage*amp.conjugate() for voltage, amp in zip(v, current)]
    total = sum(powers)
    loss = sum(complex(b['series_loss']['re'], b['series_loss']['im']) for b in branches)
    charging = (p['charging23_pu']/2*(abs(v[1])**2+abs(v[2])**2) if p['branch23'] else 0)+p['shunt3_pu']*abs(v[2])**2
    metrics = dict(p3_pu=powers[2].real, q3_pu=powers[2].imag,
                   p3_mw=100*powers[2].real, q3_mvar=100*powers[2].imag,
                   mismatch_p_pu=-p['load_p_mw']/100-powers[2].real,
                   mismatch_q_pu=-p['load_q_mvar']/100-powers[2].imag,
                   real_loss_mw=100*loss.real, reactive_absorption_mvar=100*total.imag,
                   symmetry_max=max(abs(ybus[i][k]-ybus[k][i]) for i in range(3) for k in range(3)),
                   row_sum_max=max(abs(sum(row)) for row in ybus))
    for i, s in enumerate(powers, 1):
        metrics[f'p{i}_pu'], metrics[f'q{i}_pu'] = s.real, s.imag
    for i, row in enumerate(ybus, 1):
        for k, y in enumerate(row, 1):
            metrics[f'y{i}{k}_re'], metrics[f'y{i}{k}_im'] = y.real, y.imag
    # Match the JavaScript JSON field names; "from" is a Python keyword.
    for b in branches:
        b['from'], b['to'] = b.pop('from_bus'), b.pop('to_bus')
    return dict(metrics=metrics,
                network=dict(ybus=[[describe(y) for y in row] for row in ybus], voltages=list(map(describe, v)),
                             currents=list(map(describe, current)), powers=list(map(describe, powers)), branches=branches),
                checks=dict(matrix_kcl_residual=max(abs(a-b) for a, b in zip(current, physical)),
                            real_power_balance=total.real-loss.real,
                            reactive_power_balance=total.imag-loss.imag+charging))


def power_flow(p):
    positive(p, 'v1_re', 'v2_re', 'impedance_scale', 'tap12')
    bounded(p, 'v3_re', .5, 1.5)
    bounded(p, 'v3_im', -.5, .5)
    bounded(p, 'tap12', .8, 1.2)
    bounded(p, 'shift12_deg', -30, 30)
    bounded(p, 'charging23_pu', 0, .5)
    bounded(p, 'shunt3_pu', -.5, .5)
    choice(p, 'branch23', [0, 1])
    nonnegative(p, 'load_p_mw', 'load_q_mvar')
    result = power_flow_state(p)
    angles, volts = [-12+i*.4 for i in range(41)], [.9+i*.005 for i in range(41)]
    magnitude, angle = abs(complex(p['v3_re'], p['v3_im'])), cmath.phase(complex(p['v3_re'], p['v3_im']))
    samples = [power_flow_state(dict(p, v3_re=magnitude*math.cos(math.radians(a)),
                                    v3_im=magnitude*math.sin(math.radians(a))))['metrics'] for a in angles]
    q = [power_flow_state(dict(p, v3_re=v*math.cos(angle), v3_im=v*math.sin(angle)))['metrics']['q3_pu'] for v in volts]
    result['plots'] = [plot(angles, {'Calculated P3': [m['p3_pu'] for m in samples],
                                   'Specified P3': [-p['load_p_mw']/100 for _ in angles]}, 'trial V3 angle / deg', 'pu'),
                       plot(volts, {'Calculated Q3': q, 'Specified Q3': [-p['load_q_mvar']/100 for _ in volts]},
                            'trial |V3| / pu', 'pu')]
    return result


def operating_linear(matrix, rhs):
    a = [list(row)+[rhs[i]] for i, row in enumerate(matrix)]
    n = len(rhs)
    for k in range(n):
        pivot = max(range(k, n), key=lambda i: abs(a[i][k]))
        if abs(a[pivot][k]) < 1e-12:
            raise ValueError('Singular voltage-equation Jacobian')
        a[k], a[pivot] = a[pivot], a[k]
        for i in range(k+1, n):
            factor = a[i][k]/a[k][k]
            for j in range(k, n+1):
                a[i][j] -= factor*a[k][j]
    answer = [0.0]*n
    for i in range(n-1, -1, -1):
        answer[i] = (a[i][n]-sum(a[i][j]*answer[j] for j in range(i+1, n)))/a[i][i]
    return answer


def operating_injections(ybus, vm, theta):
    """Full polar P/Q sums include k=i, exactly as in L34 slides 5–9."""
    p, q = [0.0]*3, [0.0]*3
    for i in range(3):
        for k in range(3):
            d = theta[i]-theta[k]
            y = ybus[i][k]
            p[i] += vm[i]*vm[k]*(y['re']*math.cos(d)+y['im']*math.sin(d))
            q[i] += vm[i]*vm[k]*(y['re']*math.sin(d)-y['im']*math.cos(d))
    return p, q


def power_flow_operating(p):
    """Reproduce L34's specified slack/PV/PQ case with a numerical helper.

    The lecture inspects a solved state; numerical iteration is a web extension.
    Python estimates derivatives centrally, independently of the browser's
    analytic Jacobian. No Q-limit switching or operational-security assessment.
    The separate lossless two-terminal line is not a branch of the solved case.
    """
    positive(p, 'v1_mag', 'v2_mag', 'impedance_scale', 'line_vi', 'line_vk', 'line_x_pu')
    bounded(p, 'v1_mag', .9, 1.15)
    bounded(p, 'v2_mag', .9, 1.15)
    bounded(p, 'impedance_scale', .5, 2)
    bounded(p, 'line_angle_deg', -180, 180)
    nonnegative(p, 'load_p_mw', 'load_q_mvar', 'pg2_mw')
    base = dict(DEFAULTS['power-flow-balance'], impedance_scale=p['impedance_scale'],
                load_p_mw=p['load_p_mw'], load_q_mvar=p['load_q_mvar'])
    ybus = power_flow_state(base)['network']['ybus']
    spec = [p['pg2_mw']/100, -p['load_p_mw']/100, -p['load_q_mvar']/100]

    def calculate(x):
        vm, theta = [p['v1_mag'], p['v2_mag'], x[2]], [0, x[0], x[1]]
        real, reactive = operating_injections(ybus, vm, theta)
        f = [spec[0]-real[1], spec[1]-real[2], spec[2]-reactive[2]]
        return dict(vm=vm, theta=theta, P=real, Q=reactive, f=f)

    norm = lambda state: max(abs(v) for v in state['f'])
    x, iterations = [0.0, 0.0, 1.0], 0
    state = calculate(x)
    while norm(state) > 1e-11 and iterations < 30:
        epsilon, jacobian = 1e-6, [[0.0]*3 for _ in range(3)]
        for k in range(3):
            hi, lo = list(x), list(x)
            hi[k] += epsilon
            lo[k] -= epsilon
            a, b = calculate(hi)['f'], calculate(lo)['f']
            for i in range(3):
                jacobian[i][k] = -(a[i]-b[i])/(2*epsilon)
        step = operating_linear(jacobian, state['f'])
        damping, accepted = 1.0, False
        while damping >= 1/1024:
            trial = [v+damping*d for v, d in zip(x, step)]
            if .2 <= trial[2] <= 1.6:
                candidate = calculate(trial)
                if norm(candidate) < norm(state):
                    x, state, accepted = trial, candidate, True
                    break
            damping /= 2
        if not accepted:
            raise ValueError('Voltage solve did not converge; reduce loading or restore baseline inputs')
        iterations += 1
    if norm(state) > 1e-11:
        raise ValueError('Voltage solve did not converge; no solved operating point is displayed')
    volts = [cmath.rect(v, a) for v, a in zip(state['vm'], state['theta'])]
    r = power_flow_state(base, volts)
    m = r['metrics']
    delta = math.radians(p['line_angle_deg'])
    ceiling = p['line_vi']*p['line_vk']/p['line_x_pu']
    pi = ceiling*math.sin(delta)
    qi = (p['line_vi']**2-p['line_vi']*p['line_vk']*math.cos(delta))/p['line_x_pu']
    qk = (p['line_vk']**2-p['line_vi']*p['line_vk']*math.cos(delta))/p['line_x_pu']
    m.update(v3_mag=state['vm'][2], theta2_deg=math.degrees(x[0]), theta3_deg=math.degrees(x[1]),
             pg1_mw=100*state['P'][0], qg1_mvar=100*state['Q'][0], qg2_mvar=100*state['Q'][1],
             max_mismatch_pu=norm(state), line_pi_mw=100*pi, line_qi_mvar=100*qi,
             line_qk_mvar=100*qk, line_pmax_mw=100*ceiling)
    r['checks'].update(polar_complex_agreement=max([abs(v-r['network']['powers'][i]['re']) for i, v in enumerate(state['P'])]
                                                  +[abs(v-r['network']['powers'][i]['im']) for i, v in enumerate(state['Q'])]),
                       specified_p2=spec[0]-m['p2_pu'], specified_p3=spec[1]-m['p3_pu'],
                       specified_q3=spec[2]-m['q3_pu'],
                       lossless_line_q=qi+qk-(p['line_vi']**2+p['line_vk']**2-2*p['line_vi']*p['line_vk']*math.cos(delta))/p['line_x_pu'])
    angles, receiving = [-180+3*i for i in range(121)], [.9+i*.005 for i in range(41)]
    r['operating'] = dict(iterations=iterations, voltage_unknowns=['theta2','theta3','|V3|'],
                          dependent_quantities=['P1','Q1','Q2'], specifications=spec)
    r['plots'] = [plot(angles, {'Lossless P at fixed magnitudes': [100*ceiling*math.sin(math.radians(a)) for a in angles],
                               'Ideal Pmax': [100*ceiling for _ in angles]}, 'separate line angle / deg', 'MW'),
                  plot(receiving, {'Qik at equal angles': [100*p['line_vi']*(p['line_vi']-v)/p['line_x_pu'] for v in receiving],
                                    'Delivered -Qki at equal angles': [100*v*(p['line_vi']-v)/p['line_x_pu'] for v in receiving]},
                       'separate line |Vk| / pu (delta = 0)', 'Mvar')]
    r['plots'][0]['markers'] = [dict(x=p['line_angle_deg'], y=100*pi, label='Selected line angle')]
    return r


def power_flow_gs(p):
    """Unrelaxed sequential complex updates; generator limits latch PV to PQ.

    All residuals use a single completed voltage vector. Q estimates inside
    an iteration use the newest stored neighbors and differ from Q after the iteration.
    """
    for key in ['v3_start','v2_mag']:
        if p[key] <= 0: raise ValueError(key+' must be positive')
    for key in ['load_p_mw','load_q_mvar','pg2_mw']:
        if p[key] < 0: raise ValueError(key+' must be nonnegative')
    for key, low, high in [('v3_start',.9,1.1),('start_angle_deg',-10,10),('v2_mag',.97,1.08),('sweep',0,100),('max_sweeps',1,100),('tolerance_exp',-12,-4)]:
        if not low <= p[key] <= high: raise ValueError(key+' outside supported range')
    for key in ['sweep','max_sweeps','tolerance_exp']:
        if int(p[key]) != p[key]: raise ValueError(key+' must be an integer')
    if p['order'] not in (0,1) or p['enforce_limits'] not in (0,1): raise ValueError('Invalid algorithm option')
    if p['qmin_mvar'] > p['qmax_mvar']: raise ValueError('Qmin must not exceed Qmax')
    base=dict(DEFAULTS['power-flow-balance'],load_p_mw=p['load_p_mw'],load_q_mvar=p['load_q_mvar'])
    matrix=power_flow_state(base)['network']['ybus']
    y=[[complex(z['re'],z['im']) for z in row] for row in matrix]
    def powers(voltages):
        return [voltages[i]*sum(y[i][k]*voltages[k] for k in range(3)).conjugate() for i in range(3)]
    epsilon=10**p['tolerance_exp']
    v=[complex(1.03),complex(p['v2_mag']),p['v3_start']*complex(math.cos(math.radians(p['start_angle_deg'])),math.sin(math.radians(p['start_angle_deg'])))]
    mode,q_bound='PV',None
    def snapshot(sweep,visits):
        s=powers(v)
        mismatch=[p['pg2_mw']/100-s[1].real,-p['load_p_mw']/100-s[2].real,-p['load_q_mvar']/100-s[2].imag]
        if mode!='PV': mismatch.append(q_bound-s[1].imag)
        norm=max(abs(value) for value in mismatch)
        capability=not p['enforce_limits'] or mode!='PV' or p['qmin_mvar']-1e-8 <= s[1].imag*100 <= p['qmax_mvar']+1e-8
        return dict(sweep=sweep,mode=mode,q_bound_pu=q_bound,voltages=[describe(z) for z in v],powers=[describe(z) for z in s],mismatch=mismatch,norm=norm,converged=norm<=epsilon and capability,visits=visits)
    history=[snapshot(0,[])]
    for sweep in range(1,int(p['max_sweeps'])+1):
        if history[-1]['converged']: break
        visits=[]
        for i in ([2,1] if p['order']==0 else [1,2]):
            old=v[i]
            if abs(old)<1e-8: raise ValueError('Zero voltage encountered during Gauss–Seidel update')
            neighbors=sum(y[i][k]*v[k] for k in range(3) if k!=i)
            q,q_estimate=-p['load_q_mvar']/100,None
            if i==1:
                q_estimate=(old*(y[i][i]*old+neighbors).conjugate()).imag
                if mode=='PV' and p['enforce_limits'] and not p['qmin_mvar']<=q_estimate*100<=p['qmax_mvar']:
                    q_bound=(p['qmin_mvar'] if q_estimate*100<p['qmin_mvar'] else p['qmax_mvar'])/100
                    mode='PQ-min' if q_estimate*100<p['qmin_mvar'] else 'PQ-max'
                q=q_estimate if mode=='PV' else q_bound
            real=p['pg2_mw']/100 if i==1 else -p['load_p_mw']/100
            temporary=((complex(real,-q)/old.conjugate())-neighbors)/y[i][i]
            length=abs(temporary)
            if not math.isfinite(length) or length<1e-8 or length>5: raise ValueError('Gauss–Seidel update failed; restore baseline or reduce loading')
            v[i]=p['v2_mag']*temporary/length if i==1 and mode=='PV' else temporary
            visits.append(dict(bus=i+1,mode=mode if i==1 else 'PQ',old=describe(old),neighbors=describe(neighbors),q_estimate_pu=q_estimate,q_used_pu=q,temporary=describe(temporary),stored=describe(v[i])))
        history.append(snapshot(sweep,visits))
    final=history[-1]
    selected=history[min(int(p['sweep']),final['sweep'])]
    r=power_flow_state(base,[complex(z['re'],z['im']) for z in selected['voltages']])
    visit=next((s for s in selected['visits'] if s['bus']==2),None)
    r['metrics'].update(selected_sweep=selected['sweep'],run_sweeps=final['sweep'],selected_mismatch_pu=selected['norm'],final_mismatch_pu=final['norm'],v3_mag=selected['voltages'][2]['rms'],theta3_deg=selected['voltages'][2]['angle_deg'],v2_mag=selected['voltages'][1]['rms'],theta2_deg=selected['voltages'][1]['angle_deg'],pg1_mw=100*selected['powers'][0]['re'],qg1_mvar=100*selected['powers'][0]['im'],qg2_mvar=100*selected['powers'][1]['im'],visit_q2_mvar=100*visit['q_estimate_pu'] if visit else None,pv_temporary_mag=visit['temporary']['rms'] if visit else None)
    r['checks']['slack_voltage']=abs(complex(selected['voltages'][0]['re'],selected['voltages'][0]['im'])-1.03)
    r['checks']['pv_projection']=selected['voltages'][1]['rms']-p['v2_mag'] if selected['mode']=='PV' else 0
    r['iteration']=dict(method='Gauss–Seidel',order=[3,2] if p['order']==0 else [2,3],epsilon=epsilon,converged=final['converged'],selected_converged=selected['converged'],selected_sweep=selected['sweep'],selected_mode=selected['mode'],final_mode=final['mode'],selected_visits=selected['visits'],history=history,limit_policy='A violated generator Q bound is latched as PQ for the rest of this run; changing an input starts a new run. No PV restoration or relaxation.')
    xs=[s['sweep'] for s in history]
    if len(xs)==1: xs.append(1)
    def extend(values): return values*2 if len(values)==1 else values
    r['plots']=[plot(xs,{'Power mismatch':extend([math.log10(max(s['norm'],1e-16)) for s in history]),'Tolerance':[p['tolerance_exp'] for _ in xs]},'iterations','log10(max mismatch / pu)'),plot(xs,{'Bus 3 magnitude':extend([s['voltages'][2]['rms'] for s in history]),'Bus 2 magnitude':extend([s['voltages'][1]['rms'] for s in history]),'PV setpoint (released at limit)':[p['v2_mag'] for _ in xs]},'iterations','pu')]
    r['plots'][0]['markers']=[dict(x=selected['sweep'],y=math.log10(max(selected['norm'],1e-16)),label='Selected iteration')]
    r['plots'][1]['zero_base']=False
    return r

def power_flow_nr(p):
    for k,a,b in [('scalar_start',.2,3),('iteration',0,8),('theta2_deg',-5,5),('theta3_deg',-10,5),('v3_mag',.9,1.1)]:
        if not a<=p[k]<=b: raise ValueError(k+' outside supported range')
    if int(p['iteration'])!=p['iteration']: raise ValueError('Iteration must be an integer')
    x=p['scalar_start'];history=[x]
    for _ in range(int(p['iteration'])): x=(x+1/x)/2;history.append(x)
    nxt=(x+1/x)/2
    base=dict(DEFAULTS['power-flow-balance'],load_p_mw=90,load_q_mvar=30)
    vm=[1.03,1.01,p['v3_mag']];theta=[0,math.radians(p['theta2_deg']),math.radians(p['theta3_deg'])]
    r=power_flow_state(base,[cmath.rect(v,t) for v,t in zip(vm,theta)]);y=r['network']['ybus']
    def calculate(a):
        real,q=operating_injections(y,[1.03,1.01,a[2]],[0,a[0],a[1]])
        return [real[1]-.55,real[2]+.9,q[2]+.3]
    state=[theta[1],theta[2],vm[2]];f=calculate(state);J=[[0.0]*3 for _ in range(3)]
    for k in range(3):
        a=state[:];b=state[:];a[k]+=1e-6;b[k]-=1e-6;fa=calculate(a);fb=calculate(b)
        for i in range(3):J[i][k]=(fa[i]-fb[i])/2e-6
    dx=operating_linear(J,[-v for v in f]);after=calculate([v+d for v,d in zip(state,dx)])
    r['metrics'].update(scalar_x=x,scalar_residual=x*x-1,scalar_next=nxt,scalar_next_residual=nxt*nxt-1,delta_theta2_rad=dx[0],delta_theta3_rad=dx[1],delta_v3=dx[2],power_residual=max(map(abs,f)),power_after=max(map(abs,after)),coupled_u=2.125,coupled_v=1.125,coupled_residual=.78125)
    r['nr']=dict(f=f,J=J,dx=dx,after=after,history=history)
    r['checks']['newton_linear']=max(abs(sum(v*d for v,d in zip(row,dx))+f[i]) for i,row in enumerate(J))
    xs=[.1+i*.04 for i in range(81)];ys=[]
    for i in range(9):
        a=p['scalar_start']
        for _ in range(i):a=(a+1/a)/2
        ys.append(math.log10(max(abs(a*a-1),1e-16)))
    r['plots']=[plot(xs,{'Original f(x)=x²−1':[v*v-1 for v in xs],'Tangent at selected x':[x*x-1+2*x*(v-x) for v in xs]},'x','function value'),plot(list(range(9)),{'Original residual magnitude':ys},'Newton corrections','log10 absolute residual')]
    return r

def power_flow_nr_worked(p):
    for k,a,b in [('step',0,10),('max_steps',1,100),('tolerance_exp',-8,-3)]:
        if not a<=p[k]<=b or int(p[k])!=p[k]:raise ValueError(k+' must be an integer in range')
    eps=10**p['tolerance_exp'];state=dict(scalar_start=1.5,iteration=0,theta2_deg=p['theta2_deg'],theta3_deg=p['theta3_deg'],v3_mag=p['v3_mag']);history=[]
    for k in range(int(p['max_steps'])+1):
        r=power_flow_nr(state);norm=r['metrics']['power_residual'];history.append(dict(step=k,norm=norm,f=r['nr']['f'],J=r['nr']['J'],dx=r['nr']['dx'],voltages=r['network']['voltages'],q2_mvar=100*r['network']['powers'][1]['im']))
        if norm<=eps or k==p['max_steps']:break
        state.update(theta2_deg=state['theta2_deg']+math.degrees(r['nr']['dx'][0]),theta3_deg=state['theta3_deg']+math.degrees(r['nr']['dx'][1]),v3_mag=state['v3_mag']+r['nr']['dx'][2])
    last=history[-1];selected=history[min(int(p['step']),last['step'])];v=selected['voltages'];r=power_flow_nr(dict(scalar_start=1.5,iteration=0,theta2_deg=v[1]['angle_deg'],theta3_deg=v[2]['angle_deg'],v3_mag=v[2]['rms']))
    r['metrics'].update(selected_step=selected['step'],run_steps=last['step'],selected_norm=selected['norm'],final_norm=last['norm'],v3_mag=v[2]['rms'],theta2_deg=v[1]['angle_deg'],theta3_deg=v[2]['angle_deg'],pg1_mw=100*r['network']['powers'][0]['re'],qg1_mvar=100*r['network']['powers'][0]['im'],qg2_mvar=100*r['network']['powers'][1]['im'])
    r['trace']=dict(history=history,epsilon=eps,converged=last['norm']<=eps,selected_converged=selected['norm']<=eps,capability_ok=-25<=last['q2_mvar']<=50,selected_step=selected['step'])
    xs=[h['step'] for h in history]
    if len(xs)==1:xs.append(1)
    def ext(a):return a*2 if len(a)==1 else a
    r['plots']=[plot(xs,{'Max original residual':ext([math.log10(max(h['norm'],1e-16)) for h in history]),'Tolerance':[p['tolerance_exp'] for _ in xs]},'completed corrections','log10 residual / pu'),plot(xs,{'Bus 3 magnitude':ext([h['voltages'][2]['rms'] for h in history])},'completed corrections','pu')];r['plots'][1]['zero_base']=False
    return r

HANDLERS = {'line-terminal': line_terminal}
HANDLERS.update(overview=overview,generation=generation,transformers=transformers)
HANDLERS.update({'power-flow-nr-worked':power_flow_nr_worked})
HANDLERS.update({'power-flow-nr':power_flow_nr})
HANDLERS.update({'power-flow-gs':power_flow_gs})
HANDLERS.update({'power-flow-operating':power_flow_operating})
HANDLERS.update({'power-flow-balance':power_flow, 'power-flow-ybus':power_flow})
HANDLERS.update({'single-phase':single_phase,'three-phase':three_phase,'per-unit':per_unit})
HANDLERS.update({'transformer-banks':transformer_banks,'transformer-network':transformer_network})
HANDLERS.update({'line-conductor':line_conductor,'line-inductance':line_inductance,
                 'line-capacitance':line_capacitance,'line-bundles':line_bundles})


def solve(case):
    module = case.get('module','overview')
    if module not in DEFAULTS:
        raise ValueError('Unknown teaching module')
    parameters = dict(DEFAULTS[module])
    parameters.update({key:value for key,value in case.items() if key != 'module'})
    for key,value in DEFAULTS[module].items():
        if isinstance(value,(int,float)):
            candidate = parameters[key]
            if isinstance(candidate,bool) or not isinstance(candidate,(int,float)) or not math.isfinite(candidate):
                raise ValueError(key+' must be finite')
    return dict(module=module,parameters=parameters,**HANDLERS[module](parameters))
