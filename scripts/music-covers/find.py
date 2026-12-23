"""Finds the releases a music item's song came out on (titantf/titan#1736).

Reads MusicBrainz's canonical data dump (CC0, commercial use allowed; its web
service is not) as a tar stream on stdin, so nothing big touches the disk, and
prints one TSV line per candidate: song, artist, recording, release, release
group. A person picks the match; a guess is never taken.

    curl <dump> | zstd -dc --long=31 | python3 find.py songs.tsv > found.tsv
"""

import csv
import re
import subprocess
import sys
import tarfile
import unicodedata


def read_songs(path):
    """One song a line: name, titles, artists, releases."""
    songs = []
    with open(path, encoding="utf8") as lines:
        for line in lines:
            if line.startswith("#") or not line.strip():
                continue
            name, *lists = line.rstrip("\n").split("\t")
            lists = [[part for part in text.split(" | ") if part] for text in lists]
            titles, artists, releases = (lists + [[], []])[:3]
            songs.append(
                {
                    "song": name,
                    "titles": titles,
                    "artists": artists,
                    "releases": releases,
                }
            )
    return songs


def key(text):
    """Letters and digits only, without case or accents."""
    text = unicodedata.normalize("NFKD", text).casefold()
    return "".join(c for c in text if c.isalnum())


def ascii_key(text):
    return re.sub(r"[^a-z0-9]", "", key(text))


def wanted(song, artist, recording, release):
    """A song matches by title and artist, or by title and soundtrack."""
    name = key(recording)
    if not any(name.startswith(key(t)) for t in song["titles"]):
        return False
    who, where = key(artist), key(release)
    return any(key(a) in who for a in song["artists"]) or any(
        key(r) in where for r in song["releases"]
    )


def patterns(songs):
    """The dump's lookup column is plain ASCII; other scripts match as written."""
    found = set()
    for song in songs:
        for title in song["titles"]:
            plain = ascii_key(title)
            found.add(plain if len(plain) == len(key(title)) else title)
    return sorted(found)


def matches(lines, songs):
    for row in csv.reader(lines):
        if len(row) < 10:
            continue
        artist, release_id, release, recording = row[3], row[4], row[5], row[7]
        for song in songs:
            if wanted(song, artist, recording, release):
                yield song["song"], artist, recording, release, release_id


def pour(member, out):
    while chunk := member.read(1 << 22):
        out.write(chunk)


def release_groups(releases):
    """release,canonical release,release group: only the rows asked for."""
    with open("releases.csv", encoding="utf8") as lines:
        rows = (line.rstrip().split(",") for line in lines)
        return {row[0]: row[2] for row in rows if row[0] in releases}


def scan(member, songs):
    """grep drops nearly every line before Python has to read it."""
    with open("patterns.txt", "w", encoding="utf8") as out:
        out.write("\n".join(patterns(songs)) + "\n")
    with open("lines.csv", "wb") as out:
        grep = subprocess.Popen(
            ["grep", "-aFf", "patterns.txt"],
            stdin=subprocess.PIPE,
            stdout=out,
            env={"LC_ALL": "C", "PATH": "/usr/bin:/bin"},
        )
        pour(member, grep.stdin)
        grep.stdin.close()
        if grep.wait() > 1:
            sys.exit("grep failed")
    with open("lines.csv", encoding="utf8", newline="") as lines:
        return sorted(set(matches(lines, songs)))


def main():
    songs = read_songs(sys.argv[1])
    found = []
    with tarfile.open(fileobj=sys.stdin.buffer, mode="r|") as tar:
        for entry in tar:
            if entry.name.endswith("canonical_musicbrainz_data.csv"):
                found = scan(tar.extractfile(entry), songs)
            elif entry.name.endswith("canonical_release_redirect.csv"):
                with open("releases.csv", "wb") as copy:
                    pour(tar.extractfile(entry), copy)
    groups = release_groups({row[-1] for row in found})
    out = csv.writer(sys.stdout, delimiter="\t", lineterminator="\n")
    for *names, release in found:
        out.writerow([*names, release, groups.get(release, "")])
    print(len(found), "candidates", file=sys.stderr)


if __name__ == "__main__":
    main()
