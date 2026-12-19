"""Sequential, verified torrent downloads to a caller-selected destination."""

import os
import tempfile
from pathlib import Path

from app.peers.piece import PieceDownloadError, download_piece


async def download_file(reader, writer, state, metadata, destination, piece_timeout: float = 30) -> Path:
    """Download using one established peer connection."""
    async def fetch(index):
        return await download_piece(reader, writer, state, metadata, index, piece_timeout)
    return await download_verified_file(metadata, destination, fetch)


async def download_verified_file(metadata, destination, fetch_piece) -> Path:
    """Publish a file only when all pieces verify; never overwrite a destination."""
    destination = Path(destination)
    if metadata.piece_count <= 0:
        raise PieceDownloadError("A nonempty torrent is required")
    if len(metadata.piece_hashes) != metadata.piece_count:
        raise PieceDownloadError("Piece hash count does not match metadata")
    expected_count = (metadata.length + metadata.piece_length - 1) // metadata.piece_length if metadata.piece_length > 0 else -1
    if metadata.length <= 0 or expected_count != metadata.piece_count:
        raise PieceDownloadError("Invalid torrent size or piece count")
    fd, temp_name = tempfile.mkstemp(prefix=".hypertube-", suffix=".part", dir=destination.parent)
    temp_path = Path(temp_name)
    try:
        with os.fdopen(fd, "wb") as output:
            for index in range(metadata.piece_count):
                piece = await fetch_piece(index)
                output.write(piece)
        # Linking in the same directory publishes atomically and fails if the name exists.
        os.link(temp_path, destination)
        return destination
    finally:
        temp_path.unlink(missing_ok=True)
