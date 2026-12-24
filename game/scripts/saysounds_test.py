#!/usr/bin/env python3
"""Tests of saysounds.py: which list of titantf/Saysounds a release takes, in real git repositories, without network.
With SPCOMP set (game.yml) it also compiles titan-saysounds with a list. Run by game.yml."""
import contextlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import saysounds as ss  # noqa: E402

with open(ss.SOUNDS_SP, encoding="utf-8") as sounds_sp:
    SHOP = ss.Shop(sounds_sp.read())
# TF2's files in these tests: those of the shop, and two more.
FILES = {path for clips in SHOP.clips.values() for path in clips} | {"vo/new_01.mp3", "vo/new_02.mp3"}
GOOD = {"nope": ["vo/new_01.mp3"], "dispenser here!": ["vo/new_01.mp3", "vo/new_02.mp3"]}


def cfg(sounds, root=ss.ROOT):
    body = "".join('\t"%s"\n\t{\n%s\t}\n' % (word, "".join(
        '\t\t"file%s"\t\t"%s"\n' % (i + 1 if i else "", path) for i, path in enumerate(clips)))
        for word, clips in sounds.items())
    return ('"%s"\n{\n%s}\n' % (root, body)).encode()


def quiet():
    return contextlib.redirect_stderr(io.StringIO())


