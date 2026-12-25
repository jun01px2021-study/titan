"""A plugin release waits until the live site knows the events its plugins send (titantf/titan#2033).

A plugin is on the servers minutes after a push, the site up to half an hour later. titan-api drops an event the site does
not know, and what it stood for (XP, a refund) is lost. So a titan release names its event types in event-types.json
(game/scripts/event_types.py; its sha256 is under `extras` in the attested manifest.json), and plugin-pull.py asks the
site with this server's own key which types it knows, in GET /bootstrap, the list titan-api itself goes by. titan-api
reads that list again at every map start, the moment a staged plugin loads.
"""
import hashlib, json, re, urllib.error

import plugin_github as github
import plugin_uploads as uploads

ASSET = "event-types.json"
TYPE_RE = re.compile(r"[A-Za-z0-9._-]{1,96}")
MAX_LIST = 256 * 1024
MAX_BOOTSTRAP = 16 << 20


def sent(manifest, timeout):
    """The event types the release `manifest` (plugin_github.load) sends; none for a release without the list."""
    entry = next((x for x in manifest.get("extras") or [] if isinstance(x, dict) and x.get("asset") == ASSET), None)
    if entry is None:
        return set()
    data = github.get(f"{manifest['base']}/{ASSET}", MAX_LIST, timeout)
    if len(data) != entry.get("size") or hashlib.sha256(data).hexdigest() != entry.get("sha256"):
        raise ValueError(f"{ASSET}: size or sha256 does not match the manifest")
    types = json.loads(data)
    if not isinstance(types, list) or not all(isinstance(t, str) and TYPE_RE.fullmatch(t) for t in types):
        raise ValueError(f"{ASSET}: not a list of event types")
    return set(types)


def known(api):
    """The event types the live site takes from this server."""
    try:
        answer = json.loads(api.call("/bootstrap", MAX_BOOTSTRAP))
    except urllib.error.HTTPError as e:  # its own text: a 404 of GitHub means "nothing published"
        raise ValueError(f"the site did not say which events it knows: HTTP {e.code}") from None
    part = answer.get("api") if isinstance(answer, dict) else None
    events = part.get("events") if isinstance(part, dict) else None
    if not isinstance(events, dict) or not events:
        raise ValueError("the site did not say which events it knows")
    return set(events)


def unknown(manifest, sm, timeout):
    """The event types of this release that the site does not know yet. A server without a key sends no events."""
    types = sent(manifest, timeout)
    if not types:
        return []
    try:
        api = uploads.api_of(sm)
    except uploads.Refused:
        api = None
    return sorted(types - known(api)) if api else []
