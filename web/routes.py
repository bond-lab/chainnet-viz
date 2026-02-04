"""Route declaration."""
from flask import Blueprint, render_template, g, jsonify, current_app
import json
import wn

bp = Blueprint('main', __name__)

# Data will be loaded on first request
cn = None
ara = None


def load_data():
    """Load data files on first request."""
    global cn, ara
    if cn is None:
        with open(current_app.instance_path + '/chain-net-omw.json') as f:
            cn = json.load(f)
    if ara is None:
        with open(current_app.instance_path + '/araasac-ili.json') as f:
            ara = json.load(f)


@bp.before_app_request
def before_request():
    """Set up wn access and load data if needed."""
    load_data()
    if 'ewn' not in g:
        g.ewn = wn


@bp.teardown_app_request
def teardown_request(exception=None):
    """Clean up after request."""
    g.pop('ewn', None)


def get_lemma_data(lemma, lang='en'):
    """Get metaphor/metonymy links for a lemma."""
    senses = set()
    links = set()
    lcn = cn[lang]
    if lemma in lcn:
        for f in lcn[lemma]:
            senses.add(f)
            for t in lcn[lemma][f]:
                senses.add(t)
                links.add((f, t, lcn[lemma][f][t]))
    return list(senses), list(links)


def get_image(ili, lemma):
    """
    Return a picture URL from ARASAAC.
    If an ILI has no picture, try going up a level.
    """
    ara_id = ''
    if ili in ara:
        if lemma in ara[ili]:
            ara_id = ara[ili][lemma][0]
        else:
            ara_id = next(iter(ara[ili].values()))[0]
    else:
        synset = g.ewn.synsets(ili=ili)[0]
        if (hypes := synset.hypernyms()):
            for hype in hypes:
                if hype.ili.id in ara:
                    ara_id = next(iter(ara[hype.ili.id].values()))[0]
    if ara_id:
        return f'https://static.arasaac.org/pictograms/{ara_id}/{ara_id}_300.png'
    return None


@bp.route('/api/lemma/<lemma_id>')
def lemma_data(lemma_id):
    """API endpoint for lemma data."""
    nodes, edges = get_lemma_data(lemma_id)
    return jsonify({'nodes': nodes, 'links': edges})


@bp.route('/api/sense/<sense_id>')
def sense_data(sense_id):
    """API endpoint for sense data."""
    sense = g.ewn.sense(sense_id)
    synset = sense.synset()
    ili = synset.ili.id
    picture = get_image(ili, sense.word().lemma())
    data = {
        'synonyms': synset.lemmas(),
        'definition': synset.definition(),
        'picture': picture,
        'synset': synset.id,
    }
    return jsonify(data)


@bp.route('/')
def index():
    """Render the home page."""
    return render_template('index.html')


@bp.route('/chainnet')
def chainnet():
    """Render the main visualization page."""
    return render_template('chainnet.html')
