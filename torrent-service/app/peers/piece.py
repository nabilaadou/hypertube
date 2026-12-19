"""Download and verify individual pieces of a v1 torrent in memory."""

import asyncio
import hashlib
import struct

from app.peers.messages import PeerMessageError, read_message

BLOCK_SIZE = 16 * 1024
MAX_PIECE_SIZE = 16 * 1024 * 1024
REQUEST = 6
PIECE = 7


class PieceDownloadError(Exception):
    """The requested piece could not be downloaded or verified."""


async def download_piece(reader, writer, state, metadata, index: int, timeout: float = 30) -> bytes:
    """Request one block at a time and return bytes only after hash verification."""
    if not 0 <= index < metadata.piece_count or state.piece_count != metadata.piece_count:
        raise PieceDownloadError("Invalid piece index or peer state")
    if metadata.piece_length <= 0 or metadata.length <= 0:
        raise PieceDownloadError("Invalid torrent length or piece length")
    piece_size = min(metadata.piece_length, metadata.length - index * metadata.piece_length)
    if not 0 < piece_size <= MAX_PIECE_SIZE:
        raise PieceDownloadError("Piece must be nonempty and no larger than 16 MiB")
    if len(metadata.piece_hashes) != metadata.piece_count or len(metadata.piece_hashes[index]) != 20:
        raise PieceDownloadError("Invalid expected piece hash")
    if state.choked or index not in state.available:
        raise PieceDownloadError("Peer is not ready to supply this piece")
    if timeout <= 0:
        raise ValueError("Timeout must be positive")

    async def exchange():
        data = bytearray()
        while len(data) < piece_size:
            offset = len(data)
            length = min(BLOCK_SIZE, piece_size - offset)
            writer.write(struct.pack("!IBIII", 13, REQUEST, index, offset, length))
            await writer.drain()
            while True:
                message = await read_message(reader)
                if message.message_id == PIECE:
                    if len(message.payload) != 8 + length:
                        raise PieceDownloadError("Peer sent a block with an unexpected length")
                    received_index, begin = struct.unpack("!II", message.payload[:8])
                    if received_index != index or begin != offset:
                        raise PieceDownloadError("Peer sent an unexpected piece or offset")
                    data.extend(message.payload[8:])
                    break
                state.apply(message)
                if state.choked:
                    raise PieceDownloadError("Peer choked us while downloading")
        if hashlib.sha1(data).digest() != metadata.piece_hashes[index]:
            raise PieceDownloadError("Piece hash verification failed")
        return bytes(data)

    try:
        return await asyncio.wait_for(exchange(), timeout)
    except asyncio.TimeoutError as exc:
        raise PieceDownloadError("Timed out downloading the piece") from exc
    except (OSError, PeerMessageError) as exc:
        raise PieceDownloadError("Peer exchange failed: {}".format(exc)) from exc


async def download_single_piece(reader, writer, state, metadata, timeout: float = 30) -> bytes:
    """Compatibility wrapper for a single-piece torrent."""
    if metadata.piece_count != 1 or not 0 < metadata.length <= MAX_PIECE_SIZE:
        raise PieceDownloadError("Expected a single nonempty piece no larger than 16 MiB")
    return await download_piece(reader, writer, state, metadata, 0, timeout)
