#!/bin/bash

if [ -d ".venv" ]
then
    source .venv/bin/activate
    pip install -r requirements.txt
    gunicorn -w 4 --threads 1 wsgi:app
    #python3 wsgi.py
else
    python3 -m venv .venv
    source .venv/bin/activate
    python3 -m pip install --upgrade pip
    pip install -r requirements.txt
    gunicorn -w 4 --threads 1 wsgi:app
    #python3 wsgi.py
fi
