# Records lines with Kokoro (free, Apache-2.0), one voice per speaker. Skips files already made, so it can be stopped and restarted.
# usage: python3 gen2.py lines.json outdir voices.json [shard] [shards] [threads] [maxtier]
# Several shards can run side by side; build the manifest afterwards with manifest.py.
import json, sys, os, hashlib, subprocess, time
import numpy as np, soundfile as sf, onnxruntime as ort
from kokoro_onnx import Kokoro
lines_file, outdir, voices_json = sys.argv[1], sys.argv[2], sys.argv[3]
shard = int(sys.argv[4]) if len(sys.argv) > 4 else 0
shards = int(sys.argv[5]) if len(sys.argv) > 5 else 1
threads = int(sys.argv[6]) if len(sys.argv) > 6 else 0
maxtier = int(sys.argv[7]) if len(sys.argv) > 7 else 99
VOICES = json.load(open(voices_json))
os.makedirs(outdir, exist_ok=True)
so = ort.SessionOptions()
if threads: so.intra_op_num_threads = threads; so.inter_op_num_threads = 1
MD = os.environ.get('MODEL_DIR', '/home/user/tts')
MODEL = os.path.join(MD, os.environ.get('MODEL_FILE', 'kokoro.onnx'))
k = Kokoro.from_session(ort.InferenceSession(MODEL, so, providers=['CPUExecutionProvider']), os.path.join(MD, os.environ.get('VOICES_FILE', 'voices.bin')))
SKIP = os.environ.get('SKIP_DIR')  # clips already recorded elsewhere (for example the app's voice/ folder)
def norm(t): return ' '.join(t.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').split()).lower()
def fname(l): return hashlib.sha1((l['who'] + '|' + norm(l['key'])).encode()).hexdigest()[:12] + '.mp3'
lines = json.load(open(lines_file)); t0 = time.time(); made = 0; chars = 0
tmp = f'/tmp/line{shard}.wav'
for i, l in enumerate(lines):
    if i % shards != shard or l.get('tier', 0) > maxtier: continue
    dst = os.path.join(outdir, fname(l))
    if os.path.exists(dst) or (SKIP and os.path.exists(os.path.join(SKIP, fname(l)))): continue
    v = VOICES.get(l['who']) or VOICES['default']
    lang = v.get('lang') or ('en-us' if v['voice'].startswith('a') else 'en-gb')
    a, sr = k.create(l['say'], voice=v['voice'], speed=v.get('speed', 1.0), lang=lang)
    a = np.concatenate([np.zeros(int(sr * 0.05), dtype=a.dtype), a, np.zeros(int(sr * 0.08), dtype=a.dtype)])
    sf.write(tmp, a, sr)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp, '-ac', '1', '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', '40k', dst + '.part.mp3'], check=True)
    os.replace(dst + '.part.mp3', dst)
    made += 1; chars += len(l['say'])
    if made % 25 == 0: print(f'shard {shard}: line {i+1}/{len(lines)} made {made} ({chars} chars) in {time.time()-t0:.0f}s', flush=True)
print(f'shard {shard} DONE made {made} in {time.time()-t0:.0f}s', flush=True)
