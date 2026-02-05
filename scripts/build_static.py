#!/usr/bin/env python3
"""
Build static JSON files for GitHub Pages deployment.

Outputs:
- docs/data/chainnet.json - ChainNet metaphor/metonymy data with sense keys
- docs/data/senses.json - Pre-fetched sense data from OEWN (using local wn library)
- docs/data/araasac-ili.json - ARASAAC pictogram mappings by ILI
"""

import json
import os
from collections import defaultdict

import wn

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
CHAINNET_DIR = os.path.join(ROOT_DIR, 'etc', 'ChainNet', 'data', 'chainnet_simple')
OUTPUT_DIR = os.path.join(ROOT_DIR, 'docs', 'data')

# Convert ChainNet sense key to OEWN format (for API)
def sense_key_to_oewn(sk):
    return sk.replace('::', '..').replace(':', '.')

# Convert ChainNet sense key to wn library format
def sense_key_to_wn(sk):
    # ChainNet: chestnut%1:13:00:: -> wn: oewn-chestnut__1.13.00..
    oewn_sk = sk.replace('::', '..').replace(':', '.')
    return f"oewn-{oewn_sk.replace('%', '__')}"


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


def build_senses_json(all_sense_keys):
    """Build senses.json using local wn library."""
    senses = {}
    en = wn.Wordnet('oewn:2024')

    print(f"  Processing {len(all_sense_keys)} sense keys...")

    for i, sk in enumerate(all_sense_keys):
        if i % 500 == 0:
            print(f"  Progress: {i}/{len(all_sense_keys)} senses")

        # Convert ChainNet sense key to wn library format
        wn_sk = sense_key_to_wn(sk)

        try:
            # Look up sense by sense key
            sense = en.sense(wn_sk)
            if sense:
                synset = sense.synset()
                entry = {
                    'definition': synset.definition() or '',
                    'synonyms': [s.word().lemma() for s in synset.senses()],
                    'ili': synset.ili.id if synset.ili else '',
                    'id': synset.id
                }
                # Add direct hypernym ILIs for image fallback
                hyper_ilis = []
                for h in synset.hypernyms():
                    if h.ili:
                        hyper_ilis.append(h.ili.id)
                if hyper_ilis:
                    entry['hypernym_ilis'] = hyper_ilis
                senses[sk] = entry
        except wn.Error:
            # Sense not found
            pass

    return senses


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

    # Build chainnet.json and collect all sense keys
    print("Building chainnet.json...")
    chainnet, all_sense_keys = build_chainnet_json()
    chainnet_path = os.path.join(OUTPUT_DIR, 'chainnet.json')
    with open(chainnet_path, 'w') as f:
        json.dump(chainnet, f, separators=(',', ':'))
    print(f"  Wrote {chainnet_path} ({len(chainnet)} lemmas, {len(all_sense_keys)} senses)")

    # Build senses.json from local OEWN
    print("Building senses.json (using local wn library)...")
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
