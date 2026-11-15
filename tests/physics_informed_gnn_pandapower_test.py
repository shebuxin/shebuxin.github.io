"""Independent full-AC cross-check against the course's pinned pandapower."""
import sys
from pathlib import Path
import math
import unittest
import pandapower as pp

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"assets/code"))
import physics_informed_gnn as model


class ACReferenceCrossCheck(unittest.TestCase):
    def test_voltages_and_currents_for_operating_cases_and_outages(self):
        for settings in ({}, {"load_scale": 1.5}, {"load_scale": .7, "pv4_kw": 120}):
            base = model.build_graph(settings)
            for outage in ["base"]+[e["id"] for e in base["edges"] if e["base_active"]]:
                graph = model.build_graph(settings, outage)
                ref = model.solve_ac(graph)
                self.assertTrue(ref["ok"], (settings, outage))
                net = pp.create_empty_network(sn_mva=1.)
                for _ in range(5):
                    pp.create_bus(net, vn_kv=.4)
                pp.create_ext_grid(net, 0, vm_pu=1., va_degree=0.)
                for node in graph["nodes"][1:]:
                    # Net load can be negative; this is the same fixed-PQ injection.
                    pp.create_load(net, node["id"]-1, p_mw=node["p"], q_mvar=node["q"])
                for edge in graph["edges"]:
                    pp.create_line_from_parameters(net, edge["from"], edge["to"], length_km=1.,
                        r_ohm_per_km=edge["r"]*.16, x_ohm_per_km=edge["x"]*.16, c_nf_per_km=0.,
                        max_i_ka=edge["limit"]*model.I_BASE/1000, in_service=edge["active"])
                pp.runpp(net, algorithm="nr", calculate_voltage_angles=True, numba=False,
                         tolerance_mva=1e-11, max_iteration=40, init="flat")
                own = model.diagnostics(graph, ref["v"])
                for i in range(5):
                    self.assertAlmostEqual(own["vm"][i], net.res_bus.vm_pu.iloc[i], delta=1e-8)
                    self.assertAlmostEqual(own["angles"][i], net.res_bus.va_degree.iloc[i], delta=1e-6)
                for i, edge in enumerate(graph["edges"]):
                    if edge["active"]:
                        self.assertAlmostEqual(own["branches"][i]["current_a"], net.res_line.i_ka.iloc[i]*1000, delta=1e-5)


if __name__ == "__main__":
    unittest.main()
