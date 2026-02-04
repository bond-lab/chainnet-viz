#!/usr/bin/env python3
"""
Build static JSON files for GitHub Pages deployment.

Outputs:
- docs/data/chainnet.json - ChainNet metaphor/metonymy data with sense keys
- docs/data/senses.json - Pre-fetched sense data from OEWN
- docs/data/araasac-ili.json - ARASAAC pictogram mappings by ILI
"""

import json
import os
import time
import urllib.request
from collections import defaultdict

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
CHAINNET_DIR = os.path.join(ROOT_DIR, 'etc', 'ChainNet', 'data', 'chainnet_simple')
OUTPUT_DIR = os.path.join(ROOT_DIR, 'docs', 'data')

# Convert ChainNet sense key to OEWN format
def sense_key_to_oewn(sk):
    return sk.replace('::', '..').replace(':', '.')


def build_chainnet_json():
    """Build chainnet.json with sense keys."""
    chainnet = defaultdict(lambda: defaultdict(dict))
    all_sense_keys = set()

    # Load metaphor data
    metaphor_path = os.path.join(CHAINNET_DIR, 'chainnet_metaphor.json')
    with open(metaphor_path) as f:
        metaphor_data = json.load(f)

    for entry in metaphor_data['content']:
        lemma = entry['wordform']
        from_sk = entry['from_sense']
        to_sk = entry['to_sense']
        chainnet[lemma][from_sk][to_sk] = 'metaphor'
        all_sense_keys.add(from_sk)
        all_sense_keys.add(to_sk)

    # Load metonymy data
    metonymy_path = os.path.join(CHAINNET_DIR, 'chainnet_metonymy.json')
    with open(metonymy_path) as f:
        metonymy_data = json.load(f)

    for entry in metonymy_data['content']:
        lemma = entry['wordform']
        from_sk = entry['from_sense']
        to_sk = entry['to_sense']
        chainnet[lemma][from_sk][to_sk] = 'metonymy'
        all_sense_keys.add(from_sk)
        all_sense_keys.add(to_sk)

    return dict(chainnet), all_sense_keys


def fetch_oewn_lemma(lemma):
    """Fetch lemma data from en-word.net API."""
    url = f'https://en-word.net/json/lemma/{urllib.parse.quote(lemma)}'
    try:
        with urllib.request.urlopen(url, timeout=10) as response:
            return json.load(response)
    except Exception as e:
        print(f"  Error fetching {lemma}: {e}")
        return None


def build_senses_json(all_sense_keys):
    """Build senses.json by fetching data from OEWN."""
    senses = {}

    # Group sense keys by lemma
    lemma_sks = defaultdict(list)
    for sk in all_sense_keys:
        lemma = sk.split('%')[0]
        lemma_sks[lemma].append(sk)

    print(f"  Fetching data for {len(lemma_sks)} lemmas...")

    for i, (lemma, sks) in enumerate(lemma_sks.items()):
        if i % 100 == 0:
            print(f"  Progress: {i}/{len(lemma_sks)} lemmas")

        synsets = fetch_oewn_lemma(lemma)
        if not synsets:
            continue

        # Match sense keys
        for sk in sks:
            oewn_sk = sense_key_to_oewn(sk)
            for synset in synsets:
                for lemma_entry in synset.get('lemmas', []):
                    if lemma_entry.get('sense_key') == oewn_sk:
                        senses[sk] = {
                            'definition': synset.get('definition', ''),
                            'synonyms': [l['lemma'] for l in synset.get('lemmas', [])],
                            'ili': synset.get('ili', ''),
                            'id': synset.get('id', '')
                        }
                        break

        # Rate limit: 50ms between requests
        time.sleep(0.05)

    return senses


def copy_araasac_ili():
    """Copy ARASAAC ILI mapping."""
    source = os.path.join(ROOT_DIR, 'instance', 'araasac-ili.json')
    if os.path.exists(source):
        with open(source) as f:
            return json.load(f)
    return {}


def main():
    import urllib.parse

    # Create output directory
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    # Build chainnet.json and collect all sense keys
    print("Building chainnet.json...")
    chainnet, all_sense_keys = build_chainnet_json()
    chainnet_path = os.path.join(OUTPUT_DIR, 'chainnet.json')
    with open(chainnet_path, 'w') as f:
        json.dump(chainnet, f, separators=(',', ':'))
    print(f"  Wrote {chainnet_path} ({len(chainnet)} lemmas, {len(all_sense_keys)} senses)")

    # Build senses.json from OEWN
    print("Building senses.json (fetching from en-word.net)...")
    senses = build_senses_json(all_sense_keys)
    senses_path = os.path.join(OUTPUT_DIR, 'senses.json')
    with open(senses_path, 'w') as f:
        json.dump(senses, f, separators=(',', ':'))
    print(f"  Wrote {senses_path} ({len(senses)} senses)")

    # Copy ARASAAC ILI mapping
    print("Copying araasac-ili.json...")
    araasac = copy_araasac_ili()
    if araasac:
        araasac_path = os.path.join(OUTPUT_DIR, 'araasac-ili.json')
        with open(araasac_path, 'w') as f:
            json.dump(araasac, f, separators=(',', ':'))
        print(f"  Wrote {araasac_path} ({len(araasac)} ILIs)")

    print("Done!")


if __name__ == '__main__':
    main()
