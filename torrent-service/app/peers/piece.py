"""Download and verify a single-piece v1 torrent in memory."""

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


async def download_single_piece(reader, writer, state, metadata, timeout: float = 30) -> bytes:
    """Request one block at a time and return bytes only after hash verification."""
    if metadata.piece_count != 1 or not 0 < metadata.length <= MAX_PIECE_SIZE:
        raise PieceDownloadError("Expected a single nonempty piece no larger than 16 MiB")
    if len(metadata.piece_hashes) != 1 or len(metadata.piece_hashes[0]) != 20:
        raise PieceDownloadError("Invalid expected piece hash")
    if state.piece_count != 1 or state.choked or 0 not in state.available:
        raise PieceDownloadError("Peer is not ready to supply this piece")
    if timeout <= 0:
        raise ValueError("Timeout must be positive")

    async def exchange():
        data = bytearray()
        while len(data) < metadata.length:
            offset = len(data)
            length = min(BLOCK_SIZE, metadata.length - offset)
            writer.write(struct.pack("!IBIII", 13, REQUEST, 0, offset, length))
            await writer.drain()
            while True:
                message = await read_message(reader)
                if message.message_id == PIECE:
                    if len(message.payload) != 8 + length:
                        raise PieceDownloadError("Peer sent a block with an unexpected length")
                    index, begin = struct.unpack("!II", message.payload[:8])
                    if index != 0 or begin != offset:
                        raise PieceDownloadError("Peer sent an unexpected piece or offset")
                    data.extend(message.payload[8:])
                    break
                state.apply(message)
                if state.choked:
                    raise PieceDownloadError("Peer choked us while downloading")
        if hashlib.sha1(data).digest() != metadata.piece_hashes[0]:
            raise PieceDownloadError("Piece hash verification failed")
        return bytes(data)

    try:
        return await asyncio.wait_for(exchange(), timeout)
    except asyncio.TimeoutError as exc:
        raise PieceDownloadError("Timed out downloading the piece") from exc
    except (OSError, PeerMessageError) as exc:
        raise PieceDownloadError("Peer exchange failed: {}".format(exc)) from exc
