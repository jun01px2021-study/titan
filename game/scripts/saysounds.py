#!/usr/bin/env python3
"""The say sound list of titantf/Saysounds for titan-saysounds.smx (titantf/titan#153).

   saysounds.py check <saysounds.cfg>   checks one file (the pull request check of titantf/Saysounds)
   saysounds.py commit                  prints the commit whose list a release would take now
   saysounds.py build <dir>             writes <dir>/titan/saysounds_list.inc and <dir>/saysounds-commit.txt

Only what is merged into the main branch of titantf/Saysounds counts. The newest merged list that passes every check
is used, so a bad merge is skipped with a warning and the last good list stays. When the repository or the list of
TF2's sound files cannot be read, `commit` and `build` fail and write nothing: plugin-release.sh then leaves
titan-saysounds.smx out of the release and the servers keep the one they have.

The table in titan-saysounds/sounds.sp has the sounds of the shop. The list can change their clips and add words, it
cannot remove a sound that players bought. A word without a shop item plays while titan_saysounds_must_own is 0.
"""
import http.client
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SOUNDS_SP = os.path.join(HERE, "..", "tf", "addons", "sourcemod", "scripting", "titan-saysounds", "sounds.sp")
REPO = "https://github.com/titantf/Saysounds.git"
BRANCH = "refs/heads/master"
FILE = "saysounds.cfg"
# The list of 27 Aug 2020. The table in sounds.sp was made from it, so only what is merged after it is new.
BASE = "818f4a3335261afec51fe082264719a61de0170f"
# The names of every sound file in TF2's own packs, kept current by SteamDatabase.
LISTINGS = tuple(
    "https://raw.githubusercontent.com/SteamDatabase/GameTracking-TF2/master/tf/tf2_sound_%s_dir.txt" % pack
    for pack in ("misc", "vo_english"))
LISTING_MIN = 10000
LISTING_MAX_BYTES = 8 << 20
TRIES = 3

ROOT = "Sound Combinations"
INCLUDE = "titan/saysounds_list.inc"
RECORD = "saysounds-commit.txt"
MAX_BYTES = 64 << 10
MAX_CLIPS = 32
MAX_ALL_CLIPS = 512
# titan-saysounds reads a clip row into parts of 64 bytes.
PATH_LEN = 64

TOKEN_RE = re.compile(r'\s+|//[^\n]*|(?P<token>"[^"\\\r\n]*"|[{}])')
KEY_RE = re.compile(r"file[0-9]{0,3}")
# Chat commands start with ! or /. Quotes, | and \ would end a row of the SourcePawn table.
WORD_RE = re.compile(r"(?!!)[a-z0-9*'!?.,-]+(?: [a-z0-9*'!?.,-]+)*")
PATH_RE = re.compile(r"(?:[a-z0-9_-]+/)+[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:mp3|wav)")
LISTING_RE = re.compile(r"^sound/(\S+) CRC:", re.M)


class BadList(Exception):
    """The list breaks a rule: it is never used."""


class Unreadable(Exception):
    """Something could not be read, so nothing is known about the list."""


def say(kind, text):
    # stderr: the output of `commit` is only the commit.
    print("::%s::%s" % (kind, text), file=sys.stderr)


def tokens(text):
    """[(token, line)]: strings with their quotes, braces, and ("", line) for the end."""
    found, at = [], 0
    while at < len(text):
        m = TOKEN_RE.match(text, at)
        line = text.count("\n", 0, at) + 1
        if not m:
            raise BadList("line %d: cannot read %r" % (line, text[at:at + 20]))
        if m.group("token"):
            found.append((m.group("token"), line))
        at = m.end()
    return found + [("", text.count("\n") + 1)]


