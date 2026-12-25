#!/bin/sh
# Renders the four drawn images to ../ at 2400x1600. Needs Google Chrome on macOS.
cd "$(dirname "$0")" || exit 1
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot(){ "$CH" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=2400,1600 --screenshot="$PWD/../$1.png" "file://$PWD/dots.html?$2" 2>/dev/null; }
shot 01-cover scene=cover
shot 02-delay-board scene=board
shot 03-trust-check scene=eye
shot 04-one-tap scene=tap
