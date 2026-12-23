"""Reads Hammer's .fgd files: every map object class with the inputs and
outputs it takes, those of its base classes included.

  read_fgd("bin/tf.fgd")["prop_dynamic"]["inputs"]   # ["SetParent", ...]
"""

import os
import re

_TEXT = re.compile(r'"[^"\n]*"')
_COMMENT = re.compile(r"//[^\n]*")
_INCLUDE = re.compile(r'^@include\s+"([^"]+)"', re.M)
_CLASS = re.compile(r"@(\w+Class)\b([^=]*)=\s*([\w.$]+)")
_BASE = re.compile(r"base\s*\(([^)]*)\)", re.I)
_PORT = re.compile(r"^\s*(input|output)\s+(\w+)", re.M | re.I)
_BRACKET = re.compile(r"[\[\]]")


def _body(text, start):
    """The text between the brackets that open at or after start."""
    depth, begin = 0, 0
    for match in _BRACKET.finditer(text, start):
        if match.group() == "[":
            begin = match.end() if depth == 0 else begin
            depth += 1
        else:
            depth -= 1
            if depth <= 0:
                return text[begin : match.start()]
    return ""


def _classes(path):
    with open(path, encoding="utf-8", errors="replace") as handle:
        source = handle.read()
    found = {}
    for name in _INCLUDE.findall(source):
        found.update(_classes(os.path.join(os.path.dirname(path), name)))
    # Descriptions can hold anything, brackets and equals signs too.
    text = _COMMENT.sub("", _TEXT.sub('""', source))
    for match in _CLASS.finditer(text):
        kind, head, name = match.groups()
        base = _BASE.search(head)
        ports = _PORT.findall(_body(text, match.end()))
        found[name.lower()] = {
            "bases": [part.strip().lower() for part in base.group(1).split(",")] if base else [],
            "inputs": [port for way, port in ports if way.lower() == "input"],
            "kind": kind,
            "outputs": [port for way, port in ports if way.lower() == "output"],
        }
    return found


def _all(classes, name, field, seen):
    if name in seen or name not in classes:
        return []
    seen.add(name)
    above = [port for base in classes[name]["bases"] for port in _all(classes, base, field, seen)]
    return [*above, *classes[name][field]]


def read_fgd(path):
    """Class name to {"kind", "inputs", "outputs"}, all in the file's own case."""
    classes = _classes(path)
    return {
        name: {
            "inputs": list(dict.fromkeys(_all(classes, name, "inputs", set()))),
            "kind": entry["kind"],
            "outputs": list(dict.fromkeys(_all(classes, name, "outputs", set()))),
        }
        for name, entry in classes.items()
    }
