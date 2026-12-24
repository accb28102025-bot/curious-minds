#!/bin/sh
# Cloudflare Pages build command for the one site (set in the Pages project):
#   build command:  sh tools/move/pages-build.sh      output directory: site
# Takes Little Knights from its own repo, on the same branch name when it exists, otherwise main.
set -e
B="${CF_PAGES_BRANCH:-main}"
rm -rf /tmp/lk
git clone --depth 1 -b "$B" https://github.com/accb28102025-bot/little-knights.git /tmp/lk 2>/dev/null || git clone --depth 1 https://github.com/accb28102025-bot/little-knights.git /tmp/lk
sh tools/move/build-site.sh . /tmp/lk /tmp/site
rm -rf site && mv /tmp/site site
