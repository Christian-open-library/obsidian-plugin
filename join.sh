#!/bin/bash
# Joins src/ into main.js, the file Obsidian loads. There is no other build step.
cd "$(dirname "$0")"
parts=(); for f in spanish edition packs library copy view frame shelf outside live places catalog leaf guides sermon photo-code photo owned notes marks highlights ticks takeback menus links study touch tablet zoom bibles match mybibles bringbible biblenotes pages online services myhelps webster pdfs pdfpage ownfirst ideas news synced setup; do [ -f "src/$f.js" ] && parts+=("src/$f.js"); done
cat "${parts[@]}" > main.js && node --check main.js && echo "main.js joined"
