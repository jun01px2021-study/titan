#!/usr/bin/env python3
"""The number of the next titan release: major.minor.patch.<run> (titantf/titan#1414).

  release_version.py <run number>   prints major.minor.patch for the checked-out commit

plugin-release.yml asks this before it builds; the shared workflow adds the run number and makes the
release plugins-v<version>. The plugins, the site, `!version` and the admin Builds page all read that
release, so this file is the only place that decides the number:

  minor    up on the first release with a new feature in a week (Monday to Sunday); patch goes to 0
  patch    up on the first release of a day, when minor did not go up
  release  the run number of plugin-release.yml: only counts up, never resets
  major    by hand: raise START, for example to (4, 0, 0)

A new feature is a commit whose subject starts with "Add", "New" or "feat:", also after an area
("MvM: add ..."). Days and weeks are UTC and go by the commit time, not the clock, so a re-run of a
release gets the number it had. It reads git only: the tags of earlier releases and the commits.
"""
import datetime
import os
import re
import subprocess
import sys

# The lowest number a release may have. Raise it by hand for a new major.
START = (3, 2, 0)

TAG_PREFIX = "plugins-v"
TAG_RE = re.compile(r"^plugins-v(\d+)\.(\d+)\.(\d+)\.(\d+)$")
FEATURE_RE = re.compile(r"^(?:feat(?:\([^)]*\))?!?:|(?:([^:]{1,40}): +)?(?:add|adds|new)\b(?! year))", re.IGNORECASE)
# Areas whose commits add nothing new for players.
QUIET_RE = re.compile(r"\b(?:ci|tests?|docs?|chore|build|fix|perf|refactor|revert|style)\b", re.IGNORECASE)


def is_feature(subject):
    m = FEATURE_RE.match(subject)
    return bool(m) and not (m.group(1) and QUIET_RE.search(m.group(1)))


def week(day):
    return tuple(day.isocalendar())[:2]


def next_version(releases, day, feature):
    """releases: [((major, minor, patch, run), date)], never empty; day: the date of the commit to release;
    feature: whether its week has a new feature so far. Never lower than the newest release."""
    last, last_day = max(releases)
    if last[:3] < START:
        return START
    major, minor, patch = last[:3]
    minor_since = min(d for v, d in releases if v[:2] == (major, minor))
    if feature and week(day) > week(minor_since):
        return major, minor + 1, 0
    if day > last_day:
        return major, minor, patch + 1
    return major, minor, patch


def git(*args):
    env = {**os.environ, "TZ": "UTC"}
    return subprocess.run(["git", *args], check=True, stdout=subprocess.PIPE, env=env).stdout.decode("utf-8", "replace")


def releases_before(run):
    """Releases in the history of this commit from earlier runs, each with the day of its commit."""
    found = []
    for line in git("tag", "--list", TAG_PREFIX + "*", "--merged", "HEAD",
                    "--format=%(refname:strip=2) %(creatordate:format-local:%Y-%m-%d)").splitlines():
        tag, _, day = line.partition(" ")
        m = TAG_RE.match(tag)
        if m and int(m.group(4)) < run:
            found.append((tuple(int(n) for n in m.groups()), datetime.date.fromisoformat(day)))
    return found


def week_has_feature(day):
    monday = day - datetime.timedelta(days=day.weekday())
    log = git("log", "--no-merges", f"--since={monday}T00:00:00Z", "--format=%s", "HEAD")
    return any(is_feature(s) for s in log.splitlines())


def main(argv):
    if len(argv) != 2 or not re.match(r"^[1-9]\d*$", argv[1]):
        sys.exit("usage: release_version.py <run number>")
    releases = releases_before(int(argv[1]))
    if not releases:
        # Without the tags every number would start again at START, below what the servers run.
        sys.exit(f"::error::no {TAG_PREFIX}* tag before run {argv[1]} in this checkout (fetch-depth: 0 fetches them)")
    day = datetime.date.fromisoformat(git("log", "-1", "--date=format-local:%Y-%m-%d", "--format=%cd", "HEAD").strip())
    print("%d.%d.%d" % next_version(releases, day, week_has_feature(day)))


if __name__ == "__main__":
    main(sys.argv)
