#!/usr/bin/env python3
"""Refresh each channel's current YouTube live video id in index.html.

For every channel that has a YouTube channel id (field "ytc") this asks YouTube
for the channel's current live broadcast and stores its 11-character video id in
"yt". Channels that are not broadcasting at the moment get an empty "yt", so the
site can say so plainly instead of showing a broken player.

Free: no API key, no quota, plain HTTP.
"""
import json
import re
import sys
import urllib.error
import urllib.request

INDEX = "index.html"
UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
      "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
VIDEO_RE = re.compile(r'"videoId":"([A-Za-z0-9_-]{11})"')
CHANNEL_RE = re.compile(r'^UC[A-Za-z0-9_-]{22}$')
VIDEO_ONLY_RE = re.compile(r'^[A-Za-z0-9_-]{11}$')


def fetch(url, timeout=20):
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept-Language": "en-US,en;q=0.9",
        "Accept": "text/html,application/xhtml+xml",
    })
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(600000).decode("utf-8", "ignore")


def live_video_id(channel_id):
    """Return the video id of the channel's current live broadcast, or ''."""
    try:
        html = fetch("https://www.youtube.com/channel/%s/live" % channel_id)
    except Exception as exc:  # network hiccup: keep whatever we had
        print("  ! %s: %s" % (channel_id, exc), file=sys.stderr)
        return None
    m = VIDEO_RE.search(html)
    return m.group(1) if m else ""


def embeddable(video_id):
    """oEmbed returns 200 only when the video exists and allows embedding."""
    try:
        fetch("https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=" + video_id)
        return True
    except urllib.error.HTTPError as exc:
        return exc.code not in (401, 403, 404)
    except Exception:
        return True


def main():
    html = open(INDEX, encoding="utf-8").read()
    m = re.search(r"const CHANNELS = (\[.*?\]);", html, re.S)
    if not m:
        sys.exit("CHANNELS not found in %s" % INDEX)
    channels = json.loads(m.group(1))

    changed = 0
    for ch in channels:
        yt = (ch.get("yt") or "").strip()
        ytc = (ch.get("ytc") or "").strip()

        # migrate a channel id that was stored in "yt"
        if not ytc and CHANNEL_RE.match(yt):
            ytc = ch["ytc"] = yt
            yt = ""

        if ytc:
            vid = live_video_id(ytc)
            if vid is None:          # network error, leave untouched
                continue
            if vid and not embeddable(vid):
                vid = ""
        elif VIDEO_ONLY_RE.match(yt):
            # no channel id to re-resolve: drop the id once it stops embedding
            vid = yt if embeddable(yt) else ""
        else:
            continue

        if vid != yt:
            ch["yt"] = vid
            changed += 1
            print("%-32s %s" % (ch["name"], vid or "(not live)"))

    if changed:
        new = html[:m.start()] + "const CHANNELS = " + json.dumps(channels, ensure_ascii=False) + ";" + html[m.end():]
        open(INDEX, "w", encoding="utf-8").write(new)
    print("updated %d channel(s)" % changed)


if __name__ == "__main__":
    main()
