# Recorded voices for Curious Minds

Every fixed line in the lessons is recorded in advance with Kokoro (free, open source, Apache-2.0), one voice per character.
The recordings never include the child's name: lines like "Well done, {name}!" are recorded as "Well done!".

- `harvest-cm.cjs` collects the sentences from `content/` and the app code into `cm-lines.json`, with a speaker and a batch (tier):
  0 = app lines, 1 = lessons 1–3 of every module and the first 2 weeks of "why", 2 = lessons 4–10 and more "why", 3 = the rest.
- `cm-voices.json` says which Kokoro voice each character uses.
- `gen2.py` records the lines (skips any already recorded). `pack.py` builds the per-lesson packs (and `--unpack` gets single clips back).
- `.github/workflows/voice.yml` does the recording on GitHub's free runners in 20 parts. To run it, put the highest batch number
  to record in `tools/voice/run.txt` and push. The workflow packs every clip into one file per lesson in `voice/packs/` (see `pack.py`) and commits the packs.
- Clips are 32 kb/s (they were 40): GitHub Pages sites have a 1 GB limit, and all the packs together are about 0.8 GB. Keep new recordings at 32.
- `sfx.py` makes the sound effects in `sfx/`.

Run again after lessons change: `node tools/voice/harvest-cm.cjs . tools/voice/cm-lines.json`, then bump `run.txt`.
