#!/usr/bin/env sh
set -eu

#npm install

# Chromium for the Playwright end-to-end suite. Downloads into ~/.cache/ms-playwright, which does
# not survive a container rebuild, so it belongs here rather than in a one-off command.
npx playwright install --with-deps chromium
