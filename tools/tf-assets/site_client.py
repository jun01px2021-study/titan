"""The live site as the TF2 item data job talks to it (titantf/titan#1404):
its current files, its models and icons, and publishing. The job proves who it
is with a token GitHub signs for this one run, so no password is stored.
"""

import concurrent.futures
import gzip
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

SITE = "https://titan.tf"
PICTURES = "https://media.titan.tf/tf2"
AGENT = "tf2-item-data/1.0"
TIMEOUT = 60
TRIES = 4
# GitHub's token lasts five minutes.
TOKEN_SECONDS = 180
CHECK_BATCH = 200


class HttpError(Exception):
    def __init__(self, status, url, body=b""):
        super().__init__(f"HTTP {status} from {url}")
        self.status = status
        self.body = body


def _wait(error, attempt):
    after = error.headers.get("Retry-After", "") if isinstance(error, urllib.error.HTTPError) else ""
    time.sleep(min(int(after), 120) if after.isdigit() else 3 * 2**attempt)


def request(url, method="GET", data=None, headers=None):
    """The response's bytes. Tries again when the other side is busy or
    unreachable; any other answer but success is an HttpError."""
    call = urllib.request.Request(url, data=data, method=method, headers={"User-Agent": AGENT, **(headers or {})})
    for attempt in range(TRIES):
        try:
            with urllib.request.urlopen(call, timeout=TIMEOUT) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            body = error.read()
            if attempt == TRIES - 1 or not (error.code == 429 or error.code >= 500):
                raise HttpError(error.code, url, body) from None
            _wait(error, attempt)
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            if attempt == TRIES - 1:
                raise ConnectionError(f"{url} cannot be reached: {error}") from None
            _wait(error, attempt)
    raise AssertionError("unreachable")


def fetch_or_none(url, method="GET"):
    """The bytes, or None when the file is not there."""
    try:
        return request(url, method)
    except HttpError as error:
        if error.status == 404:
            return None
        raise


def live_file(name):
    """A data file as the site serves it now: the published one, else the asset folder's."""
    for url in (f"{SITE}/api/tf2-data/files/{name}", f"{SITE}/assets/tf/{name}"):
        data = fetch_or_none(url)
        if data is not None:
            return json.loads(data)
    raise FileNotFoundError(f"the site serves no {name}")


def on_site(paths):
    """Those of the asset folder's `paths` the site has."""

    def there(path):
        return fetch_or_none(f"{SITE}/assets/tf/{urllib.parse.quote(path)}", "HEAD") is not None

    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        return {path for path, found in zip(paths, pool.map(there, paths)) if found}


class Publisher:
    """The calls that need the token."""

    def __init__(self):
        self._token, self._until = "", 0.0

    def _auth(self):
        if time.monotonic() > self._until:
            ask = f"{os.environ['ACTIONS_ID_TOKEN_REQUEST_URL']}&audience={urllib.parse.quote(SITE, safe='')}"
            answer = request(ask, headers={"Authorization": f"Bearer {os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']}"})
            self._token = json.loads(answer)["value"]
            self._until = time.monotonic() + TOKEN_SECONDS
        return {"Authorization": f"Bearer {self._token}"}

    def post(self, path, value):
        body = gzip.compress(json.dumps(value, ensure_ascii=False).encode())
        headers = {"Content-Type": "application/json", "Content-Encoding": "gzip", **self._auth()}
        return json.loads(request(f"{SITE}/api/tf2-data/{path}", "POST", body, headers) or b"{}")

    def stored(self, paths):
        """{path: address} of the pictures the site already keeps."""
        missing = set()
        for start in range(0, len(paths), CHECK_BATCH):
            batch = [f"{path}.webp" for path in paths[start : start + CHECK_BATCH]]
            missing.update(self.post("pictures/check", {"paths": batch})["missing"])
        return {path: picture_url(path) for path in paths if f"{path}.webp" not in missing}

    def store(self, path, data):
        headers = {"Content-Type": "image/webp", **self._auth()}
        request(f"{SITE}/api/tf2-data/pictures/{urllib.parse.quote(path)}.webp", "PUT", data, headers)
        return picture_url(path)


def picture_url(path):
    return f"{PICTURES}/{urllib.parse.quote(path)}.webp"
