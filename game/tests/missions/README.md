# Mission test

Plays every MvM mission of the live rotation from its first to its last wave, with bots only, on throwaway Azure
machines ([#708](https://github.com/titantf/titan/issues/708)). Once started, it needs nobody and no computer of ours.

| File | What it does |
| --- | --- |
| `copy-live.sh` | Copies the live server's files, without secrets, to the test store. Read only, at low priority |
| `inventory.py` | Lists every mission of the rotation's maps from the live server's files |
| `launch.py` | Splits the list over the machines and starts them |
| `azure.json` | One machine. Azure deletes it, with its disk, network card and address, after 10 minutes without work, and at the end time in any case |
| `start.sh` | First boot: gets the server's files and runs `run.py` |
| `run.py` | Starts one fresh offline server per mission, reads its console, uploads the result and the log |
| `mission-test.sp` | Plays a mission at 4 times speed |
| `story-test.sp` | Plays a Machine Attacks story map (`mvm_ma_*`) to its own end |
| `map-scan.py` | Before a map is added: downloads Workshop and GameBanana maps and lists their mesh, missions and version in the rotation; `fd:<map>` finds the missions packed in a map we have that we do not play yet (#2082). The workflow `map-scan.yml` runs it |
| `map-try.sh`, `map-try.py` | The same workflow with `play`: plays every mission of the ready maps on free GitHub runners, before a map is added |
| `mission-maker-play.yml` (a workflow) | Plays missions that the Mission Maker's own code makes, one for each level, on a free GitHub runner ([#919](https://github.com/titantf/titan/issues/919)) |
| `mission-waves.sh`, `mission-waves.sp`, `waves.py` | Only some waves of one mission, with 2, 6 and 10 defenders and the real `titan-mvm` ([#2084](https://github.com/titantf/titan/issues/2084)). The workflow `mission-waves.yml` runs it on a free GitHub runner |
| `report.py` | Reads the results. The workflow `mission-test.yml` runs it and posts the table |

## What a pass means

- The map and the mission load, and wave 1 starts.
- Robots come and walk away from their spawn.
- Every wave ends by itself and the mission completes. The test kills a robot once it has walked, so a wave can only
  end when the mission has sent every robot that the wave needs.

A mission that fails is played once more on a fresh server at normal speed, and only that result counts. Scripts,
settings and speed are the same in every run. The game picks its random numbers anew each time.

It does not test how hard a mission is, how it looks, or what happens with more than three defenders (the next part does).

## Some waves, few or many defenders

`mission-waves.yml` jumps to each listed wave and plays it twice for every number of defenders: once the test kills
support robots like all others, once nobody ever kills them. A wave passes when it sent every robot it needs and ended.
The table on the run's page has the robot limit, the most robots alive at once and the longest wait for a new one.

## A run

```sh
STORE=... SAS=... bash copy-live.sh             # on the live server
python3 inventory.py mapcycle.txt allmaps.txt pops.txt tf2_misc_dir.vpk > missions.json
LOCATION=westus2 python3 launch.py run1 missions.json 5 16 8   # 5 machines, 16 servers on each, gone after 8 hours at most
gh workflow run mission-test.yml -f run=run1
```

A job with `"talk": true` plays a Machine Attacks map with `titan-matalk` and its file from
`game/custom/mvm/ma-talk` ([#715](https://github.com/titantf/titan/issues/715)); it passes only when the story ends and
the plugin's log says it applied the file. Run each map with and without it to compare.

The copy of the live server can be older than the rotation. Each machine then puts the missions of `REPO_REF` (default
`origin/main`) over it as `setup.sh` step 4 does: the #1151 renames, the popfiles, `missions-pulled.txt` and
potato-memes with its FastDL files. A map the copy lacks comes from the FastDL, as players get it, or the mission fails
with "not on FastDL". Missions in the list must use the new names.

`launch.py` lists the environment it needs. The secret `MISSION_TEST_RESULTS` is the address of the results container
with a token that can only read it. Servers have no network, so they are never on the server list. No machine holds an
Azure or GitHub login. Delete the empty scale sets and networks of a run when its table is posted.

## Map sweep

A job with `"kind": "load"` tests a map, not a mission: one fresh server loads it with the live server's own plugins
and six bots, plays for 90 seconds, then answers `status` and `sm plugins list` and quits. It fails when the map is
not on FastDL ([#724](https://github.com/titantf/titan/issues/724)), when the server crashes or the map never starts,
and warns on missing models or materials and on plugin errors. A map the copied server does not have comes from
FastDL, as players get it; `"workshop": "<id>"` gets a Workshop map with steamcmd. `"exec"` lists configs to run
first, as the live `server.cfg` does. For a Multi-Mod server, copy it with `MAPLIST=<stock maps> PREFIX=mm/`.

## Results

Run mt1217b (17 Dec 2026, [#708](https://github.com/titantf/titan/issues/708)): 1,180 of 1,251 missions passed. The
missions that crash, hang or stop in a wave are out of play: `game/custom/mvm/missions-pulled.txt` lists each with
why, and `inventory.py` leaves them out of the next run. Missions that bots only lose stay in play.
