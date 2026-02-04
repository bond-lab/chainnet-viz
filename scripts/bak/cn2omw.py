###
### read in metaphor and metonomy data
###
### output as a dictionary
###
### cn[lemma][from_sense][to_sense] = {ma|mo} #metaphor/metonomy
###
### where the senses are the OMW sense_ids.
###

import wn
import json
from collections import defaultdict as dd

cndir = '.' #Chainnet directory

cn = dd(lambda: dd(lambda: dd(str)))

ewn=wn.Wordnet(lexicon='omw-en:1.4')

log = open('cn2omw.log', 'w')

skey = dict()
for s in ewn.senses(pos='n'):
    #print (s.id, s.metadata()['identifier'])
    skey[s.metadata()['identifier']] = s.id

with open(f"{cndir}/data/chainnet_simple/chainnet_metaphor.json", "r") as fp:
    metaphor = json.load(fp)
    
for e in metaphor['content']:
    w = e['wordform']
    fr_s = e['from_sense']
    to_s = e['to_sense']
    cn[w][skey[fr_s]][skey[to_s]] = 'metaphor'
    
with open(f"{cndir}/data/chainnet_simple/chainnet_metonymy.json", "r") as fp:
    metonymy = json.load(fp)
   
for e in metonymy['content']:
    w = e['wordform']
    fr_s = e['from_sense']
    to_s = e['to_sense']
    cn[w][skey[fr_s]][skey[to_s]] = 'metonymy'

    
with open('chain-net-omw.json', 'w') as out:
    json.dump(cn, out, indent = 2)
