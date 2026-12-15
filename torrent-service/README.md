# Torrent service

The service currently parses single-file BitTorrent v1 metadata. It does not connect to trackers or peers, download files, or stream video yet. The API is internal to the Docker Compose network and does not have its own authentication; do not expose it publicly.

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
