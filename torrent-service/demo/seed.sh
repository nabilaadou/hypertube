#!/bin/sh
set -eu
mkdir -p /fixture/data /tmp/transmission
awk 'BEGIN { for (i = 0; i < 3000; i++) print "Hypertube local BitTorrent test fixture." }' > /fixture/data/sample.txt
rm -f /fixture/sample.torrent /fixture/sample.torrent.tmp
transmission-create -p -s 32 -t http://tracker:6969/announce -o /fixture/sample.torrent.tmp /fixture/data/sample.txt
chmod 644 /fixture/sample.torrent.tmp
mv /fixture/sample.torrent.tmp /fixture/sample.torrent
exec transmission-cli -M -p 51413 -g /tmp/transmission -w /fixture/data /fixture/sample.torrent
