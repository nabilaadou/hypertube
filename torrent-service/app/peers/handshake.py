"""BitTorrent v1 outgoing peer handshake."""

import asyncio
from dataclasses import dataclass

PROTOCOL = b"BitTorrent protocol"
HANDSHAKE_SIZE = 49 + len(PROTOCOL)


class PeerHandshakeError(Exception):
    """The peer could not complete a valid BitTorrent handshake."""


@dataclass(frozen=True)
class Handshake:
    peer_id: bytes
    reserved: bytes


def make_handshake(info_hash: bytes, peer_id: bytes) -> bytes:
    if len(info_hash) != 20 or len(peer_id) != 20:
        raise ValueError("Info hash and peer ID must each contain 20 bytes")
    return bytes([len(PROTOCOL)]) + PROTOCOL + bytes(8) + info_hash + peer_id


def parse_handshake(data: bytes, expected_info_hash: bytes) -> Handshake:
    if len(expected_info_hash) != 20:
        raise ValueError("Info hash must contain 20 bytes")
    if len(data) != HANDSHAKE_SIZE or data[:20] != bytes([len(PROTOCOL)]) + PROTOCOL:
        raise PeerHandshakeError("Invalid BitTorrent handshake protocol")
    if data[28:48] != expected_info_hash:
        raise PeerHandshakeError("Peer handshake has a different info hash")
    return Handshake(peer_id=data[48:68], reserved=data[20:28])


async def handshake_with_peer(host: str, port: int, info_hash: bytes, peer_id: bytes, timeout: float = 10) -> Handshake:
    """Connect, exchange one handshake within the deadline, then close the connection."""
    message = make_handshake(info_hash, peer_id)
    if not host or not 1 <= port <= 65535 or timeout <= 0:
        raise ValueError("Invalid peer address, port, or timeout")
    writer = None

    async def exchange():
        nonlocal writer
        reader, writer = await asyncio.open_connection(host, port)
        writer.write(message)
        await writer.drain()
        response = await reader.readexactly(HANDSHAKE_SIZE)
        return parse_handshake(response, info_hash)

    try:
        return await asyncio.wait_for(exchange(), timeout)
    except asyncio.TimeoutError as exc:
        raise PeerHandshakeError("Peer handshake timed out") from exc
    except asyncio.IncompleteReadError as exc:
        raise PeerHandshakeError("Peer closed before completing its handshake") from exc
    except OSError as exc:
        raise PeerHandshakeError("Peer connection failed: {}".format(exc)) from exc
    finally:
        if writer is not None:
            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass
