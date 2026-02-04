# ChainNet-Viz

A web application to visualize metaphors and metonyms from [ChainNet](https://github.com/rowanhm/ChainNet), with pictogram illustrations from [ARASAAC](https://arasaac.org/).

## Overview

ChainNet-Viz provides an interactive visualization of semantic relationships (metaphors and metonyms) between word senses. It uses:

- **ChainNet** - A database of regular polysemy patterns in English
- **Open Multilingual Wordnet (OMW)** - For sense definitions and relationships
- **ARASAAC** - Pictograms to illustrate word senses

## Setup

### Quick Start

```bash
./setup.sh
```

This script will:
1. Clone the ChainNet repository into `etc/ChainNet/`
2. Set up a Python virtual environment
3. Download required WordNet data
4. Run conversion scripts to generate the JSON data files

### ARASAAC Data (Optional)

For pictogram support, download the ARASAAC pictogram data and place it at:
```
etc/arasaac/en.json
```

You can obtain this from the [ARASAAC API](https://arasaac.org/developers/api).

### Manual Setup

```bash
# Create virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Clone ChainNet data
mkdir -p etc
git clone https://github.com/rowanhm/ChainNet.git etc/ChainNet

# Download WordNet data
python3 -c "import wn; wn.download('omw-en:1.4'); wn.download('omw-en31:1.4')"

# Generate JSON files
cd scripts
python3 cn2omw.py
python3 ara2omw.py  # requires ARASAAC data
cd ..

# Copy to instance directory
cp chain-net-omw.json araasac-ili.json instance/
```

## Running

### Development

```bash
./run.sh
```

Or manually:
```bash
source .venv/bin/activate
gunicorn -w 4 wsgi:app
```

Then visit http://localhost:8000/chainnet

### Production Deployment

For Apache with mod_wsgi, use `chainnet.wsgi`.

## Project Structure

```
chainnet-viz/
├── etc/                    # External data (gitignored)
│   ├── ChainNet/           # ChainNet repository
│   └── arasaac/            # ARASAAC pictogram data
├── instance/               # Flask instance data
│   ├── chain-net-omw.json  # Processed ChainNet data
│   └── araasac-ili.json    # Processed ARASAAC mappings
├── scripts/                # Data processing scripts
│   ├── cn2omw.py           # Convert ChainNet to OMW format
│   └── ara2omw.py          # Convert ARASAAC to OMW format
├── web/                    # Flask application
│   ├── __init__.py
│   ├── routes.py
│   ├── static/
│   └── templates/
├── setup.sh                # Setup script
├── run.sh                  # Run script
├── requirements.txt
└── wsgi.py
```

## API Endpoints

- `GET /chainnet` - Main visualization page
- `GET /api/lemma/<lemma>` - Get metaphor/metonymy links for a lemma
- `GET /api/sense/<sense_id>` - Get sense details (definition, synonyms, pictogram)

## License

ChainNet data is subject to its own license. See [ChainNet repository](https://github.com/rowanhm/ChainNet) for details.

ARASAAC pictograms are licensed under [CC BY-NC-SA](https://creativecommons.org/licenses/by-nc-sa/4.0/).
