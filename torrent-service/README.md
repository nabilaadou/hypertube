# Torrent service

The service currently parses single-file BitTorrent v1 metadata. It supports an HTTP tracker announce and an outgoing peer handshake and initial availability and unchoke messages. It can download and verify a single-piece torrent in memory; it does not save downloaded files or stream video yet. The API is internal to the Docker Compose network and does not have its own authentication; do not expose it publicly.

From this directory, run locally with Python 3.9 or newer:

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -e '.[test]'
uvicorn app.main:app --reload
```

Run tests with `pytest`. The service starts with the rest of the stack via `make up`; other containers can reach it at `http://torrent-service:8000`. It is not connected to the Spring backend yet.

`GET /health` returns the health status. To inspect a torrent locally, send the raw `.torrent` file as the request body (maximum 2 MiB):

```sh
curl -H 'Content-Type: application/x-bittorrent' --data-binary @path/to/file.torrent http://localhost:8000/torrents/metadata
```

The response includes the single file's name, size, piece size, piece count, v1 info-hash, and tracker address when present. Multi-file and v2 torrents are rejected for now. A successful response describes metadata only; it does not establish whether peers or playable media are available.

## Local tracker discovery demo

The separate demo Compose stack uses an existing OpenTracker and Transmission seeder solely as isolated test tools. It generates a small private single-file torrent and asks the tracker for peers using our Python HTTP tracker client, then exchanges a handshake and interested/unchoke messages, downloads the test piece, and verifies it against the torrent hash and the original fixture. No video or public tracker is involved, and no demo ports are published to the host.

With Docker running, from the repository root:

```sh
docker compose -f torrent-service/demo/compose.yaml up --build --abort-on-container-exit --exit-code-from discovery
docker compose -f torrent-service/demo/compose.yaml down -v
```

A successful run prints `Discovered seeder: ...:51413` followed by `Peer handshake succeeded` `Peer unchoked us`, and `Downloaded and verified ... bytes matching the fixture`. The second command removes the demo's test volume. The tracker image uses its upstream `latest` tag, so the test tools may change over time.

The tracker client performs a single HTTP(S) `started` announce and supports compact IPv4 and dictionary peer lists. The demo closes the peer connection after verifying its piece. Downloads are limited to a single nonempty piece of at most 16 MiB, in memory. The service does not yet listen on the advertised peer port, download multiple pieces, maintain announce sessions, support UDP trackers or compact IPv6 peers, or download files. The demo's advertised port is used only for discovery testing. Future integration must validate tracker destinations and apply appropriate network restrictions before accepting untrusted torrent URLs.
