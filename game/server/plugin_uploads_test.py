#!/usr/bin/env python3
"""plugin_uploads.py (titantf/titan#1749): uploaded plugins on a game server, against a site that is a dict. Linux.

    python3 game/server/plugin_uploads_test.py
"""
import contextlib, hashlib, http.server, io, json, os, shutil, sys, tempfile, threading, time, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import plugin_uploads as up  # noqa: E402

A, B = "a" * 24, "b" * 24


class Site:
    """The API of one server: its list, the files behind it and what the server reported."""

    def __init__(self):
        self.uploads, self.blobs, self.reports, self.fetched = [], {}, [], 0

    def put(self, uid, version, files, name="Rocket"):
        rows = []
        for path, text in files.items():
            data = text.encode()
            sha = hashlib.sha256(data).hexdigest()
            self.blobs[sha] = data
            rows.append({"path": path, "sha256": sha, "size": len(data)})
        self.drop(uid)
        self.uploads.append({"id": uid, "name": name, "version": version, "files": rows})

    def drop(self, uid):
        self.uploads = [u for u in self.uploads if u["id"] != uid]

    def wanted(self):
        return {"uploads": self.uploads}

    def file(self, sha, size):
        self.fetched += 1
        if sha not in self.blobs:
            raise up.Refused("a file arrived damaged")
        return self.blobs[sha]

    def report(self, body):
        self.reports.append(body)


