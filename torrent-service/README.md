# Torrent service

The service currently parses single-file BitTorrent v1 metadata. It supports an HTTP tracker announce and an outgoing peer handshake and initial availability and unchoke messages. It can download a single-file torrent sequentially across multiple peers, verify each piece, retry failed peers using another peer, and save the completed file. It does not stream video yet. The API is internal to the Docker Compose network and does not have its own authentication; do not expose it publicly.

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

The separate demo Compose stack uses an existing OpenTracker and two Transmission seeders solely as isolated test tools. It generates a small private single-file torrent with multiple pieces and asks the tracker for peers using our Python HTTP tracker client, then exchanges a handshake and interested/unchoke messages, downloads and verifies its pieces, and compares the completed file with the original fixture. No video or public tracker is involved, and no demo ports are published to the host.

With Docker running, from the repository root:

```sh
docker compose -f torrent-service/demo/compose.yaml up --build --abort-on-container-exit --exit-code-from discovery
docker compose -f torrent-service/demo/compose.yaml down -v
```

A successful run reports two seeders and that it skipped an intentionally unreachable peer before downloading the verified file. The second command removes the demo's test volume. The tracker image uses its upstream `latest` tag, so the test tools may change over time.

The tracker client performs a single HTTP(S) `started` announce and supports compact IPv4 and dictionary peer lists. The demo closes the peer connection after verifying the file. Pieces are limited to 16 MiB each and held in memory while verifying. The downloader writes to a temporary file, publishes only after every piece passes, and refuses to overwrite an existing destination. The pool tries up to 16 discovered peers, one piece at a time. It skips failed peers and peers not known to have the piece. It uses availability observed when each connection is read; it does not actively monitor idle peers or refresh the tracker list. It does not yet support resume, parallel downloads, upload, or streaming. The service does not yet listen on the advertised peer port, maintain announce sessions, support UDP trackers or compact IPv6 peers. The demo's advertised port is used only for discovery testing. Future integration must validate tracker destinations and apply appropriate network restrictions before accepting untrusted torrent URLs.
