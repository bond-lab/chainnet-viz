#!/usr/bin/env python3
"""
Build static JSON files for GitHub Pages deployment.

Outputs:
- docs/data/chainnet.json - ChainNet metaphor/metonymy data with sense keys
- docs/data/araasac-ili.json - ARASAAC pictogram mappings by ILI
"""

import json
import os
from collections import defaultdict

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
CHAINNET_DIR = os.path.join(ROOT_DIR, 'etc', 'ChainNet', 'data', 'chainnet_simple')
OUTPUT_DIR = os.path.join(ROOT_DIR, 'docs', 'data')


def build_chainnet_json():
    """Build chainnet.json with sense keys."""

    # Structure: {lemma: {from_sense_key: {to_sense_key: type}}}
    chainnet = defaultdict(lambda: defaultdict(dict))

    # Load metaphor data
    metaphor_path = os.path.join(CHAINNET_DIR, 'chainnet_metaphor.json')
    with open(metaphor_path) as f:
        metaphor_data = json.load(f)

    for entry in metaphor_data['content']:
        lemma = entry['wordform']
        from_sk = entry['from_sense']
        to_sk = entry['to_sense']
        chainnet[lemma][from_sk][to_sk] = 'metaphor'

    # Load metonymy data
    metonymy_path = os.path.join(CHAINNET_DIR, 'chainnet_metonymy.json')
    with open(metonymy_path) as f:
        metonymy_data = json.load(f)

    for entry in metonymy_data['content']:
        lemma = entry['wordform']
        from_sk = entry['from_sense']
        to_sk = entry['to_sense']
        chainnet[lemma][from_sk][to_sk] = 'metonymy'

    return dict(chainnet)


def copy_araasac_ili():
    """Copy ARASAAC ILI mapping."""
    source = os.path.join(ROOT_DIR, 'instance', 'araasac-ili.json')
    if os.path.exists(source):
        with open(source) as f:
            return json.load(f)
    return {}


def main():
    # Create output directory
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    # Build and save chainnet.json
    print("Building chainnet.json...")
    chainnet = build_chainnet_json()
    chainnet_path = os.path.join(OUTPUT_DIR, 'chainnet.json')
    with open(chainnet_path, 'w') as f:
        json.dump(chainnet, f, separators=(',', ':'))  # Compact JSON
    print(f"  Wrote {chainnet_path} ({len(chainnet)} lemmas)")

    # Copy ARASAAC ILI mapping
    print("Copying araasac-ili.json...")
    araasac = copy_araasac_ili()
    if araasac:
        araasac_path = os.path.join(OUTPUT_DIR, 'araasac-ili.json')
        with open(araasac_path, 'w') as f:
            json.dump(araasac, f, separators=(',', ':'))  # Compact JSON
        print(f"  Wrote {araasac_path} ({len(araasac)} ILIs)")
    else:
        print("  No ARASAAC data found, skipping")

    print("Done!")


if __name__ == '__main__':
    main()