class Rules(unittest.TestCase):
    def bad(self, raw, why):
        with self.assertRaises(ss.BadList) as caught:
            ss.merge(ss.read_list(raw), SHOP, FILES)
        self.assertIn(why, str(caught.exception))

    def test_reads_words_and_files_in_order(self):
        raw = cfg(GOOD).replace(b"{\n", b"{ // a comment\r\n", 1)
        self.assertEqual(ss.read_list(raw), GOOD)
        self.assertEqual(list(ss.read_list(raw)), list(GOOD))

    def test_text_that_is_not_a_whole_list(self):
        whole = cfg(GOOD)
        self.bad(b"", "the end of the file")
        self.bad(whole[:-3], "expected")
        self.bad(whole[:len(whole) // 2], "line")
        self.bad(whole + b"}", "after the end")
        self.bad(whole.replace(b'"nope"', b"nope"), "cannot read")
        self.bad(whole.replace(b'"nope"', b'"nope'), "cannot read")
        self.bad(cfg(GOOD, "Other"), "must be called")
        self.bad(cfg({}), "empty")
        self.bad(b"\xff\xfe", "UTF-8")
        self.bad(b" " * (ss.MAX_BYTES + 1), "larger")
        self.bad(b"<<<<<<< HEAD\n" + whole, "cannot read")

    def test_words(self):
        for word in ("!kick", "/me", "Nope", "a|b", "a%sb", "a;b", " a", "a  b", "", "caf\u00e9", "a\nb"):
            with self.subTest(word=word):
                self.bad(cfg({word: ["vo/new_01.mp3"]}), "line")
        self.bad(cfg({"***": ["vo/new_01.mp3"]}), "no letter")
        self.bad(cfg({"a" * 32: ["vo/new_01.mp3"]}), "too long")
        self.bad(cfg({"hey you": ["vo/new_01.mp3"], "hey-you": ["vo/new_01.mp3"]}), "alike")
        self.bad(cfg({"*nope*": ["vo/new_01.mp3"]}), "alike")
        twice = cfg({"hey": ["vo/new_01.mp3"]})[:-2]
        self.bad(twice + twice.split(b"{\n", 1)[1] + b"}\n", "twice")

    def test_files(self):
        for path in ("../cfg/server.cfg", "vo/../../x.mp3", "/vo/new_01.mp3", "vo\\new_01.mp3", "C:/x.mp3", "new_01.mp3",
                     "vo//new_01.mp3", "vo/new_01.txt", "vo/New_01.mp3", "#vo/new_01.mp3", "vo/a|b.mp3", "",
                     "vo/%s.mp3" % ("a" * 60)):
            with self.subTest(path=path):
                self.bad(cfg({"hey": [path]}), "line")
        self.bad(cfg({"hey": ["vo/not_in_tf2.mp3"]}), "TF2 has no")
        self.bad(cfg({"hey": []}), "0 files")
        self.bad(cfg({"hey": ["vo/new_01.mp3", "vo/new_01.mp3"]}), "twice")
        self.bad(cfg({"hey": ["vo/new_01.mp3"]}).replace(b'"file"', b'"command"'), "file2")

    def test_room_in_the_plugin(self):
        room = SHOP.max_sounds - len(SHOP.sounds)
        many = {"new %d" % i: ["vo/new_01.mp3"] for i in range(room + 1)}
        self.bad(cfg(many), "room")
        many.popitem()
        self.assertEqual(len(ss.merge(ss.read_list(cfg(many)), SHOP, FILES)), SHOP.max_sounds)

    def test_the_shop_keeps_its_sounds_and_new_words_come_last(self):
        merged = ss.merge(GOOD, SHOP, FILES)
        self.assertEqual([row[:3] for row in merged[:-1]], SHOP.sounds)
        self.assertEqual(merged[0], ("nope", "Nope", "nope", ["vo/new_01.mp3"]))
        self.assertEqual(merged[1][3], SHOP.clips["no"])
        self.assertEqual(merged[-1], ("dispenser_here", "Dispenser Here!", "dispenser here!", GOOD["dispenser here!"]))


class GameFiles(unittest.TestCase):
    def files(self, text):
        with mock.patch.object(ss, "download", return_value=text):
            return ss.game_files(SHOP)

    def test_only_a_whole_listing_counts(self):
        lines = ["sound/%s CRC:0063f6b447 size:1" % path for path in sorted(FILES)]
        lines += ["sound/vo/line_%d.mp3 CRC:0063f6b447 size:1" % i for i in range(ss.LISTING_MIN)]
        self.assertIn("vo/new_01.mp3", self.files("\n".join(lines)))
        for part in (lines[:-ss.LISTING_MIN], lines[len(FILES):], ["404: Not Found"]):
            with self.assertRaises(ss.Unreadable):
                self.files("\n".join(part))

    def test_no_answer(self):
        with mock.patch.object(ss, "download", side_effect=OSError("no answer")) as download, \
                mock.patch.object(ss.time, "sleep"), self.assertRaises(ss.Unreadable):
            ss.game_files(SHOP)
        self.assertEqual(download.call_count, ss.TRIES)


class Pick(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name
        self.git("init", "-q")
        self.git("symbolic-ref", "HEAD", ss.BRANCH)
        base = self.commit(cfg({"nope": ["vo/new_02.mp3"]}))
        for name, value in (("REPO", self.dir), ("BASE", base), ("game_files", lambda shop: FILES)):
            patch = mock.patch.object(ss, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def git(self, *args):
        env = {**{k: v for k, v in os.environ.items() if not k.startswith("GIT_")}, "GIT_AUTHOR_NAME": "t",
               "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.com",
               "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}
        return subprocess.run(["git", *args], cwd=self.dir, check=True, env=env, stdout=subprocess.PIPE).stdout.decode()

    def commit(self, raw, name=ss.FILE):
        with open(os.path.join(self.dir, name), "wb") as f:
            f.write(raw)
        self.git("add", name)
        self.git("commit", "-q", "-m", "change")
        return self.git("rev-parse", "HEAD").strip()

    def pick(self):
        with quiet() as said:
            commit, merged = ss.pick(SHOP)
        return commit, merged, said.getvalue()

    def test_nothing_new_keeps_the_table_of_the_plugin(self):
        self.commit(b"hello\n", "README.md")
        self.assertEqual(self.pick()[:2], (ss.BASE, None))

    def test_the_newest_merged_list(self):
        self.commit(cfg({"nope": ["vo/new_02.mp3"]}) + b"\n")
        newest = self.commit(cfg(GOOD))
        self.commit(b"hello\n", "README.md")
        commit, merged, _ = self.pick()
        self.assertEqual((commit, merged), (newest, ss.merge(GOOD, SHOP, FILES)))

    def test_a_broken_list_keeps_the_last_good_one(self):
        good = self.commit(cfg(GOOD))
        self.commit(cfg({"hey": ["vo/not_in_tf2.mp3"]}))
        broken = self.commit(cfg(GOOD)[:-3])
        commit, merged, said = self.pick()
        self.assertEqual((commit, merged[-1][0]), (good, "dispenser_here"))
        self.assertIn("::warning::titantf/Saysounds " + broken[:12], said)

    def test_a_removed_list_keeps_the_last_good_one(self):
        good = self.commit(cfg(GOOD))
        self.git("rm", "-q", ss.FILE)
        self.git("commit", "-q", "-m", "gone")
        self.assertEqual(self.pick()[0], good)

    def test_only_broken_lists_keep_the_table_of_the_plugin(self):
        self.commit(b"{")
        self.assertEqual(self.pick()[:2], (ss.BASE, None))

    def test_other_branches_and_commits_inside_a_pull_request_do_not_count(self):
        self.git("checkout", "-q", "-b", "topic")
        self.commit(cfg(GOOD))
        self.assertEqual(self.pick()[0], ss.BASE)
        self.commit(b"{")
        self.git("checkout", "-q", "master")
        self.git("merge", "-q", "--no-ff", "-m", "merge", "topic")
        self.assertEqual(self.pick()[0], ss.BASE)

    def test_a_rewritten_history_is_not_guessed(self):
        with mock.patch.object(ss, "BASE", "0" * 40), quiet(), self.assertRaises(ss.Unreadable):
            ss.pick(SHOP)

    def test_build_writes_the_table_and_its_commit(self):
        commit = self.commit(cfg(GOOD))
        with tempfile.TemporaryDirectory() as out:
            with quiet():
                ss.main(["saysounds.py", "build", out])
            with open(os.path.join(out, ss.INCLUDE), encoding="utf-8") as f:
                table = ss.Shop(f.read() + "".join("#define %s 64\n" % n for n in (
                    "SAY_SOUND_MAX", "SAY_SLUG_LEN", "SAY_WORD_LEN")))
            with open(os.path.join(out, ss.RECORD), encoding="utf-8") as f:
                self.assertEqual(f.read(), commit + "\n")
        self.assertEqual(table.sounds[-1], ("dispenser_here", "Dispenser Here!", "dispenser here!"))
        self.assertEqual(table.clips["dispenser_here"], GOOD["dispenser here!"])

    def test_build_without_an_answer_writes_nothing(self):
        self.commit(cfg(GOOD))
        with tempfile.TemporaryDirectory() as out:
            with mock.patch.object(ss, "game_files", side_effect=ss.Unreadable("no answer")), quiet(), \
                    self.assertRaises(SystemExit) as stopped:
                ss.main(["saysounds.py", "build", out])
            self.assertEqual((stopped.exception.code, os.listdir(out)), (1, []))


@unittest.skipUnless(os.environ.get("SPCOMP"), "SPCOMP is not set")
class Compile(unittest.TestCase):
    def compiled(self, include):
        with tempfile.TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, "titan"))
            with open(os.path.join(tmp, ss.INCLUDE), "w", encoding="utf-8") as f:
                f.write(include)
            return subprocess.run(["bash", os.path.join(HERE, "compile.sh"), "--out", os.path.join(tmp, "out"),
                                   "--include", tmp, "titan-saysounds.sp"], stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT, universal_newlines=True)

    def test_the_plugin_compiles_with_a_list(self):
        done = self.compiled(ss.include_text("0" * 40, ss.merge(GOOD, SHOP, FILES)))
        self.assertEqual(done.returncode, 0, done.stdout)

    def test_the_plugin_reads_the_list(self):
        self.assertNotEqual(self.compiled("#error the list was read\n").returncode, 0)


if __name__ == "__main__":
    unittest.main()
