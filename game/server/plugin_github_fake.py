"""The stand-in for the `gh` program in plugin_github_test.py."""
import sys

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
