"""Tests for data files and processing."""
import json
import os


class TestInstanceData:
    """Tests for the instance data files."""

    def test_chain_net_omw_exists(self):
        """Test that chain-net-omw.json exists."""
        path = 'instance/chain-net-omw.json'
        assert os.path.exists(path), f"Missing {path}"

    def test_chain_net_omw_valid_json(self):
        """Test that chain-net-omw.json is valid JSON."""
        with open('instance/chain-net-omw.json') as f:
            data = json.load(f)
        assert isinstance(data, dict)

    def test_chain_net_omw_has_english(self):
        """Test that chain-net-omw.json has English data."""
        with open('instance/chain-net-omw.json') as f:
            data = json.load(f)
        assert 'en' in data

    def test_chain_net_omw_has_lemmas(self):
        """Test that chain-net-omw.json has lemma entries."""
        with open('instance/chain-net-omw.json') as f:
            data = json.load(f)
        assert len(data['en']) > 0

    def test_araasac_ili_exists(self):
        """Test that araasac-ili.json exists."""
        path = 'instance/araasac-ili.json'
        assert os.path.exists(path), f"Missing {path}"

    def test_araasac_ili_valid_json(self):
        """Test that araasac-ili.json is valid JSON."""
        with open('instance/araasac-ili.json') as f:
            data = json.load(f)
        assert isinstance(data, dict)


class TestDataStructure:
    """Tests for data structure integrity."""

    def test_lemma_entry_structure(self):
        """Test that lemma entries have correct structure."""
        with open('instance/chain-net-omw.json') as f:
            data = json.load(f)

        # Get first lemma
        en_data = data['en']
        first_lemma = next(iter(en_data.keys()))
        lemma_data = en_data[first_lemma]

        # Should be a dict of from_sense -> to_sense -> type
        assert isinstance(lemma_data, dict)
        for from_sense, targets in lemma_data.items():
            assert isinstance(targets, dict)
            for to_sense, link_type in targets.items():
                assert link_type in ('metaphor', 'metonymy')

    def test_sense_ids_are_omw_format(self):
        """Test that sense IDs follow OMW format."""
        with open('instance/chain-net-omw.json') as f:
            data = json.load(f)

        en_data = data['en']
        first_lemma = next(iter(en_data.keys()))
        lemma_data = en_data[first_lemma]

        for sense_id in lemma_data.keys():
            # OMW sense IDs start with 'omw-en-'
            assert sense_id.startswith('omw-en-'), f"Invalid sense ID: {sense_id}"