def read_list(raw):
    """{word: [clip, ...]} in the order of the file. Every rule that needs no other file is checked here."""
    if len(raw) > MAX_BYTES:
        raise BadList("larger than %d bytes" % MAX_BYTES)
    try:
        items = tokens(raw.decode("utf-8-sig"))
    except UnicodeDecodeError:
        raise BadList("not UTF-8 text") from None
    at = 0

    def take(what):
        """The next string (what: its description), or the brace `what`."""
        nonlocal at
        token, line = items[at]
        good = token == what if what in ("{", "}") else token.startswith('"')
        if not good:
            raise BadList("line %d: expected %s, found %s" % (line, what, token or "the end of the file"))
        at += 1
        return token.strip('"'), line

    root, line = take("the name of the list")
    if root != ROOT:
        raise BadList("line %d: the list must be called %r" % (line, ROOT))
    sounds, total = {}, 0
    take("{")
    while items[at][0] != "}":
        word, line = take("a word or }")
        if not WORD_RE.fullmatch(word):
            raise BadList("line %d: %r: a word has only a-z 0-9 * ' ! ? . , - and single spaces, and no ! in front"
                          % (line, word))
        if word in sounds:
            raise BadList("line %d: %r is there twice" % (line, word))
        keys, clips = set(), []
        take("{")
        while items[at][0] != "}":
            key, line = take("file or }")
            if not KEY_RE.fullmatch(key) or key in keys:
                raise BadList("line %d: %r: a sound has file, file2, file3, each once" % (line, key))
            keys.add(key)
            path, line = take("a sound file")
            if not PATH_RE.fullmatch(path) or len(path) >= PATH_LEN:
                raise BadList("line %d: %r is not a path under sound/ (small letters, / between folders, .mp3 or .wav, "
                              "under %d characters)" % (line, path, PATH_LEN))
            if path in clips:
                raise BadList("line %d: %r is there twice" % (line, path))
            clips.append(path)
        take("}")
        if not 1 <= len(clips) <= MAX_CLIPS:
            raise BadList("%r has %d files, it can have 1 to %d" % (word, len(clips), MAX_CLIPS))
        sounds[word] = clips
        total += len(clips)
    take("}")
    if items[at][0]:
        raise BadList("line %d: text after the end of the list" % items[at][1])
    if not sounds:
        raise BadList("the list is empty")
    if total > MAX_ALL_CLIPS:
        raise BadList("%d files, it can have %d" % (total, MAX_ALL_CLIPS))
    return sounds


class Shop:
    """The table and the sizes in titan-saysounds/sounds.sp."""

    def __init__(self, source):
        source = source.replace("\r\n", "\n")

        def rows(name):
            body = source[source.index(name + "[][] ="):]
            return [row.split("|") for row in re.findall(r'^\t"(.+)",?$', body[:body.index("};")], re.M)]

        def size(name):
            return int(re.search(r"^#define %s (\d+)$" % name, source, re.M).group(1))

        self.sounds = [tuple(row) for row in rows("s_sSoundRows")]
        self.clips = {}
        for slug, path in rows("s_sClipRows"):
            self.clips.setdefault(slug, []).append(path)
        self.max_sounds = size("SAY_SOUND_MAX")
        self.slug_len = size("SAY_SLUG_LEN")
        self.word_len = size("SAY_WORD_LEN")


def merge(listed, shop, files):
    """[(slug, name, word, clips)] for the plugin: the shop's sounds, then the new words of the list."""
    for word, clips in listed.items():
        for path in clips:
            if path not in files:
                raise BadList("%r: TF2 has no sound/%s" % (word, path))
    merged = [(slug, name, word, listed.get(word, shop.clips[slug])) for slug, name, word in shop.sounds]
    slugs = {slug: word for slug, _, word in shop.sounds}
    for word, clips in listed.items():
        if word in slugs.values():
            continue
        slug = re.sub(r"[^a-z0-9]+", "_", word).strip("_")
        if not slug:
            raise BadList("%r has no letter or number" % word)
        if slug in slugs:
            raise BadList("%r and %r are too much alike" % (word, slugs[slug]))
        # A slug is never longer than its word; the name is the word without its stars.
        if len(word) >= min(shop.word_len, shop.slug_len):
            raise BadList("%r is too long: %d characters is the most" % (word, min(shop.word_len, shop.slug_len) - 1))
        name = " ".join(part[:1].upper() + part[1:] for part in word.replace("*", "").split())
        slugs[slug] = word
        merged.append((slug, name, word, clips))
    if len(merged) > shop.max_sounds:
        raise BadList("%d sounds with those of the shop, the plugin has room for %d" % (len(merged), shop.max_sounds))
    return merged


def report(listed, shop):
    sold = {word for _, _, word in shop.sounds}
    fresh = [word for word in listed if word not in sold]
    if fresh:
        say("notice", "no shop item, so these play only while titan_saysounds_must_own is 0: %s" % ", ".join(fresh))
    kept = sorted(sold - set(listed))
    if kept:
        say("notice", "sold in the shop but not in the list, they stay as they are: %s" % ", ".join(kept))


def include_text(commit, merged):
    """The table as titan-saysounds/sounds.sp has it. Not static: a static of an include is hidden from
    the plugin. Not a bare const either: the compiler takes that for one number."""
    def table(name, rows):
        return "stock const char %s[][] =\n{\n%s\n};\n" % (name, ",\n".join('\t"%s"' % "|".join(row) for row in rows))

    return "\n".join((
        "// Made by game/scripts/saysounds.py from titantf/Saysounds %s." % commit,
        "#define TITAN_SAYSOUNDS_LIST",
        table("s_sSoundRows", [(slug, name, word) for slug, name, word, _ in merged]),
        table("s_sClipRows", [(slug, path) for slug, _, _, clips in merged for path in clips])))


