# Site health: proving every card plays

The site must never offer a card that does not play. This folder holds the tools that
enforce that, and the rules that go with them.

## What counts as proof

Only a real browser, loading the deployed site, and reading the player state counts.

    videoWidth > 0            -> plays
    the YouTube iframe shown  -> youtube (cannot be verified from a server; leave it)
    the no-broadcast state    -> dead, remove it

Server-side checks (does the manifest answer, does the first segment answer) are a
screening heuristic only. They lie in both directions: a channel that answers can
still show no picture, and a channel that plays can fail the segment probe because
the first segment in the playlist has rolled off. Never remove a card on a
server-side reading alone.

## Hard rule: one page, sequential

Never parallelise the sweep. Three browser pages at once produced false negatives:
Al Jazeera and Al Hadath both read "no picture" with three pages running and both
played 1920x1080 when re-run one page at a time. One page, one channel at a time.
At about 8 seconds a channel, a full pass over ~310 channels takes 45-50 minutes,
which is two sessions.

## Egyptian add-back target list

The `egyptAudience` list in `FEATURED` still names the Egyptian channels that are no
longer in the catalog. It is the user's add-back checklist, and it is deliberately
left in place: DMC, ON E, CBC, Al Hayat TV, Sada El Balad, Extra News, ERTU 1, TeN,
Dream TV, Zamalek TV, Rotana Cinema Egypt, DMC Drama, CBC Drama, ON Drama, CBC Sofra,
El Mehwar. Treat it as the target list when looking for fresh sources, and add a
channel only while a source for it actually plays.

## The sweep

    node scripts/site-health/sweep_live.mjs

It reads the channel list straight out of `index.html`, opens the deployed site in a
mobile-sized browser, searches for each channel by name, opens it, waits 9 seconds
and records the player state. It appends one JSON line per channel to
`/tmp/elselk/live_sweep.jsonl` and skips anything already recorded there, so it
resumes where it stopped. A line named `__DONE__` means the pass is complete.

The whole site is ~310 channels and a full pass takes roughly 90 minutes of
continuous browser time, so it normally spans several sessions.

Run it one page at a time. Three browser pages in parallel produced false negatives on
the deployed site: Al Jazeera and Al Hadath both read "no picture" while three pages were
playing, and both played at 1920x1080 when re-run alone. The machine has one CPU and the
video decoder is software, so parallel pages starve each other. Sequential, a pass runs
about 8 seconds a channel.

## Removing a channel

Follow the convention already in the repo:

1. Append the full channel record to `scripts/removed-channels.json` with a `reason`
   that states what was observed, plus `archived_at` and an `attempts` entry.
2. Remove the entry from `CHANNELS` in `index.html` and from any `FEATURED` list.
3. Delete its logo only if nothing else references it.
4. `node --check` the extracted inline script before committing.
5. Commit, push, wait for GitHub Pages, then re-open the deployed site and confirm
   the card is gone and the rest still play.

## Adding a channel

Nothing goes up unless it played in the browser during the same session. Arabic
channels should come from Arabic-market sources. Streams that wrap every segment in
an ad beacon, or come from a FAST advertising platform, do not play for the user in
Egypt even when they play here; see the notes in `removed-channels.json`.

## YouTube-based cards

Some Arabic channels are carried as YouTube live embeds (`yt` for a video id, `ytc`
for a channel id). They cannot be verified from a server: the embed only works in a
real browser. For the Egyptian set, check the official channel's live page
(`https://www.youtube.com/channel/<id>/live`) and only add a card while that channel
is actually broadcasting.

Verifying an embed from a plain headless browser does not work, and its failure is not
evidence the channel is off air: loading the embed directly returns YouTube "Error 153
player configuration error", and loading it with the site as referrer returns "Sign in
to confirm you're not a bot". Do not remove a YouTube-only card on either reading. Use
the cloud browser on the user's own signed-in profile, where that wall does not appear.

## Coordination

Only one pass may run at a time, because two passes would race on commits. The task
agent that owns the current window says so in its report; do not start a pass while
another is mid-flight.
