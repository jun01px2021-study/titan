"""Reads the names a popfile uses: icons, sounds, particles, models, tags, map
objects. For mvm_names.py; the site's own reader is packages/contracts/src/mvm.
"""

import collections
import re

_TOKEN = re.compile(r'//[^\n]*|"([^"]*)"|([{}])|([^\s{}"]+)')
# The characters TF2 reads off the front of a sound's name.
SOUND_MARKS = "*#@<>^)}$!?|("


def read_blocks(text):
    """KeyValues as a list of (key, text or list), with repeats and order."""
    root = []
    stack, key = [root], None
    for match in _TOKEN.finditer(text):
        quoted, brace, bare = match.groups()
        if brace == "{":
            block = []
            stack[-1].append((key or "", block))
            stack.append(block)
            key = None
        elif brace == "}":
            if len(stack) > 1:
                stack.pop()
            key = None
        elif quoted is not None or bare is not None:
            word = bare if quoted is None else quoted
            if bare and bare.startswith("[") and bare.endswith("]"):
                continue
            if key is None:
                key = word
            else:
                stack[-1].append((key, word))
                key = None
    return root


def walk(blocks, path=()):
    """Every (path of lower-case parents, key, value), parents first."""
    for key, value in blocks:
        yield path, key, value
        if isinstance(value, list):
            yield from walk(value, (*path, key.lower()))


def _kind(path, key, value):
    """What a line names, or None."""
    if value.endswith(".mdl"):
        return "model"
    if value.endswith((".wav", ".mp3")) or "sound" in key:
        return "sound"
    if "particle" in key or key == "effect_name":
        return "particle"
    if key == "target" and path and path[-1] != "path_track":
        return "target"
    return {"classicon": "icon", "startingpathtracknode": "path", "tag": "tag", "classname": "weapon"}.get(key)


def names_in(text):
    """Kind to the set of names, in lower case, that a popfile uses."""
    found = collections.defaultdict(set)
    for path, key, value in walk(read_blocks(text)):
        if isinstance(value, list):
            if len(path) >= 2 and path[-2] == "pointtemplates":
                found["entity"].add(key.lower())
            continue
        name = value.strip().lower().replace("\\", "/")
        kind = _kind(path, key.lower(), name)
        if kind == "sound":
            name = name.lstrip(SOUND_MARKS)
        if kind and name:
            found[kind].add(name)
    return found
