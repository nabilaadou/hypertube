"""Run the isolated Compose discovery demonstration."""

import asyncio
import secrets
import sys
import time
from pathlib import Path

from app.peers.handshake import PeerHandshakeError, handshake_with_peer
from app.torrents.metadata import parse_metadata
from app.trackers.http import TrackerError, announce


def main():
    torrent = Path("/fixture/sample.torrent")
    deadline = time.monotonic() + 90
    peer_id = b"-HT0001-" + secrets.token_bytes(12)
    while time.monotonic() < deadline:
        if not torrent.exists():
            time.sleep(1)
            continue
        metadata = parse_metadata(torrent.read_bytes())
        try:
            response = announce(metadata.announce, bytes.fromhex(metadata.info_hash), peer_id, 6881, metadata.length)
        except TrackerError as exc:
            print("Waiting for tracker: {}".format(exc), flush=True)
            time.sleep(2)
            continue
        # Transmission uses this fixed port; do not mistake our own announce for the seeder.
        peers = [peer for peer in response.peers if peer.port == 51413]
        if peers:
            print("Discovered seeder: {}:{} (announce interval: {} seconds)".format(peers[0].host, peers[0].port, response.interval), flush=True)
            try:
                handshake = asyncio.run(handshake_with_peer(peers[0].host, peers[0].port, bytes.fromhex(metadata.info_hash), peer_id))
            except PeerHandshakeError as exc:
                print("Waiting for peer handshake: {}".format(exc), flush=True)
                time.sleep(2)
                continue
            print("Peer handshake succeeded; remote peer ID: {}".format(handshake.peer_id.hex()), flush=True)
            return 0
        print("Waiting for seeder to announce...", flush=True)
        time.sleep(2)
    print("Timed out waiting for a seeder", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
