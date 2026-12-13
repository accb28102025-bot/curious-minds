# Packs the recorded clips into one file per lesson (voice/packs/<pack>.vp), so the whole app stays well under
# Cloudflare Pages' 20,000-file limit and a lesson's voice loads in one request.
# Pack format: b"VP1\n", 4-byte little-endian length N, N bytes of JSON {clipname: [offset, length]}, then the mp3 data.
# Offsets count from the start of the mp3 data. clipname = sha1(who|normalised sentence)[:12], as in gen2.py.
# usage: python3 pack.py lines.json clipsdir outdir
#        python3 pack.py --unpack packsdir clipsdir   (gets the single clips back, e.g. to record only what is missing)
import json, sys, os, hashlib, struct
if sys.argv[1] == '--unpack':
    src, dst = sys.argv[2], sys.argv[3]; os.makedirs(dst, exist_ok=True); n = 0
    for f in os.listdir(src) if os.path.isdir(src) else []:
        if not f.endswith('.vp'): continue
        b = open(os.path.join(src, f), 'rb').read(); hl = struct.unpack('<I', b[4:8])[0]; idx = json.loads(b[8:8 + hl]); base = 8 + hl
        for name, (o, l) in idx.items():
            out = os.path.join(dst, name + '.mp3')
            if not os.path.exists(out): open(out, 'wb').write(b[base + o: base + o + l]); n += 1
    print('unpacked', n, 'clips'); sys.exit(0)
lines_file, clips, outdir = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(outdir, exist_ok=True)
def norm(t): return ' '.join(t.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').split()).lower()
packs = {}
for l in json.load(open(lines_file)):
    n = hashlib.sha1((l['who'] + '|' + norm(l['key'])).encode()).hexdigest()[:12]
    if not os.path.exists(os.path.join(clips, n + '.mp3')): continue
    for p in l.get('packs') or ['app']: packs.setdefault(p, []).append(n)
total = 0; names = []
for p, ns in sorted(packs.items()):
    idx, data = {}, bytearray()
    for n in dict.fromkeys(ns):
        b = open(os.path.join(clips, n + '.mp3'), 'rb').read(); idx[n] = [len(data), len(b)]; data += b
    hdr = json.dumps(idx, separators=(',', ':')).encode()
    blob = b'VP1\n' + struct.pack('<I', len(hdr)) + hdr + bytes(data)
    assert len(blob) < 25 * 1024 * 1024, p
    open(os.path.join(outdir, p + '.vp'), 'wb').write(blob); total += len(blob); names.append(p)
json.dump(names, open(os.path.join(outdir, 'index.json'), 'w'), separators=(',', ':'))
print('packs', len(names), 'MB', round(total / 1e6, 1))
