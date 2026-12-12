#!/usr/bin/env python3
"""Restore one exact archived occurrence by ID, or all absent records with --all.
Run from the repository root. Review the diff, then commit and deploy it.
"""
import argparse
import json
import re
from pathlib import Path


def main():
    args = argparse.ArgumentParser(description=__doc__)
    group = args.add_mutually_exclusive_group(required=True)
    group.add_argument('--id')
    group.add_argument('--all', action='store_true')
    opt = args.parse_args()
    records = json.loads(Path('scripts/removed-channels.json').read_text(encoding='utf-8'))
    index = Path('index.html')
    text = index.read_text(encoding='utf-8')
    marker = re.search(r'const CHANNELS = (\[.*?\]);', text, re.S)
    if not marker:
        raise SystemExit('Could not find the catalog in index.html')
    channels = json.loads(marker[1]); existing = {c['id'] for c in channels}
    requested = [r for r in records if opt.all or r['entry']['id'] == opt.id]
    if not requested:
        raise SystemExit('ID not found in the archive')
    added = 0
    for removed in requested:
        entry = removed['entry']
        if entry['id'] not in existing:
            channels.insert(min(removed['previous_index'], len(channels)),entry)
            existing.add(entry['id']); added += 1
    if added:
        data = json.dumps(channels,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
        temp = index.with_suffix('.restore.tmp'); temp.write_text(text[:marker.start(1)] + data + text[marker.end(1):], encoding='utf-8'); temp.replace(index)
    print(f'Restored {added}; {len(channels)} listed')

if __name__ == '__main__':
    main()
