#!/usr/bin/env python3
"""Tests of release_version.py: the number of each release, in real git repositories.
Run by plugin-release.yml (before it numbers a release) and game.yml."""
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import release_version as rv  # noqa: E402

# 2026-12-21 is a Monday.
MON, TUE, WED, SUN, NEXT_MON, NEXT_TUE = (
    "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-27", "2026-12-28", "2026-12-29")


class Repo(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name
        self.run = 409
        self.git("init", "-q")
        self.commit("Side panel: spacing", MON)
        self.git("tag", "plugins-v3.1.0.409")

    def git(self, *args, **env):
        base = {**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "t",
                "GIT_COMMITTER_EMAIL": "t@example.com", "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}
        subprocess.run(["git", *args], cwd=self.dir, check=True, env={**base, **env}, stdout=subprocess.DEVNULL)

    def commit(self, subject, day, time="12:00:00Z"):
        at = f"{day}T{time}"
        self.git("commit", "-q", "--allow-empty", "-m", subject, GIT_AUTHOR_DATE=at, GIT_COMMITTER_DATE=at)

    def number(self, run):
        return subprocess.run([sys.executable, os.path.join(HERE, "release_version.py"), str(run)], cwd=self.dir,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)

    def release(self, subject, day, time="12:00:00Z"):
        """One push and its release: the full version, tagged like the shared workflow does."""
        self.commit(subject, day, time)
        self.run += 1
        out = self.number(self.run)
        self.assertEqual(out.returncode, 0, out.stderr)
        version = f"{out.stdout.strip()}.{self.run}"
        self.git("tag", "plugins-v" + version)
        return version

    def test_first_release_is_3_2_0_and_keeps_the_count(self):
        self.assertEqual(self.release("Fix a typo", TUE), "3.2.0.410")

    def test_two_releases_on_the_same_day(self):
        self.release("Fix a typo", TUE)
        self.assertEqual(self.release("Add a hat", TUE, "13:00:00Z"), "3.2.0.411")
        self.assertEqual(self.release("Fix the hat", TUE, "23:59:59Z"), "3.2.0.412")

    def test_new_day(self):
        self.release("Fix a typo", TUE)
        self.assertEqual(self.release("Add a hat", WED), "3.2.1.411")
        self.assertEqual(self.release("Fix the hat", WED), "3.2.1.412")
        self.assertEqual(self.release("Fix it more", SUN), "3.2.2.413")

    def test_new_week_with_a_feature(self):
        self.release("Fix a typo", TUE)
        self.release("Fix the hat", WED)
        self.assertEqual(self.release("MvM: add a mission", NEXT_MON), "3.3.0.412")
        self.assertEqual(self.release("feat(mvm): another one", NEXT_MON), "3.3.0.413")
        self.assertEqual(self.release("New hat", NEXT_TUE), "3.3.1.414")  # once a week

    def test_new_week_without_a_feature(self):
        self.release("Add a hat", TUE)  # last week's feature
        self.assertEqual(self.release("Fix the hat", NEXT_MON), "3.2.1.411")
        self.assertEqual(self.release("New hat", NEXT_TUE), "3.3.0.412")  # the first one, later in the week

    def test_feature_pushed_without_a_release_of_its_own(self):
        self.release("Fix a typo", TUE)
        self.commit("feat(site): edit history", NEXT_MON)
        self.assertEqual(self.release("Fix the hat", NEXT_TUE), "3.3.0.411")

    def test_new_year_is_a_new_week(self):
        self.release("Fix a typo", TUE)
        self.assertEqual(self.release("Add a hat", "2027-01-04"), "3.3.0.411")

    def test_days_are_utc(self):
        self.release("Fix a typo", TUE)
        self.commit("Fix the hat", WED, "07:30:00+08:00")  # still Tuesday in UTC
        self.assertEqual(self.number(411).stdout, "3.2.0\n")

    def test_a_rerun_gets_the_number_it_had(self):
        self.release("Fix a typo", TUE)
        self.assertEqual(self.release("Fix the hat", WED), "3.2.1.411")
        self.assertEqual(self.number(411).stdout, "3.2.1\n")

    def test_no_tags_is_an_error_not_a_restart(self):
        self.git("tag", "-d", "plugins-v3.1.0.409")
        out = self.number(410)
        self.assertNotEqual(out.returncode, 0)
        self.assertEqual(out.stdout, "")

    def test_every_release_is_newer_than_the_one_before(self):
        versions = ["3.1.0.409"] + [self.release(s, d) for s, d in (
            ("Fix a typo", TUE), ("Add a hat", TUE), ("Fix the hat", WED), ("Add a map", NEXT_MON),
            ("Fix the map", NEXT_TUE), ("Add a mode", "2027-01-04"))]
        # `sort -V` decides whether the stable channel moves (titantf/.github sourcemod-plugin.yml).
        for old, new in zip(versions, versions[1:]):
            out = subprocess.run(["sort", "-V"], input=f"{new}\n{old}\n", stdout=subprocess.PIPE, universal_newlines=True)
            self.assertEqual(out.stdout.split(), [old, new])


class Rules(unittest.TestCase):
    def test_major_goes_up_by_hand(self):
        releases = [((3, 9, 4, 900), rv.datetime.date(2026, 12, 22))]
        start, rv.START = rv.START, (4, 0, 0)
        self.addCleanup(setattr, rv, "START", start)
        self.assertEqual(rv.next_version(releases, rv.datetime.date(2026, 12, 22), False), (4, 0, 0))

    def test_numbers_are_not_compared_as_text(self):
        day = rv.datetime.date(2026, 12, 22)
        releases = [((3, 9, 0, 900), day), ((3, 10, 0, 901), day)]
        self.assertEqual(rv.next_version(releases, day, False), (3, 10, 0))

    def test_what_counts_as_a_feature(self):
        for subject in ("Add a hat", "MvM: add a hat", "New AFK sprite", "feat: hats", "feat(social): edit history"):
            self.assertTrue(rv.is_feature(subject), subject)
        for subject in ("Fix a hat", "fix(mvm): add the missing hat", "Main CI: add a step", "API docs: add a route",
                        "New Year: the clock is bigger", "Address book", "Newer hats load", "Vote ban needs three votes"):
            self.assertFalse(rv.is_feature(subject), subject)


if __name__ == "__main__":
    unittest.main()
