#!/bin/sh
# Copies the project to the persistent shared folder (excluding caches and node_modules).
set -e
SRC=/home/user/cot
DST=/mnt/project-files/chess-openings-trainer
mkdir -p "$DST"
cd "$SRC"
tar --exclude=node_modules --exclude='tools/.evalcache*' --exclude='test-results' -cf - . | (cd "$DST" && tar -xf -)
# keep the eval cache too, it saves hours of engine time
[ -f tools/.evalcache.json ] && cp tools/.evalcache.json "$DST/tools/.evalcache.json" || true
echo "synced $(date -u +%H:%M:%S)"
