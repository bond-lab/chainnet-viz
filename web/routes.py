"""Route declaration."""
from flask import current_app as app
from flask import render_template, g
from flask import jsonify
import json
import wn

# Load the metaphor links
with open(app.instance_path + '/chain-net-omw.json') as f:
    cn = json.load(f)
with open(app.instance_path + '/araasac-ili.json') as f:
    ara = json.load(f)

# Load the database in the global context (Flask `g` object)
@app.before_request
def before_request():
    # Set up wn access if it's not already initialized for the current request
    if 'ewn' not in g:
        g.ewn = wn #.Wordnet(lexicon='omw-en:1.4')

# Close the connection after each request
@app.teardown_request
def teardown_request(exception=None):
#    wn._db.close()  # Assuming `wn` has an internal db connection that can be closed
    g.pop('ewn', None)  # Clean up


def get_lemma_data(lemma, lang='en'):
    senses = set()
    links = set()
    lcn = cn[lang]
    print(lcn[lemma])
    if lemma in lcn:
        for f in lcn[lemma]:
            senses.add(f)
            for t in lcn[lemma][f]:
                senses.add(t)
                links.add((f, t, lcn[lemma][f][t]))
    return list(senses), list(links)


def get_image(ili, lemma):
    """
    return a picture from Araasac
    if an ili has no picture, try going up a level. 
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
            for hype in hypes:  ## take last one if many
                if hype.ili.id in ara:
                    ara_id = next(iter(ara[hype.ili.id].values()))[0]
    if ara_id:
        return f'https://static.arasaac.org/pictograms/{ara_id}/{ara_id}_300.png'
    else:
        return 


@app.route('/api/lemma/<lemma_id>')
def lemma_data(lemma_id):
    nodes, edges = get_lemma_data(lemma_id)
    return jsonify({'nodes': nodes, 'links': edges})


@app.route('/api/sense/<sense_id>')
def sense_data(sense_id):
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


# Route to render chainnet.html
@app.route('/chainnet')
def chainnet():
    return render_template('chainnet.html')
