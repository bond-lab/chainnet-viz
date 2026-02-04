from collections import defaultdict as dd
import json
import wn
wn.download('omw-en31:1.4')
wn3=wn.Wordnet(lexicon='omw-en:1.4')
wn31=wn.Wordnet(lexicon='omw-en31:1.4')


cndir = '..' #Chainnet-viz root directory

lang = 'en'

with open(f'{cndir}/etc/arasaac/{lang}.json') as f:
  data = json.load(f)

ss2ara = dd(lambda: dd(set))
ili2ara = dd(lambda: dd(set))

def wn31to30(synset):
    try:
        ili = wn31.synset(f'omw-en31-{synset}').ili.id
    except:
        return None
    return wn3.synsets(ili=ili)[0]

def wn31toili(synset):
    try:
        ili = wn31.synset(f'omw-en31-{synset}').ili.id
    except:
        return None
    return ili


for entry in data:
  for k in  entry['keywords']:
    if (sss := entry['synsets']):
      for ss in sss:
          if (newss := wn31to30(ss)):
              ss2ara[newss.id][k['keyword']].add(entry['_id'])
          if (ili := wn31toili(ss)):
              ili2ara[ili][k['keyword']].add(entry['_id'])

def serialize_sets(obj):
 if isinstance(obj, set):
     return list(obj)
 return obj
          
with open('araasac-omw.json', 'w') as out:
    json.dump(ss2ara, out, indent = 2, default=serialize_sets)

with open('araasac-ili.json', 'w') as out:
    json.dump(ili2ara, out, indent = 2, default=serialize_sets)
