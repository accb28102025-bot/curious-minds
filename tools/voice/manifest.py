# Builds manifest.json ("who|sentence" -> mp3) from every line whose recording exists.
# usage: python3 manifest.py lines.json outdir
import json, sys, os, hashlib
lines_file, outdir = sys.argv[1], sys.argv[2]
def norm(t): return ' '.join(t.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').split()).lower()
have = set(os.listdir(outdir)); man = {}; miss = 0
for l in json.load(open(lines_file)):
    key = l['who'] + '|' + norm(l['key'])
    f = hashlib.sha1(key.encode()).hexdigest()[:12] + '.mp3'
    if f in have: man[key] = f
    else: miss += 1
json.dump(man, open(os.path.join(outdir, 'manifest.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
print('manifest', len(man), 'recorded,', miss, 'not yet')
