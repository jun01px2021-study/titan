import os
import tempfile
import unittest

from fgd import read_fgd
from pop_names import names_in, read_blocks

BASE = """
@BaseClass = Targetname
[
	targetname(target_source) : "Name" : : "A name = [any]"
	input Kill(void) : "Removes it."
]
"""
DOORS = """
@include "base.fgd"
// input Nothing(void)
@SolidClass base(Targetname) = func_door : "A door"
[
	input Open(void) : "Opens it."
	output OnOpen(void) : "Opened."
]
"""
POP = """
WaveSchedule // the start
{
	PointTemplates { Gate { Prop_Dynamic { "model" "models\\\\Props\\\\Gate.mdl" } } }
	Templates { T_Bot { ClassIcon "Soldier_Crit" Tag bot_giant } }
	Wave
	{
		StartWaveOutput { Target wave_start_relay Action Trigger }
		WaveSpawn { FirstSpawnWarningSound "#*Music/Boss.wav" }
		WaveSpawn { Tank { StartingPathTrackNode "tank_path_a" } }
	}
}
"""


class Fgd(unittest.TestCase):
    def test_a_class_has_the_ports_of_its_bases(self):
        with tempfile.TemporaryDirectory() as folder:
            for name, text in (("base.fgd", BASE), ("doors.fgd", DOORS)):
                with open(os.path.join(folder, name), "w", encoding="utf-8") as handle:
                    handle.write(text)
            door = read_fgd(os.path.join(folder, "doors.fgd"))["func_door"]
        self.assertEqual(door["inputs"], ["Kill", "Open"])
        self.assertEqual(door["outputs"], ["OnOpen"])
        self.assertEqual(door["kind"], "SolidClass")


class PopNames(unittest.TestCase):
    def test_blocks_keep_repeats_and_order(self):
        self.assertEqual(read_blocks('a { b 1 b "2 3" } c d'), [("a", [("b", "1"), ("b", "2 3")]), ("c", "d")])

    def test_names_by_kind(self):
        found = names_in(POP)
        self.assertEqual(found["icon"], {"soldier_crit"})
        self.assertEqual(found["tag"], {"bot_giant"})
        self.assertEqual(found["target"], {"wave_start_relay"})
        self.assertEqual(found["path"], {"tank_path_a"})
        self.assertEqual(found["sound"], {"music/boss.wav"})
        self.assertEqual(found["entity"], {"prop_dynamic"})


if __name__ == "__main__":
    unittest.main()
