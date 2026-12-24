# Makes the shared sound effects for both apps (our own synthesis, so no licence questions).
# usage: python3 sfx.py outdir
import sys, os, subprocess, numpy as np, soundfile as sf
SR = 44100
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(7)
def t(d): return np.arange(int(SR * d)) / SR
def env(n, a=0.004, decay=6.0):
    x = np.arange(n) / SR
    e = np.exp(-decay * x)
    k = int(SR * a)
    if k: e[:k] *= np.linspace(0, 1, k)
    return e
def mix(n, *parts):
    y = np.zeros(n)
    for at, s in parts:
        i = int(SR * at); s = s[: max(0, n - i)]; y[i:i + len(s)] += s
    return y
def bell(f, d=1.2, decay=4.0, bright=1.0):
    x = t(d); ps = [(1, 1), (2.0, .45 * bright), (3.01, .22 * bright), (4.2, .12 * bright), (5.43, .06 * bright)]
    y = sum(a * np.sin(2 * np.pi * f * r * x) * np.exp(-decay * r ** .5 * x) for r, a in ps)
    return y * env(len(x), .003, 0)
def marimba(f, d=.35):
    x = t(d); y = np.sin(2 * np.pi * f * x) * np.exp(-14 * x) + .35 * np.sin(2 * np.pi * f * 4 * x) * np.exp(-40 * x)
    return y * env(len(x), .002, 0)
def knock(f=180, d=.12):
    x = t(d); n = rng.standard_normal(len(x)) * np.exp(-60 * x) * .4
    return (np.sin(2 * np.pi * f * x * (1 + .5 * np.exp(-40 * x))) * np.exp(-30 * x) + n)
def noise_burst(d, lo=800, hi=6000, decay=8):
    x = t(d); n = rng.standard_normal(len(x)); F = np.fft.rfft(n); fr = np.fft.rfftfreq(len(n), 1 / SR)
    F[(fr < lo) | (fr > hi)] = 0; y = np.fft.irfft(F, len(n)); return y / (np.abs(y).max() + 1e-9) * np.exp(-decay * x)
def clap_crowd(d=1.6, density=90):
    n = int(SR * d); y = np.zeros(n)
    for _ in range(int(density * d)):
        at = rng.uniform(0, d - .05); c = noise_burst(.04, 900, 5000, 90) * rng.uniform(.2, .6); i = int(at * SR); y[i:i + len(c)] += c[: n - i]
    x = np.arange(n) / SR; return y * np.minimum(1, x / .15) * np.clip((d - x) / .6, 0, 1)
def gliss(f0, f1, d, kind='sine', decay=5):
    x = t(d); f = f0 * (f1 / f0) ** (x / d); ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) if kind == 'sine' else 2 / np.pi * np.arcsin(np.sin(ph))
    return y * env(len(x), .005, decay)
def sparkle(d=.9, n=14, lo=1800, hi=4200):
    y = np.zeros(int(SR * d))
    for i in range(n):
        at = i * (d * .7) / n + rng.uniform(0, .02); s = bell(rng.uniform(lo, hi), .25, 18, .4) * .25; k = int(at * SR); y[k:k + len(s)] += s[: len(y) - k]
    return y
N = lambda d: int(SR * d)
C5, E5, G5, C6, E6, G6 = 523.25, 659.25, 783.99, 1046.5, 1318.5, 1568
FX = {
    'tap': mix(N(.25), (0, marimba(880, .25) * .5)),
    'pop': mix(N(.2), (0, gliss(500, 1100, .09, decay=25) * .5), (0, noise_burst(.03, 2000, 8000, 120) * .15)),
    'good': mix(N(1.1), (0, bell(E6, 1.1, 5) * .35), (.09, bell(G6, 1.0, 5) * .3), (.0, marimba(C5, .3) * .25)),
    'bad': mix(N(.6), (0, gliss(330, 220, .32, 'tri', 7) * .35), (.16, gliss(260, 185, .38, 'tri', 7) * .3)),
    'star': mix(N(.8), (0, bell(1975, .6, 7, .6) * .3), (.07, bell(2637, .7, 7, .6) * .28), (0, sparkle(.6, 6) * .6)),
    'coin': mix(N(.7), (0, bell(1568, .15, 25) * .3), (.07, bell(2093, .6, 6) * .35)),
    'move': mix(N(.15), (0, knock(220, .12) * .45)),
    'capture': mix(N(.3), (0, knock(140, .2) * .55), (.05, knock(260, .12) * .35)),
    'whoosh': mix(N(.45), (0, noise_burst(.45, 400, 3500, 3) * np.sin(np.linspace(0, np.pi, N(.45))) * .35)),
    'done': mix(N(2.4), *[(i * .11, bell(f, 1.6, 3.2) * .26) for i, f in enumerate([C5, E5, G5, C6])],
                (.45, bell(E6, 1.4, 3) * .2), (.45, bell(G6, 1.4, 3) * .16), (.3, sparkle(1.2, 16) * .7), (.35, clap_crowd(1.9) * .22)),
    'win': mix(N(3.0), *[(i * .13, marimba(f, .3) * .35) for i, f in enumerate([C5, E5, G5])],
               (.42, bell(C6, 2.2, 2.2) * .3), (.42, bell(E6, 2.2, 2.2) * .22), (.42, bell(G5, 2.2, 2.2) * .22),
               (.5, sparkle(1.6, 22) * .8), (.55, clap_crowd(2.3, 140) * .3)),
    'chest': mix(N(1.4), (0, knock(120, .2) * .5), (.15, gliss(400, 1600, .4, decay=3) * .2), (.25, sparkle(1.0, 18, 2200, 5200) * .8)),
}
for name, y in FX.items():
    y = y / max(1e-9, np.abs(y).max()) * .89
    fade = min(len(y), N(.02)); y[-fade:] *= np.linspace(1, 0, fade)
    sf.write('/tmp/fx.wav', y.astype(np.float32), SR)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '/tmp/fx.wav', '-ac', '1', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '64k', os.path.join(out, name + '.mp3')], check=True)
    print(name, f'{len(y) / SR:.2f}s', os.path.getsize(os.path.join(out, name + '.mp3')))
