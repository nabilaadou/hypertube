"""Run the isolated Compose discovery demonstration."""

import asyncio
import secrets
import sys
import tempfile
import time
from pathlib import Path

from app.peers.pool import PeerPool
from app.peers.piece import PieceDownloadError
from app.storage.download import download_verified_file
from app.torrents.metadata import parse_metadata
from app.trackers.http import Peer, TrackerError, announce


async def download_from_peers(peers, metadata, peer_id):
    # A deliberately unreachable first candidate demonstrates connection failover.
    candidates = [Peer("127.0.0.1", 1)] + peers
    async with PeerPool(candidates, metadata, peer_id, connect_timeout=2) as pool:
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / "sample.txt"
            await download_verified_file(metadata, destination, pool.get_piece)
            if destination.read_bytes() != Path("/fixture/data/sample.txt").read_bytes():
                raise PieceDownloadError("Downloaded file differs from the fixture")
            if candidates[0] not in pool.failed:
                raise PieceDownloadError("Expected unreachable peer to be skipped")
            print("Skipped an unreachable peer and downloaded {} verified bytes across {} pieces".format(metadata.length, metadata.piece_count), flush=True)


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
        if len(peers) >= 2:
            print("Discovered {} seeders (announce interval: {} seconds)".format(len(peers), response.interval), flush=True)
            try:
                asyncio.run(download_from_peers(peers, metadata, peer_id))
            except PieceDownloadError as exc:
                print("Peer exchange failed: {}".format(exc), flush=True)
                time.sleep(2)
                continue
            return 0
        print("Waiting for both seeders to announce...", flush=True)
        time.sleep(2)
    print("Timed out waiting for a seeder", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
