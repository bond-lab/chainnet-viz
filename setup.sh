#!/bin/bash
#
# Setup script for chainnet-viz
#
# This script:
# 1. Clones the ChainNet repository into etc/
# 2. Runs the conversion scripts to generate OMW-format JSON files
#

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=== ChainNet-Viz Setup ==="
echo

# Create etc directory if it doesn't exist
mkdir -p etc

# Clone ChainNet repository
if [ -d "etc/ChainNet" ]; then
    echo "ChainNet repository already exists in etc/ChainNet"
    echo "Updating..."
    cd etc/ChainNet && git pull && cd ../..
else
    echo "Cloning ChainNet repository..."
    git clone https://github.com/rowanhm/ChainNet.git etc/ChainNet
fi

# Check for ARASAAC data
if [ ! -f "etc/arasaac/en.json" ]; then
    echo
    echo "WARNING: ARASAAC data file (etc/arasaac/en.json) not found."
    echo "The ara2omw.py script requires ARASAAC pictogram data."
    echo "You can download it from: https://beta.arasaac.org/developers/api"
    echo "Place the English pictogram JSON file as etc/arasaac/en.json"
    echo
fi

# Set up Python virtual environment if needed
if [ ! -d ".venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv .venv
fi

echo "Activating virtual environment..."
source .venv/bin/activate

echo "Installing Python dependencies..."
pip install -q -r requirements.txt

# Download required WordNet data
echo
echo "Downloading WordNet data..."
python3 -c "import wn; wn.download('omw-en:1.4'); wn.download('omw-en31:1.4')"

# Run conversion scripts
echo
echo "Running conversion scripts..."

echo "Running cn2omw.py (ChainNet to OMW format)..."
cd scripts
python3 cn2omw.py
cd ..

if [ -f "etc/arasaac/en.json" ]; then
    echo "Running ara2omw.py (ARASAAC to OMW format)..."
    cd scripts
    python3 ara2omw.py
    cd ..
else
    echo "Skipping ara2omw.py (ARASAAC data not available)"
fi

# Copy generated files to instance directory
echo
echo "Setting up instance directory..."
mkdir -p instance

if [ -f "scripts/chain-net-omw.json" ]; then
    cp scripts/chain-net-omw.json instance/
    echo "Copied chain-net-omw.json to instance/"
fi

if [ -f "scripts/araasac-omw.json" ]; then
    cp scripts/araasac-omw.json instance/
    echo "Copied araasac-omw.json to instance/"
fi

if [ -f "scripts/araasac-ili.json" ]; then
    cp scripts/araasac-ili.json instance/
    echo "Copied araasac-ili.json to instance/"
fi

# Clean up generated files from scripts directory
rm -f scripts/chain-net-omw.json scripts/araasac-omw.json scripts/araasac-ili.json

echo
echo "=== Setup complete! ==="
echo
echo "To run the web application:"
echo "  ./run.sh"
