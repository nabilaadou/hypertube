"""Run the isolated Compose discovery demonstration."""

import asyncio
import secrets
import sys
import tempfile
import time
from pathlib import Path

from app.peers.handshake import PeerHandshakeError, open_peer
from app.peers.messages import PeerMessageError, wait_until_ready
from app.peers.piece import PieceDownloadError
from app.storage.download import download_file
from app.torrents.metadata import parse_metadata
from app.trackers.http import TrackerError, announce


async def check_peer(peer, metadata, peer_id):
    async with open_peer(peer.host, peer.port, bytes.fromhex(metadata.info_hash), peer_id) as (reader, writer, handshake):
        print("Peer handshake succeeded; remote peer ID: {}".format(handshake.peer_id.hex()), flush=True)
        state = await wait_until_ready(reader, writer, metadata.piece_count)
        print("Peer unchoked us and has {} piece(s)".format(len(state.available)), flush=True)
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / "sample.txt"
            await download_file(reader, writer, state, metadata, destination)
            if destination.read_bytes() != Path("/fixture/data/sample.txt").read_bytes():
                raise PieceDownloadError("Downloaded file differs from the fixture")
            print("Downloaded and verified {} bytes across {} pieces matching the fixture".format(metadata.length, metadata.piece_count), flush=True)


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
                asyncio.run(check_peer(peers[0], metadata, peer_id))
            except (PeerHandshakeError, PeerMessageError, PieceDownloadError) as exc:
                print("Peer exchange failed: {}".format(exc), flush=True)
                time.sleep(2)
                continue
            return 0
        print("Waiting for seeder to announce...", flush=True)
        time.sleep(2)
    print("Timed out waiting for a seeder", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
