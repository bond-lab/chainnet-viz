"""Tests for web routes."""
import json


class TestIndexPage:
    """Tests for the home page."""

    def test_index_page_loads(self, client):
        """Test that the index page returns 200."""
        response = client.get('/')
        assert response.status_code == 200

    def test_index_page_contains_title(self, client):
        """Test that the page contains the expected title."""
        response = client.get('/')
        assert b'ChainNet Visualizer' in response.data

    def test_index_page_links_to_visualizer(self, client):
        """Test that the page links to the visualizer."""
        response = client.get('/')
        assert b'/chainnet' in response.data

    def test_index_page_acknowledges_sources(self, client):
        """Test that the page acknowledges data sources."""
        response = client.get('/')
        assert b'ChainNet' in response.data
        assert b'ARASAAC' in response.data
        assert b'Wordnet' in response.data or b'OMW' in response.data


class TestChainnetPage:
    """Tests for the main visualization page."""

    def test_chainnet_page_loads(self, client):
        """Test that the chainnet page returns 200."""
        response = client.get('/chainnet')
        assert response.status_code == 200

    def test_chainnet_page_contains_title(self, client):
        """Test that the page contains the expected title."""
        response = client.get('/chainnet')
        assert b'ChainNet Visualization' in response.data

    def test_chainnet_page_has_input_form(self, client):
        """Test that the page has the lemma input form."""
        response = client.get('/chainnet')
        assert b'lemmaInput' in response.data
        assert b'fetchButton' in response.data


class TestLemmaAPI:
    """Tests for the lemma API endpoint."""

    def test_lemma_with_data_returns_200(self, client):
        """Test that a valid lemma returns 200."""
        response = client.get('/api/lemma/chestnut')
        assert response.status_code == 200

    def test_lemma_returns_json(self, client):
        """Test that the response is JSON."""
        response = client.get('/api/lemma/chestnut')
        assert response.content_type == 'application/json'

    def test_lemma_response_structure(self, client):
        """Test that the response has nodes and links."""
        response = client.get('/api/lemma/chestnut')
        data = json.loads(response.data)
        assert 'nodes' in data
        assert 'links' in data
        assert isinstance(data['nodes'], list)
        assert isinstance(data['links'], list)

    def test_lemma_chestnut_has_metaphor(self, client):
        """Test that chestnut returns metaphor data."""
        response = client.get('/api/lemma/chestnut')
        data = json.loads(response.data)
        # Check that there's at least one metaphor link
        link_types = [link[2] for link in data['links']]
        assert 'metaphor' in link_types

    def test_lemma_chestnut_has_metonymy(self, client):
        """Test that chestnut returns metonymy data."""
        response = client.get('/api/lemma/chestnut')
        data = json.loads(response.data)
        # Check that there's at least one metonymy link
        link_types = [link[2] for link in data['links']]
        assert 'metonymy' in link_types

    def test_unknown_lemma_returns_empty(self, client):
        """Test that an unknown lemma returns empty lists."""
        response = client.get('/api/lemma/xyznonexistent')
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data['nodes'] == []
        assert data['links'] == []


class TestSenseAPI:
    """Tests for the sense API endpoint."""

    def test_sense_returns_200(self, client):
        """Test that a valid sense ID returns 200."""
        # First get a valid sense ID from the lemma API
        lemma_response = client.get('/api/lemma/chestnut')
        lemma_data = json.loads(lemma_response.data)
        if lemma_data['nodes']:
            sense_id = lemma_data['nodes'][0]
            response = client.get(f'/api/sense/{sense_id}')
            assert response.status_code == 200

    def test_sense_response_structure(self, client):
        """Test that sense response has expected fields."""
        lemma_response = client.get('/api/lemma/chestnut')
        lemma_data = json.loads(lemma_response.data)
        if lemma_data['nodes']:
            sense_id = lemma_data['nodes'][0]
            response = client.get(f'/api/sense/{sense_id}')
            data = json.loads(response.data)
            assert 'definition' in data
            assert 'synonyms' in data
            assert 'synset' in data