def retry(what, read):
    for left in reversed(range(TRIES)):
        try:
            return read()
        except (OSError, http.client.HTTPException, subprocess.SubprocessError) as error:
            if not left:
                raise Unreadable("%s: %s" % (what, error)) from error
            time.sleep(3)


def download(url):
    with urllib.request.urlopen(url, timeout=30) as answer:
        raw = answer.read(LISTING_MAX_BYTES + 1)
    if len(raw) > LISTING_MAX_BYTES:
        raise Unreadable("%s is too large" % url)
    return raw.decode("utf-8", "replace")


def game_files(shop):
    """Every sound file of TF2, relative to sound/. A list that misses known files says nothing about others."""
    files = set()
    for url in LISTINGS:
        files.update(LISTING_RE.findall(retry(url, lambda url=url: download(url))))
    lost = sorted({path for clips in shop.clips.values() for path in clips} - files)
    if len(files) < LISTING_MIN or lost:
        raise Unreadable("the list of TF2's sound files is not whole: %d files, missing %s"
                         % (len(files), ", ".join(lost[:5]) or "none of the shop's"))
    return files


def git(folder, *args):
    # Run from a git hook, GIT_DIR and others would point at titan's own repository.
    env = {name: value for name, value in os.environ.items() if not name.startswith("GIT_")}
    env["GIT_TERMINAL_PROMPT"] = "0"
    return subprocess.run(["git", *args], cwd=folder, env=env, check=True, timeout=120, stdout=subprocess.PIPE).stdout


def merged_lists(folder):
    """[(commit, content or None)] of every change of the list on the main branch after BASE, newest first."""
    git(folder, "init", "-q", "--bare")
    retry("titantf/Saysounds", lambda: git(folder, "fetch", "-q", "--no-tags", REPO, BRANCH))
    try:
        git(folder, "merge-base", "--is-ancestor", BASE, "FETCH_HEAD")
        # --first-parent: a commit inside a merged pull request was never the list by itself.
        log = git(folder, "log", "--first-parent", "--format=%H", BASE + "..FETCH_HEAD", "--", FILE)
    except subprocess.SubprocessError as error:
        raise Unreadable("the history of titantf/Saysounds no longer has %s" % BASE) from error
    for commit in log.decode("ascii").split():
        try:
            yield commit, git(folder, "show", "%s:%s" % (commit, FILE))
        except subprocess.CalledProcessError:
            yield commit, None


def pick(shop):
    """(commit, merged table) of the newest good list, or (BASE, None): the table in sounds.sp."""
    files = None
    with tempfile.TemporaryDirectory() as folder:
        for commit, raw in merged_lists(folder):
            files = files or game_files(shop)
            try:
                if raw is None:
                    raise BadList("%s is gone" % FILE)
                listed = read_list(raw)
                merged = merge(listed, shop, files)
            except BadList as error:
                say("warning", "titantf/Saysounds %s is not used, the list before it stays: %s" % (commit[:12], error))
                continue
            report(listed, shop)
            return commit, merged
    return BASE, None


def main(argv):
    if len(argv) != (2 if argv[1:] == ["commit"] else 3) or argv[1] not in ("check", "commit", "build"):
        sys.exit("usage: saysounds.py check <saysounds.cfg> | commit | build <dir>")
    with open(SOUNDS_SP, encoding="utf-8") as f:
        shop = Shop(f.read())
    try:
        if argv[1] == "check":
            with open(argv[2], "rb") as f:
                listed = read_list(f.read(MAX_BYTES + 1))
            merged = merge(listed, shop, game_files(shop))
            report(listed, shop)
            print("%d sounds in the list, %d in the plugin: good" % (len(listed), len(merged)))
            return
        commit, merged = pick(shop)
    except (BadList, Unreadable) as error:
        say("error", error)
        sys.exit(1)
    if argv[1] == "commit":
        print(commit)
        return
    if merged:
        os.makedirs(os.path.join(argv[2], os.path.dirname(INCLUDE)), exist_ok=True)
        with open(os.path.join(argv[2], INCLUDE), "w", encoding="utf-8", newline="\n") as f:
            f.write(include_text(commit, merged))
    with open(os.path.join(argv[2], RECORD), "w", encoding="utf-8", newline="\n") as f:
        f.write(commit + "\n")
    say("notice", "say sounds of titantf/Saysounds %s" % commit[:12])


if __name__ == "__main__":
    main(sys.argv)
