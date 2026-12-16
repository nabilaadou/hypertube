#!/bin/sh
set -eu
mkdir -p /fixture/data /tmp/transmission
printf 'Hypertube local BitTorrent test fixture.\n' > /fixture/data/sample.txt
transmission-create -p -t http://tracker:6969/announce -o /fixture/sample.torrent /fixture/data/sample.txt
exec transmission-cli -M -p 51413 -g /tmp/transmission -w /fixture/data /fixture/sample.torrent
