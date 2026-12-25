#!/usr/bin/env python3
"""A plugin release waits for the events the live site does not know yet (plugin_events.py, event_types.py; #2033).

    python3 game/server/plugin_events_test.py
"""
import json, os, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), "scripts")]
sys.dont_write_bytecode = True
import event_types  # noqa: E402
import plugin_github_test as base  # noqa: E402  the local https server in place of GitHub, and here of the site

TITAN = "updates on\ntitan stable\n"
KEY = "gs_test"


class EventsTest(unittest.TestCase):
    setUpClass = classmethod(base.GithubTest.setUpClass.__func__)
    tearDownClass = classmethod(base.GithubTest.tearDownClass.__func__)
    write, read, release, run_pull = (getattr(base.GithubTest, n) for n in ("write", "read", "release", "run_pull"))

    def setUp(self):
        base.GithubTest.setUp(self)
        self.write("titan-api.smx", b"old")
        self.api_cfg(f'"Titan"\n{{\n\t"base_url"\t"{self.url}/api"\n\t"token"\t"{KEY}"\n}}\n')
        self.asked, get = [], base.Stub.do_GET

        def do_get(stub):
            if stub.path == "/api/bootstrap":
                self.asked.append(stub.headers["Authorization"])
            get(stub)
        base.Stub.do_GET = do_get
        self.addCleanup(setattr, base.Stub, "do_GET", get)

    def api_cfg(self, text):
        folder = os.path.join(self.root, "sourcemod", "configs", "titan")
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, "api.cfg"), "w") as f:
            f.write(text)

    def site(self, *types):
        base.Stub.files["api/bootstrap"] = json.dumps({"api": {"events": {t: {"v": 1} for t in types}}}).encode()

    def ship(self, tag, data, types, digest=None):
        """A titan release with one plugin that sends `types`."""
        raw = json.dumps(types).encode()
        entry = {"asset": "event-types.json", "size": len(raw), "sha256": digest or base.sha(raw)}
        other = {"asset": "saysounds-commit.txt", "size": 1, "sha256": "0" * 64}
        self.release("titan", tag, {"titan-api.smx": data}, lambda m: m.update(extras=[other, entry]))
        base.Stub.files[f"titantf/titan/releases/download/{tag}/event-types.json"] = raw

    def test_a_new_event_waits_for_the_site(self):
        self.site("game.kill")
        self.ship("plugins-v3.2.0.10", b"new", ["game.kill", "economy.breakthrough"])
        for extra in ((), ("--dry-run",), ()):
            code, out = self.run_pull(TITAN, *extra)
            self.assertEqual((code, self.read("titan-api.smx")), (0, b"old"), out)
            self.assertIn("waits: the live site does not know economy.breakthrough yet", out)
            self.assertNotIn("game.kill", out)
        self.assertEqual(self.asked, [f"Bearer {KEY}"] * 3)
        self.assertNotIn(KEY, out)
        self.site("game.kill", "economy.breakthrough")
        code, out = self.run_pull(TITAN)
        self.assertEqual((code, self.read("titan-api.smx")), (0, b"new"), out)
        self.run_pull(TITAN)
        self.assertEqual(len(self.asked), 4, "a server that has the release does not ask")

    def test_a_fix_without_a_new_event_ships_at_once(self):
        self.site("game.kill", "game.round")
        self.ship("plugins-v3.2.0.10", b"fix", ["game.kill"])
        self.assertEqual((self.run_pull(TITAN)[0], self.read("titan-api.smx")), (0, b"fix"))

    def test_a_release_from_before_the_list_ships(self):
        self.release("titan", "plugins-v3.2.0.10", {"titan-api.smx": b"new"})
        self.assertEqual((self.run_pull(TITAN)[0], self.read("titan-api.smx"), self.asked), (0, b"new", []))

    def test_no_answer_from_the_site_waits(self):
        self.ship("plugins-v3.2.0.10", b"new", ["game.kill"])
        for answer in (None, b"[]", b"{}", b'{"api": {"events": {}}}', b"<html>"):
            base.Stub.files["api/bootstrap"] = answer
            code, out = self.run_pull(TITAN)
            self.assertEqual((code, self.read("titan-api.smx")), (1, b"old"), out)
            self.assertIn("nothing swapped", out)

    def test_another_source_goes_on_while_titan_waits(self):
        self.site("game.kill")
        self.ship("plugins-v3.2.0.10", b"new", ["game.new"])
        self.release(base.REPO, "v1.0.2", {base.NAME: b"new teleport"})
        code, out = self.run_pull(f"{TITAN}{base.REPO} stable\n")
        self.assertEqual((code, self.read("titan-api.smx"), self.read()), (0, b"old", b"new teleport"), out)

    def test_a_changed_list_is_refused(self):
        self.site("game.kill")
        self.ship("plugins-v3.2.0.10", b"new", ["game.kill"], digest="1" * 64)
        code, out = self.run_pull(TITAN)
        self.assertEqual((code, self.read("titan-api.smx")), (1, b"old"), out)
        self.assertIn("event-types.json: size or sha256", out)

    def test_a_server_without_a_key_takes_it(self):
        self.api_cfg(f'"base_url" "{self.url}/api"\n"token" ""\n')
        self.ship("plugins-v3.2.0.10", b"new", ["game.new"])
        self.assertEqual((self.run_pull(TITAN)[0], self.read("titan-api.smx"), self.asked), (0, b"new", []))
        os.unlink(os.path.join(self.root, "sourcemod", "configs", "titan", "api.cfg"))
        self.ship("plugins-v3.2.0.11", b"newer", ["game.new"])
        self.assertEqual((self.run_pull(TITAN)[0], self.read("titan-api.smx")), (0, b"newer"))

    def test_a_pinned_release_is_not_held(self):
        self.site("game.kill")
        self.ship("plugins-v3.2.0.10", b"new", ["game.new"])
        pin = base.sha(base.Stub.files["titantf/titan/releases/download/plugins-v3.2.0.10/manifest.json"])
        code, out = self.run_pull(f"updates on\ntitan plugins-v3.2.0.10 sha256={pin}\n")
        self.assertEqual((code, self.read("titan-api.smx")), (0, b"new"), out)

    def test_the_list_of_this_commit(self):
        types, contract = event_types.used(), set(event_types.defined().values())
        self.assertLessEqual(set(types), contract)
        for name in ("economy.breakthrough", "casino.jackpot.refund", "items.equip", "player.settings.set", "debug.echo"):
            self.assertIn(name, types)
        self.assertEqual(types, sorted(set(types)))

    def test_only_what_a_plugin_uses_counts(self):
        with tempfile.TemporaryDirectory() as root:
            def put(path, text):
                os.makedirs(os.path.dirname(os.path.join(root, path)), exist_ok=True)
                with open(os.path.join(root, path), "w") as f:
                    f.write(text)
            names = {"A_ONE": "a.one", "A_TWO": "a.two", "A_THREE": "a.three", "A_FOUR": "a.four", "A_FIVE": "a.five", "A_SIX": "a.six"}
            put(f"{event_types.EVENTS}/a.inc", "".join(
                f'#define TITAN_EV_{k} "{v}"\n#define TITAN_EV_{k}_CLASS "a"\n#define TITAN_EV_{k}_FLAGS TitanEmit_Default\n'
                for k, v in names.items()))
            top, own = event_types.PLUGINS
            put(f"{top}/titan-x/x.sp", 'Emit(0, TITAN_EV_A_ONE, p, TITAN_EV_A_ONE_FLAGS); // TITAN_EV_A_TWO\nchar u[] = "https://x"; Emit(0, "a.three");\n')
            put(f"{top}/titan-y.sp", "/* TITAN_EV_A_TWO\n */ int a;\n")
            put(f"{top}/tests/t.sp", "TITAN_EV_A_FOUR")
            put(f"{own}/pets/food.sp", "Emit(0, TITAN_EV_A_FIVE, p);")
            self.assertEqual(event_types.used(root), ["a.five", "a.one", "a.three"])


if __name__ == "__main__":
    unittest.main()