class UploadsTest(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        self.sm = os.path.join(self.root, "sourcemod")
        for d in ("plugins/disabled", "gamedata", "translations", "configs/titan", "data", "logs"):
            os.makedirs(os.path.join(self.sm, d))
        self.site, self.now = Site(), int(time.time())

    def tearDown(self):
        shutil.rmtree(self.root)

    def put(self, path, text):
        with open(os.path.join(self.sm, path), "w") as f:
            f.write(text)

    def text(self, path):
        try:
            with open(os.path.join(self.sm, path)) as f:
                return f.read()
        except FileNotFoundError:
            return None

    def run_once(self, code=0):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(up.run(self.sm, self.site, lambda: self.now), code, out.getvalue())
        return out.getvalue()

    def left_over(self):
        return [n for _, _, names in os.walk(self.sm) for n in names if n.endswith(".part")]

    def mapchange(self, t, name="cp_test"):
        path = os.path.join(self.sm, "logs", time.strftime("L%Y%m%d.log", time.localtime(t)))
        with open(path, "a") as f:
            f.write(time.strftime("L %m/%d/%Y - %H:%M:%S: ", time.localtime(t)) + f"-------- Mapchange to {name} --------\n")

    def test_installs_updates_and_reports(self):
        self.site.put(A, 1, {"plugins/rocket.smx": "one", "gamedata/rocket.txt": "gd"})
        self.mapchange(self.now - 100)
        self.run_once()
        self.assertEqual((self.text("plugins/rocket.smx"), self.text("gamedata/rocket.txt")), ("one", "gd"))
        self.assertEqual(self.site.reports[-1], {"map": "cp_test", "mapAge": 100, "uploads": [
            {"id": A, "version": 1, "error": "", "live": False}]})
        self.now += 100
        self.mapchange(self.now - 20)
        fetched = self.site.fetched
        self.run_once()
        self.assertTrue(self.site.reports[-1]["uploads"][0]["live"])
        self.assertEqual(self.site.fetched, fetched)  # nothing changed: nothing downloaded
        self.site.put(A, 2, {"plugins/rocket.smx": "two", "gamedata/rocket.txt": "gd"})
        self.run_once()
        self.assertEqual(self.text("plugins/rocket.smx"), "two")
        self.assertEqual(self.site.fetched, fetched + 1)
        self.assertFalse(self.site.reports[-1]["uploads"][0]["live"])
        self.assertEqual(self.left_over(), [])

    def test_leaves_a_note_for_the_reload(self):
        self.site.put(A, 1, {"plugins/rocket.smx": "one"}, name="Rocket; quit\n!")
        self.run_once()
        runs = [d for d in os.listdir(os.path.join(self.sm, "plugin-uploads")) if up.load.STAMP_RE.match(d)]
        self.assertEqual(len(runs), 1)
        *found, newest = up.load.uploads_since(os.path.join(self.sm, "plugins"), 0)
        self.assertEqual(found, [1, 1, "Rocket quit"])
        self.assertEqual(time.strftime("%Y%m%dT%H%M%SZ", time.gmtime(newest)), runs[0])  # the time of that run

    def test_removing_puts_the_old_files_back(self):
        self.put("plugins/rocket.smx", "stock")
        self.site.put(A, 1, {"plugins/rocket.smx": "one", "configs/rocket.cfg": "a"})
        self.run_once()
        self.site.drop(A)
        self.run_once()
        self.assertEqual((self.text("plugins/rocket.smx"), self.text("configs/rocket.cfg")), ("stock", None))
        self.assertEqual(self.site.reports[-1]["uploads"], [{"id": A, "version": None, "error": "", "live": False}])
        said = len(self.site.reports)
        self.run_once()
        self.assertEqual(len(self.site.reports), said)  # said once, then silent

    def test_a_hand_edit_stays_until_the_next_version(self):
        self.site.put(A, 1, {"plugins/rocket.smx": "one", "configs/rocket.cfg": "a"})
        self.run_once()
        self.put("configs/rocket.cfg", "mine")
        self.put("plugins/rocket.smx", "other")
        self.run_once()
        self.assertEqual((self.text("configs/rocket.cfg"), self.text("plugins/rocket.smx")), ("mine", "one"))
        self.site.put(A, 2, {"plugins/rocket.smx": "one"})
        self.run_once()
        self.assertEqual(self.text("configs/rocket.cfg"), "mine")  # no longer ours to delete

    def test_disabled_folder(self):
        self.put("plugins/rocket.smx", "stock")
        self.site.put(A, 1, {"plugins/disabled/rocket.smx": "one"})
        self.run_once()  # a game mode's plugin: the old one must not run beside it
        self.assertEqual((self.text("plugins/rocket.smx"), self.text("plugins/disabled/rocket.smx")), (None, "one"))
        fetched = self.site.fetched
        self.site.put(A, 1, {"plugins/rocket.smx": "one"})
        self.run_once()
        self.assertEqual((self.text("plugins/rocket.smx"), self.text("plugins/disabled/rocket.smx")), ("one", None))
        self.assertEqual(self.site.fetched, fetched)
        # The server itself moves a plugin staff switched off; the list says the same a moment later.
        os.replace(os.path.join(self.sm, "plugins/rocket.smx"), os.path.join(self.sm, "plugins/disabled/rocket.smx"))
        self.site.put(A, 1, {"plugins/disabled/rocket.smx": "one"})
        self.run_once()
        self.site.drop(A)
        self.run_once()
        self.assertEqual((self.text("plugins/rocket.smx"), self.text("plugins/disabled/rocket.smx")), ("stock", None))

    def test_one_bad_file_changes_nothing(self):
        self.site.put(A, 1, {"plugins/rocket.smx": "one", "gamedata/rocket.txt": "gd"})
        self.run_once()
        self.site.put(A, 2, {"plugins/rocket.smx": "two", "gamedata/rocket.txt": "new"})
        self.site.blobs = {s: d for s, d in self.site.blobs.items() if d != b"new"}
        self.site.put(B, 1, {"plugins/other.smx": "other"})
        self.run_once(code=1)
        self.assertEqual((self.text("plugins/rocket.smx"), self.text("gamedata/rocket.txt")), ("one", "gd"))
        self.assertEqual(self.text("plugins/other.smx"), "other")
        rows = {r["id"]: r for r in self.site.reports[-1]["uploads"]}
        self.assertEqual((rows[A]["version"], rows[A]["error"]), (1, "a file arrived damaged"))
        self.assertEqual((rows[B]["version"], rows[B]["error"]), (1, ""))
        self.assertEqual(self.left_over(), [])

    def test_paths_stay_inside_and_locked_names_are_refused(self):
        for path in ("../cfg/server.cfg", "configs/../../x.cfg", "/etc/x.cfg", "configs//x.cfg", "cfg/x.cfg", "extensions/x.so",
                     "plugins/x.txt", "plugins/deep/x.smx", "plugins/titan-api.smx", "plugins/disabled/Titan-Server.smx",
                     "plugins/adminmenu.smx", "plugins/pets_tf2.smx", "configs/titan/api.cfg", "configs/databases.cfg",
                     "gamedata/a\nb.txt", "gamedata/.x.txt"):
            with self.subTest(path=path), self.assertRaises(up.Refused):
                up.check_path(self.sm, path)
        for path in ("plugins/rocket.smx", "plugins/disabled/rocket.smx", "configs/rocket/a.cfg", "translations/de/r.phrases.txt"):
            self.assertTrue(up.check_path(self.sm, path).startswith(self.sm))

    def test_links_out_of_the_folder_are_refused(self):
        out = os.path.join(self.root, "outside")
        os.makedirs(out)
        os.symlink(out, os.path.join(self.sm, "data", "away"))
        self.put("configs/real.cfg", "x")
        os.symlink(os.path.join(self.sm, "configs/real.cfg"), os.path.join(self.sm, "configs/link.cfg"))
        self.site.put(A, 1, {"data/away/x.txt": "bad"})
        self.site.put(B, 1, {"configs/link.cfg": "bad"})
        self.run_once(code=1)
        self.assertEqual(os.listdir(out), [])
        self.assertEqual(self.text("configs/real.cfg"), "x")

    def test_same_name_in_other_letters(self):
        self.put("plugins/Rocket.smx", "stock")
        self.site.put(A, 1, {"plugins/rocket.smx": "one"})
        self.run_once(code=1)
        self.assertIsNone(self.text("plugins/rocket.smx"))
        self.assertIn("other letters", self.site.reports[-1]["uploads"][0]["error"])

    def test_a_strange_list_changes_nothing(self):
        self.site.put(A, 1, {"plugins/rocket.smx": "one"})
        self.run_once()
        for answer in ({}, [], {"uploads": [{"id": "x"}]}, {"uploads": [{"id": A, "version": 1, "files": [{}]}]}):
            self.site.wanted = lambda answer=answer: answer
            with self.assertRaises(up.Refused):
                up.run(self.sm, self.site)
        self.assertEqual(self.text("plugins/rocket.smx"), "one")


class ApiTest(unittest.TestCase):
    def test_key_and_https(self):
        with tempfile.TemporaryDirectory() as sm:
            self.assertIsNone(up.api_of(sm))
            os.makedirs(os.path.join(sm, "configs", "titan"))
            path = os.path.join(sm, "configs", "titan", "api.cfg")
            for base, token, ok in (("https://x.test/v1/", "gs_1", True), ("http://x.test/v1", "gs_1", False),
                                    ("https://x.test/v1", "", False)):
                with open(path, "w") as f:
                    f.write(f'"TitanAPI"\n{{\n\t// "token" "old"\n\t"base_url"\t"{base}"\n\t"token"\t"{token}"\n}}\n')
                if ok:
                    self.assertEqual(up.api_of(sm).base, "https://x.test/v1")
                else:
                    self.assertRaises(up.Refused, up.api_of, sm)

    def test_a_redirect_never_gets_the_key(self):
        seen = []

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                seen.append((self.path, self.headers.get("Authorization")))
                self.send_response(302)
                self.send_header("Location", "/elsewhere")
                self.end_headers()

            def log_message(self, *a):
                pass

        with http.server.HTTPServer(("127.0.0.1", 0), Handler) as httpd:
            threading.Thread(target=httpd.serve_forever, daemon=True).start()
            api = up.Api("https://x.test", "gs_1")
            api.base = f"http://127.0.0.1:{httpd.server_port}"
            with self.assertRaises(up.urllib.error.HTTPError):
                api.wanted()
            httpd.shutdown()
        self.assertEqual(seen, [("/plugins/uploads", "Bearer gs_1")])


if __name__ == "__main__":
    unittest.main()
