#!/usr/bin/env python3
"""Starts a mission test run on throwaway Azure machines (titantf/titan#708). Needs nothing more after it ends.

  launch.py <run name> <missions.json> <machines> <servers per machine> <hours> [size]

Environment: AZ (the Azure CLI command), GROUP (resource group of the test machines), STORE and STORE_GROUP (the
storage account with the containers "files" and "results"), OWNER, SSH_KEY (a public key file), PLUGINS (a folder
with mission-test.smx and story-test.smx, titan-matalk.smx for "talk" missions, and the
live server's titan-mvm.smx when the copied server's is older). "files" holds base.tar.zst (the
MvM server without maps and secrets) and maps.tar; BASE_TAR and MAPS_TAR name others there. MATALK is the folder of the
ma-talk files (default game/custom/mvm/ma-talk). LOCATION is the Azure region of the machines (US or Europe:
build and test machines stay out of Asia). REPO_REF (default origin/main) is the commit whose missions go over the copied
server the way setup.sh step 4 puts them (#1151 renames, popfiles, missions-pulled.txt, potato-memes); REPO_REF=""
leaves the copy as it is. Every machine is gone 10 minutes after its work, and <hours> after
this start in any case.
"""
import base64
import datetime
import hashlib
import hmac
import io
import json
import os
import random
import shlex
import subprocess
import sys
import tarfile
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_FILES = ["game/server/setup-mission-renames.sh", "game/custom/mvm/mission-renames.txt", "game/custom/mvm/missions-pulled.txt",
              "game/custom/mvm/population", "game/custom/mvm/population-community", "game/custom/mvm/potato-memes", "game/custom/mvm/scripts",
              "game/server/mission_archive.py", "game/custom/mvm/mission-fixes.txt", "game/custom/mvm/item-names.txt",
              "game/tf/addons/sourcemod/gamedata/tf2.titan.txt"]
E = os.environ


def az(*args):
    r = subprocess.run([*shlex.split(E["AZ"]), *args], stdout=subprocess.PIPE, check=True, text=True)
    return r.stdout.strip()


