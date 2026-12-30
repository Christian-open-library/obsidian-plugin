#!/bin/bash
# Joins src/ into main.js, the file Obsidian loads. There is no other build step.
cd "$(dirname "$0")"
parts=(); for f in edition packs library copy view frame shelf outside live catalog guides photo-code photo owned notes marks highlights menus links study touch tablet zoom bibles mybibles myhelps pdfs ownfirst ideas synced setup; do [ -f "src/$f.js" ] && parts+=("src/$f.js"); done
cat "${parts[@]}" > main.js && node --check main.js && echo "main.js joined"
