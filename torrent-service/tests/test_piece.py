import asyncio
import hashlib
import struct
from types import SimpleNamespace

import pytest

from app.peers.messages import PeerState
from app.peers.piece import BLOCK_SIZE, MAX_PIECE_SIZE, PieceDownloadError, download_single_piece


def frame(kind, payload=b""):
    body = bytes([kind]) + payload
    return len(body).to_bytes(4, "big") + body


def piece_frame(index, offset, block):
    return frame(7, struct.pack("!II", index, offset) + block)


def metadata(data):
    return SimpleNamespace(piece_count=1, length=len(data), piece_length=len(data), piece_hashes=(hashlib.sha1(data).digest(),))


def ready():
    return PeerState(piece_count=1, choked=False, available={0})


class Writer:
    def __init__(self):
        self.data = b""

    def write(self, data):
        self.data += data

    async def drain(self):
        pass


def test_downloads_multiple_blocks_and_verifies_piece():
    data = b"a" * BLOCK_SIZE + b"the final block"
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(piece_frame(0, 0, data[:BLOCK_SIZE]) + piece_frame(0, BLOCK_SIZE, data[BLOCK_SIZE:]))
        writer = Writer()
        result = await download_single_piece(reader, writer, ready(), metadata(data))
        assert result == data
        assert writer.data == (struct.pack("!IBIII", 13, 6, 0, 0, BLOCK_SIZE)
                               + struct.pack("!IBIII", 13, 6, 0, BLOCK_SIZE, len(data) - BLOCK_SIZE))
    asyncio.run(scenario())


@pytest.mark.parametrize(("response", "error"), [
    (piece_frame(1, 0, b"hello"), "unexpected piece or offset"),
    (piece_frame(0, 1, b"hello"), "unexpected piece or offset"),
    (piece_frame(0, 0, b"bad"), "unexpected length"),
    (piece_frame(0, 0, b"wrong"), "hash verification failed"),
    (frame(0), "choked"),
])
def test_rejects_wrong_data_and_chokes(response, error):
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(response)
        with pytest.raises(PieceDownloadError, match=error):
            await download_single_piece(reader, Writer(), ready(), metadata(b"hello"))
    asyncio.run(scenario())


def test_unrelated_messages_and_keepalive_before_data():
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(bytes(4) + frame(4, bytes(4)) + piece_frame(0, 0, b"hello"))
        assert await download_single_piece(reader, Writer(), ready(), metadata(b"hello")) == b"hello"
    asyncio.run(scenario())


def test_timeout_and_disconnection():
    async def scenario():
        reader = asyncio.StreamReader()
        with pytest.raises(PieceDownloadError, match="Timed out"):
            await download_single_piece(reader, Writer(), ready(), metadata(b"hello"), timeout=0.01)
        reader = asyncio.StreamReader()
        reader.feed_eof()
        with pytest.raises(PieceDownloadError, match="disconnected"):
            await download_single_piece(reader, Writer(), ready(), metadata(b"hello"))
    asyncio.run(scenario())


def test_requires_ready_peer_and_single_bounded_piece():
    async def scenario():
        with pytest.raises(PieceDownloadError, match="not ready"):
            await download_single_piece(None, None, PeerState(1), metadata(b"hello"))
        for length, count in [(0, 1), (MAX_PIECE_SIZE + 1, 1), (10, 2)]:
            value = SimpleNamespace(piece_count=count, length=length, piece_hashes=(b"a" * 20,))
            with pytest.raises(PieceDownloadError, match="single nonempty piece"):
                await download_single_piece(None, None, ready(), value)
    asyncio.run(scenario())
