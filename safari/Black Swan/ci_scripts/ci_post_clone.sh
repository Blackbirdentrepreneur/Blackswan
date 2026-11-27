#!/bin/sh
# Xcode Cloud: the project reads the extension from dist-safari/, which isn't in git (it's built).
# Build it right after Xcode Cloud clones the repo.
set -e
cd "$CI_PRIMARY_REPOSITORY_PATH"
curl -fsSL https://bun.sh/install | bash
export PATH="$HOME/.bun/bin:$PATH"
bun install --frozen-lockfile
bun scripts/build.ts --safari
