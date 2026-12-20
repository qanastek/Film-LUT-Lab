#!/bin/bash
# Double-click this file to start Film LUT Lab. It opens the app in your browser.
# Keep the Terminal window open while you use the app; close it (or press Ctrl+C) to stop.
cd "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
  echo "Film LUT Lab needs python3. Install Apple's command line tools with:  xcode-select --install"
  read -r -p "Press Return to close."
  exit 1
fi
exec python3 serve.py
