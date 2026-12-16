"""HTTP tracker announce and peer-list parsing for BitTorrent v1."""

import ipaddress
from dataclasses import dataclass
from typing import List
from urllib.error import HTTPError, URLError
from urllib.parse import quote_from_bytes, urlencode, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from app.bencode.decoder import BencodeError, Decoder

MAX_RESPONSE_BYTES = 2 * 1024 * 1024


class TrackerError(ValueError):
    pass


@dataclass(frozen=True)
class Peer:
    host: str
    port: int


@dataclass(frozen=True)
class TrackerResponse:
    interval: int
    peers: List[Peer]


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def announce(url: str, info_hash: bytes, peer_id: bytes, port: int, left: int, timeout: float = 10) -> TrackerResponse:
    """Make one started announce. The caller owns future announces and lifecycle."""
    if len(info_hash) != 20 or len(peer_id) != 20:
        raise TrackerError("Info hash and peer ID must each contain 20 bytes")
    if not 1 <= port <= 65535 or left < 0:
        raise TrackerError("Invalid port or remaining byte count")
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname or parts.username or parts.password or parts.fragment:
        raise TrackerError("Tracker URL must be an HTTP(S) URL without credentials or fragment")
    params = [
        "info_hash=" + quote_from_bytes(info_hash, safe=""),
        "peer_id=" + quote_from_bytes(peer_id, safe=""),
        urlencode({"port": port, "uploaded": 0, "downloaded": 0, "left": left, "compact": 1, "event": "started"}),
    ]
    query = "&".join(([parts.query] if parts.query else []) + params)
    target = urlunsplit((parts.scheme, parts.netloc, parts.path or "/", query, ""))
    opener = build_opener(NoRedirect())
    try:
        with opener.open(Request(target, headers={"User-Agent": "Hypertube/0.1"}), timeout=timeout) as response:
            body = response.read(MAX_RESPONSE_BYTES + 1)
    except (HTTPError, URLError, OSError, TimeoutError) as exc:
        raise TrackerError("Tracker request failed: {}".format(exc)) from exc
    if len(body) > MAX_RESPONSE_BYTES:
        raise TrackerError("Tracker response exceeds 2 MiB")
    return parse_response(body)


def parse_response(body: bytes) -> TrackerResponse:
    try:
        value = Decoder(body).decode()
    except BencodeError as exc:
        raise TrackerError("Invalid tracker response: {}".format(exc)) from exc
    if not isinstance(value, dict):
        raise TrackerError("Tracker response must be a dictionary")
    failure = value.get(b"failure reason")
    if failure is not None:
        if not isinstance(failure, bytes):
            raise TrackerError("Invalid tracker failure reason")
        raise TrackerError("Tracker rejected announce: {}".format(failure.decode("utf-8", errors="replace")))
    interval = value.get(b"interval")
    peers = value.get(b"peers")
    if not isinstance(interval, int) or interval <= 0:
        raise TrackerError("Tracker interval must be a positive integer")
    result = []
    if isinstance(peers, bytes):
        if len(peers) % 6:
            raise TrackerError("Invalid compact IPv4 peer list")
        for offset in range(0, len(peers), 6):
            host = str(ipaddress.IPv4Address(peers[offset:offset + 4]))
            port = int.from_bytes(peers[offset + 4:offset + 6], "big")
            if not port:
                raise TrackerError("Invalid peer port")
            result.append(Peer(host, port))
    elif isinstance(peers, list):
        for peer in peers:
            if not isinstance(peer, dict) or not isinstance(peer.get(b"ip"), bytes) or not isinstance(peer.get(b"port"), int):
                raise TrackerError("Invalid peer entry")
            try:
                host = peer[b"ip"].decode("ascii")
            except UnicodeDecodeError as exc:
                raise TrackerError("Invalid peer address") from exc
            if not host or not 1 <= peer[b"port"] <= 65535:
                raise TrackerError("Invalid peer address or port")
            result.append(Peer(host, peer[b"port"]))
    else:
        raise TrackerError("Tracker response is missing peers")
    return TrackerResponse(interval, result)
