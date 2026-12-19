import asyncio
import hashlib
import struct
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest

from app.peers.messages import PeerState
from app.peers.piece import PieceDownloadError
from app.peers.pool import PeerPool
from app.storage.download import download_verified_file
from app.trackers.http import Peer


class Writer:
    def __init__(self):
        self.data = b""

    def write(self, data):
        self.data += data

    async def drain(self):
        pass


def wire(index, payload):
    body = b"\x07" + struct.pack("!II", index, 0) + payload
    return struct.pack("!I", len(body)) + body


def setup(monkeypatch, responses, availability):
    writers, closed = {}, []

    @asynccontextmanager
    async def fake_open(host, port, info_hash, peer_id, timeout):
        if host == "unreachable":
            from app.peers.handshake import PeerHandshakeError
            raise PeerHandshakeError("connection refused")
        reader = asyncio.StreamReader()
        reader.feed_data(responses[host])
        reader.feed_eof()
        reader.peer_host = host
        writer = writers[host] = Writer()
        try:
            yield reader, writer, None
        finally:
            closed.append(host)

    async def fake_ready(reader, writer, piece_count, timeout):
        return PeerState(piece_count, choked=False, available=set(availability[reader.peer_host]))

    monkeypatch.setattr("app.peers.pool.open_peer", fake_open)
    monkeypatch.setattr("app.peers.pool.wait_until_ready", fake_ready)
    return writers, closed


def metadata():
    pieces = [b"hello", b"bye!"]
    return pieces, SimpleNamespace(piece_count=2, length=9, piece_length=5,
        piece_hashes=tuple(hashlib.sha1(p).digest() for p in pieces), info_hash="ab" * 20)


def test_disconnect_mid_download_retries_other_peer_and_closes(tmp_path, monkeypatch):
    pieces, info = metadata()
    writers, closed = setup(monkeypatch, {"first": wire(0, pieces[0]), "second": wire(1, pieces[1])},
                            {"first": {0, 1}, "second": {0, 1}})
    async def scenario():
        async with PeerPool([Peer("first", 1), Peer("second", 2)], info, b"x" * 20) as pool:
            target = await download_verified_file(info, tmp_path / "file", pool.get_piece)
            assert target.read_bytes() == b"hellobye!"
            assert Peer("first", 1) in pool.failed
        assert set(closed) == {"first", "second"}
        assert len(writers["first"].data) == 34
        assert len(writers["second"].data) == 17
    asyncio.run(scenario())


def test_corrupt_data_discarded_and_other_peer_used(monkeypatch):
    pieces, info = metadata()
    _, closed = setup(monkeypatch, {"bad": wire(0, b"wrong"), "good": wire(0, pieces[0])},
                      {"bad": {0}, "good": {0}})
    async def scenario():
        async with PeerPool([Peer("bad", 1), Peer("good", 2)], info, b"x" * 20) as pool:
            assert await pool.get_piece(0) == b"hello"
            assert Peer("bad", 1) in pool.failed
        assert set(closed) == {"bad", "good"}
    asyncio.run(scenario())


def test_skips_unavailable_piece_and_failed_connect(monkeypatch):
    pieces, info = metadata()
    _, closed = setup(monkeypatch, {"missing": b"", "good": wire(1, pieces[1])},
                      {"missing": {0}, "good": {1}})
    async def scenario():
        async with PeerPool([Peer("unreachable", 1), Peer("missing", 2), Peer("good", 3)], info, b"x" * 20) as pool:
            assert await pool.get_piece(1) == b"bye!"
            assert Peer("unreachable", 1) in pool.failed
        assert set(closed) == {"missing", "good"}
    asyncio.run(scenario())


def test_exhausted_peers_cleans_partial_file(tmp_path, monkeypatch):
    pieces, info = metadata()
    _, closed = setup(monkeypatch, {"first": wire(0, pieces[0])}, {"first": {0, 1}})
    async def scenario():
        async with PeerPool([Peer("first", 1)], info, b"x" * 20) as pool:
            with pytest.raises(PieceDownloadError, match="No usable peer.*piece 1"):
                await download_verified_file(info, tmp_path / "file", pool.get_piece)
        assert list(tmp_path.iterdir()) == []
        assert closed == ["first"]
    asyncio.run(scenario())
