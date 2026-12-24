#!/bin/sh
# Builds the one Cloudflare Pages site for both apps: Curious Minds at the root, Little Knights at /little-knights/.
# usage: sh build-site.sh <curious-minds repo> <little-knights built app (chess dist/app)> <out dir>
set -e
CM="$1"; LK="$2"; OUT="$3"
rm -rf "$OUT"; mkdir -p "$OUT/little-knights"
(cd "$CM" && tar cf - --exclude=.git --exclude=.github --exclude=tools --exclude=README.md .) | (cd "$OUT" && tar xf -)
cp -r "$LK"/. "$OUT/little-knights/"
rm -f "$OUT/little-knights/README.md" "$OUT/little-knights/.nojekyll" "$OUT/.nojekyll"
cp "$CM/tools/move/move-in.html" "$OUT/"
cat > "$OUT/_headers" <<'H'
/voice/packs/*.vp
  Cache-Control: public, max-age=86400
/little-knights/voice/*
  Cache-Control: public, max-age=604800
/sfx/*
  Cache-Control: public, max-age=604800
/little-knights/sfx/*
  Cache-Control: public, max-age=604800
/fonts/*
  Cache-Control: public, max-age=31536000
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
H
echo "files: $(find "$OUT" -type f | wc -l)  size: $(du -sh "$OUT" | cut -f1)"
