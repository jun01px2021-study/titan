#!/usr/bin/env python3
"""stac-watch.py state machine, with real log lines from the game servers (titantf/titan#995).

    python3 game/server/stac_watch_test.py
"""
import importlib.util, os, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("stac_watch", os.path.join(HERE, "stac-watch.py"))
sw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sw)

UNLOADED = "----> StAC version [6.4.0] unloaded"
LOADED = "----> StAC version [6.4.0] loaded"


def run(lines, until):
    """lines: (time, text); ticks every second up to until. Returns [(time, alert)]."""
    w, out, it = sw.Watch("titan-test-1"), [], iter(sorted(lines, key=lambda x: x[0]))
    nxt = next(it, None)
    for t in range(until + 1):
        while nxt is not None and nxt[0] <= t:
            out += [(t, a) for a in w.feed(nxt[1], float(nxt[0]))]
            nxt = next(it, None)
        out += [(t, a) for a in w.tick(float(t))]
    return out


class StacWatch(unittest.TestCase):
    def test_reload_at_map_change_is_quiet(self):
        self.assertEqual(run([(0, UNLOADED), (1, LOADED)], 120), [])

    def test_server_restart_is_quiet(self):
        lines = [(0, "[StAC]"), (0, UNLOADED), (10, "Stopped titan TF2 server (game/server/setup.sh)."),
                 (10, "Starting titan TF2 server (game/server/setup.sh)..."), (40, LOADED)]
        self.assertEqual(run(lines, 200), [])

    def test_real_unload_alerts_once_then_back(self):
        lines = [(0, "L 12/19/2026 - 10:13:37: [SM] Exception reported: [StAC] sv_cheats set to 1! Aborting!"),
                 (0, UNLOADED), (300, LOADED)]
        out = run(lines, 400)
        self.assertEqual(len(out), 2)
        self.assertEqual(out[0][0], 30)
        self.assertEqual([a.kind for _, a in out], ["stacOff", "stacBack"])
        self.assertIn("titan-test-1: StAC anti-cheat UNLOADED", out[0][1].text)
        self.assertIn("sv_cheats set to 1", " ".join(out[0][1].log))
        self.assertIn("loaded again", out[1][1].text)

    def test_titan_lock_reload_alerts(self):
        lines = [(0, UNLOADED), (5, "L 12/19/2026 - 10:13:42: [titan-lock.smx] StAC is not running: loading it again"),
                 (5, LOADED)]
        out = run(lines, 100)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0][1].kind, "stacReloaded")
        self.assertIn("titan-lock loaded it again", out[0][1].text)

    def test_alert_flood_is_capped(self):
        lines = []
        for k in range(5):
            lines += [(k * 60, UNLOADED), (k * 60 + 45, LOADED)]
        offs = [a for _, a in run(lines, 400) if a.kind == "stacOff"]
        self.assertEqual(len(offs), 1)

    def test_noise_is_not_context(self):
        lines = [(0, "L 12/21/2026 - 05:17:30: [umc-endvote.smx] DEBUG: Header was not found. Aborting."), (0, UNLOADED)]
        out = run(lines, 60)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0][1].log, [])


if __name__ == "__main__":
    unittest.main()
