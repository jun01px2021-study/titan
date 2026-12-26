"""The stand-ins for GitHub, its `gh` program and a titan release in plugin_github_test.py."""
import hashlib, http.server, io, os, sys, zipfile


def sha(data):
    return hashlib.sha256(data).hexdigest()


class Stub(http.server.BaseHTTPRequestHandler):
    files, half, moved = {}, set(), {}

    def do_GET(self):
        path = self.path.lstrip("/")
        if path in self.moved:
            self.send_response(302)
            self.send_header("Location", self.moved[path])
            self.end_headers()
            return
        body = self.files.get(path)
        self.send_response(200 if body is not None else 404)
        self.send_header("Content-Length", str(len(body or b"")))
        self.end_headers()
        self.wfile.write((body or b"")[:len(body or b"") // 2 if path in self.half else None])

    def log_message(self, *a):
        pass


class TitanZip:
    """For a test case with release() and root: a titan release with a zip, and the files beside plugins/."""

    def titan_with_zip(self, tag, plugins, extras, zip_change=None):
        """A titan release whose gamedata and translations are only in its zip, as the real one."""
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            for path, data in extras.items():
                z.writestr(f"addons/sourcemod/{path}", data)
        raw = buf.getvalue()
        zdata = zip_change(raw) if zip_change else raw
        Stub.files[f"titantf/titan/releases/download/{tag}/titan-plugins.zip"] = zdata

        def change(m):
            m["files"] += [{"path": f"addons/sourcemod/{p}", "size": len(d), "sha256": sha(d)} for p, d in extras.items()]
            m["zip"] = {"asset": "titan-plugins.zip", "size": len(raw), "sha256": sha(raw)}
        return self.release("titan", tag, plugins, change=change)

    def sm(self, rel, data=None):
        path = os.path.join(self.root, "sourcemod", rel)
        if data is None:
            return open(path, "rb").read() if os.path.isfile(path) else None
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)


# In place of gh: the stub's bundle says what it signs, this answers as `gh attestation verify` does for it. The real
# gh needs a real signature and the internet.
FAKE_GH = f"""#!{sys.executable}
import hashlib, json, os, sys
a = sys.argv[1:]
assert a[:2] == ["attestation", "verify"] and not [k for k in os.environ if "TOKEN" in k], "no token is passed on"
o = {{k: a[a.index(k) + 1] for k in ("--bundle", "--repo", "--signer-workflow", "--source-ref", "--format")}}
assert "--deny-self-hosted-runners" in a and o["--format"] == "json" and o["--bundle"].endswith(".json")
b = json.load(open(o["--bundle"]))
good = (b["sha"] == hashlib.sha256(open(a[2], "rb").read()).hexdigest() and b["repo"] == o["--repo"]
        and b["signer"] == o["--signer-workflow"] and b["ref"] == o["--source-ref"] and b["runner"] == "github-hosted")
if not good and not b.get("exit0"):
    sys.exit("Error: policy not met")
print(json.dumps([{{"verificationResult": {{"signature": {{"certificate": {{
    "sourceRepositoryURI": "https://github.com/" + b["repo"], "sourceRepositoryRef": b["ref"],
    "sourceRepositoryOwnerIdentifier": b["owner"], "runnerEnvironment": b["runner"],
    "buildSignerURI": "https://github.com/" + b["signer"] + "@" + "a" * 40}}}}}}}}] if not b.get("empty") else []))
"""
