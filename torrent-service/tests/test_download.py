import asyncio
import hashlib
import struct
from types import SimpleNamespace

import pytest

from app.peers.messages import PeerState
from app.peers.piece import PieceDownloadError
from app.storage.download import download_file


class Writer:
    def __init__(self):
        self.data = b""

    def write(self, data):
        self.data += data

    async def drain(self):
        pass


def fixture():
    pieces = [b"first piece", b"last"]
    metadata = SimpleNamespace(
        piece_count=2,
        length=sum(map(len, pieces)),
        piece_length=len(pieces[0]),
        piece_hashes=tuple(hashlib.sha1(piece).digest() for piece in pieces),
    )
    return pieces, metadata


def piece_frame(index, data):
    body = b"\x07" + struct.pack("!II", index, 0) + data
    return struct.pack("!I", len(body)) + body


def test_downloads_multiple_verified_pieces_and_publishes_file(tmp_path):
    pieces, metadata = fixture()
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(piece_frame(0, pieces[0]) + piece_frame(1, pieces[1]))
        writer = Writer()
        result = await download_file(reader, writer, PeerState(2, choked=False, available={0, 1}), metadata, tmp_path / "movie.txt")
        assert result.read_bytes() == b"".join(pieces)
        assert writer.data == (struct.pack("!IBIII", 13, 6, 0, 0, len(pieces[0]))
                               + struct.pack("!IBIII", 13, 6, 1, 0, len(pieces[1])))
        assert sorted(p.name for p in tmp_path.iterdir()) == ["movie.txt"]
    asyncio.run(scenario())


def test_corrupt_later_piece_leaves_no_file(tmp_path):
    pieces, metadata = fixture()
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(piece_frame(0, pieces[0]) + piece_frame(1, b"bad!"))
        with pytest.raises(PieceDownloadError, match="verification failed"):
            await download_file(reader, Writer(), PeerState(2, choked=False, available={0, 1}), metadata, tmp_path / "movie.txt")
        assert list(tmp_path.iterdir()) == []
    asyncio.run(scenario())


def test_existing_file_is_not_replaced(tmp_path):
    pieces, metadata = fixture()
    target = tmp_path / "movie.txt"
    target.write_bytes(b"existing")
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(piece_frame(0, pieces[0]) + piece_frame(1, pieces[1]))
        with pytest.raises(FileExistsError):
            await download_file(reader, Writer(), PeerState(2, choked=False, available={0, 1}), metadata, target)
        assert target.read_bytes() == b"existing"
        assert sorted(p.name for p in tmp_path.iterdir()) == ["movie.txt"]
    asyncio.run(scenario())


def test_cancel_removes_partial_file(tmp_path):
    pieces, metadata = fixture()
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(piece_frame(0, pieces[0]))
        task = asyncio.create_task(download_file(reader, Writer(), PeerState(2, choked=False, available={0, 1}), metadata, tmp_path / "movie.txt"))
        await asyncio.sleep(0.01)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert list(tmp_path.iterdir()) == []
    asyncio.run(scenario())