def stamp(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def sas(key, container, rights, until):
    """A service SAS for one container."""
    f = [rights, "", stamp(until), f"/blob/{E['STORE']}/{container}", "", "", "https", "2021-12-02", "c", "", "", "", "", "", "", ""]
    sig = base64.b64encode(hmac.new(base64.b64decode(key), "\n".join(f).encode(), hashlib.sha256).digest()).decode()
    return urllib.parse.urlencode({"sv": "2021-12-02", "sr": "c", "sp": rights, "se": stamp(until), "spr": "https", "sig": sig})


def put(url, token, data):
    req = urllib.request.Request(f"{url}?{token}", data=data, method="PUT", headers={"x-ms-blob-type": "BlockBlob", "x-ms-version": "2021-12-02"})
    urllib.request.urlopen(req, timeout=120).read()


def main():
    run, machines, servers, hours = sys.argv[1], int(sys.argv[3]), sys.argv[4], float(sys.argv[5])
    size = sys.argv[6] if len(sys.argv) > 6 else "Standard_F16as_v7"
    if not 0.5 <= hours <= 8:
        sys.exit("a machine may live for 8 hours at most")
    where = E.get("LOCATION", "")
    if not where or any(x in where.lower() for x in ("asia", "hongkong", "japan", "korea", "india", "australia", "singapore", "china")):
        sys.exit("LOCATION: an Azure region outside Asia, such as westus2 (azure.json would put the machines in eastasia)")
    with open(sys.argv[2]) as f:
        missions = json.load(f)
    random.Random(708).shuffle(missions)  # the same split for the same list
    key = az("storage", "account", "keys", "list", "-g", E["STORE_GROUP"], "-n", E["STORE"], "--query", "[0].value", "-o", "tsv")
    now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
    end = now + datetime.timedelta(hours=hours)
    store = f"https://{E['STORE']}.blob.core.windows.net"
    results = f"{store}/results/{run}"
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        tar.add(f"{HERE}/run.py", "run.py")
        for p in ("mission-test.smx", "story-test.smx", "titan-matalk.smx", "titan-mvm.smx"):
            if os.path.exists(os.path.join(E["PLUGINS"], p)) or p in ("mission-test.smx", "story-test.smx"):
                tar.add(os.path.join(E["PLUGINS"], p), f"plugins/{p}")
        talk = E.get("MATALK", f"{HERE}/../../custom/mvm/ma-talk")  # the maps' talk timing files (#715)
        for m in {x["map"] for x in missions if x.get("talk")}:
            tar.add(f"{talk}/{m}.cfg", f"ma-talk/{m}.cfg")
        ref = E.get("REPO_REF", "origin/main")
        if ref:  # the copied server can be older than the rotation: this commit's missions go over it (start.sh)
            repo = subprocess.run(["git", "-C", f"{HERE}/../../..", "archive", "--format=tar", ref, "--", *REPO_FILES], stdout=subprocess.PIPE, check=True).stdout
            info = tarfile.TarInfo("repo.tar")
            info.size = len(repo)
            tar.addfile(info, io.BytesIO(repo))
        for i in range(machines):
            part = json.dumps(missions[i::machines]).encode()
            info = tarfile.TarInfo(f"part-{i + 1}.json")
            info.size = len(part)
            tar.addfile(info, io.BytesIO(part))
    put(f"{store}/files/{run}.tar.gz", sas(key, "files", "cw", end), buf.getvalue())
    put(f"{results}/run.json", sas(key, "results", "cw", end), json.dumps({"missions": missions, "machines": machines, "start": stamp(now), "end": stamp(end)}).encode())
    with open(f"{HERE}/start.sh", encoding="utf-8") as f:
        script = f.read()
    fill = {"FILES": f"{store}/files", "FILES_SAS": sas(key, "files", "r", end), "RESULTS_URL": results, "RESULTS_SAS": sas(key, "results", "cw", end),
            "KIT": f"{run}.tar.gz", "SERVERS": servers, "HOURS": str(round(hours - 0.5, 2)),
            "BASE": E.get("BASE_TAR", "base.tar.zst"), "MAPS": E.get("MAPS_TAR", "maps.tar")}
    for k, v in fill.items():
        script = script.replace(f"@{k}@", v)
    with open(E["SSH_KEY"]) as f:
        ssh = f.read().strip()
    started = []
    for i in range(machines):
        name = f"{run}-{i + 1}"
        data = base64.b64encode(script.replace("@PART@", str(i + 1)).encode()).decode()
        params = {"name": name, "size": size, "customData": data, "sshKey": ssh, "startTime": stamp(now - datetime.timedelta(minutes=5)), "endTime": stamp(end), "owner": E["OWNER"],
                  "location": where}
        path = f".{name}.params.json"  # not on the command line: it holds access tokens
        with open(path, "w") as f:
            json.dump({k: {"value": v} for k, v in params.items()}, f)
        # "@file" goes through the environment: Git for Windows' bash, started from Windows, pastes the contents of a file
        # named in an "@file" argument into its command line.
        started.append((name, path, subprocess.Popen(["bash", "-c", E["AZ"] + ' "$@" --parameters "$PARAMS"', "az", "deployment", "group", "create", "-g", E["GROUP"],
                        "-n", name, "--template-file", os.path.relpath(f"{HERE}/azure.json").replace("\\", "/"), "--query", "properties.provisioningState", "-o", "tsv"],
                        stdout=subprocess.PIPE, text=True, env=dict(E, PARAMS="@" + path))))
        time.sleep(2)
    bad = 0
    for name, path, p in started:
        out = p.communicate()[0].strip()
        os.unlink(path)
        bad += p.returncode != 0
        print(name, out or "FAILED", flush=True)
    print(f"{run}: {len(missions)} missions on {machines} machines, gone by {stamp(end)}")
    sys.exit(bad)


if __name__ == "__main__":
    main()
