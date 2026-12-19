"""Bounded peer messages and availability state for BitTorrent v1."""

import asyncio
from dataclasses import dataclass, field
from typing import Optional, Set

MAX_MESSAGE_LENGTH = 1024 * 1024
CHOKE, UNCHOKE, INTERESTED, NOT_INTERESTED, HAVE, BITFIELD = range(6)


class PeerMessageError(Exception):
    """The peer sent an invalid message or the exchange could not finish."""


@dataclass(frozen=True)
class Message:
    message_id: Optional[int]
    payload: bytes = b""


@dataclass
class PeerState:
    piece_count: int
    choked: bool = True
    available: Set[int] = field(default_factory=set)
    bitfield_seen: bool = False
    message_seen: bool = False

    def __post_init__(self):
        if self.piece_count < 0 or (self.piece_count + 7) // 8 + 1 > MAX_MESSAGE_LENGTH:
            raise ValueError("Invalid piece count")

    def apply(self, message: Message):
        kind, payload = message.message_id, message.payload
        if kind is None:  # keep-alive has no message ID
            return
        if kind == BITFIELD:
            expected = (self.piece_count + 7) // 8
            if self.bitfield_seen or self.message_seen or len(payload) != expected:
                raise PeerMessageError("Invalid or misplaced bitfield")
            if self.piece_count % 8 and payload[-1] & ((1 << (8 - self.piece_count % 8)) - 1):
                raise PeerMessageError("Bitfield contains nonzero padding bits")
            self.available = {i for i in range(self.piece_count) if payload[i // 8] & (0x80 >> (i % 8))}
            self.bitfield_seen = True
        elif kind == HAVE:
            if len(payload) != 4:
                raise PeerMessageError("Invalid have message length")
            index = int.from_bytes(payload, "big")
            if index >= self.piece_count:
                raise PeerMessageError("Have message refers to an unknown piece")
            self.available.add(index)
        elif kind in (CHOKE, UNCHOKE, INTERESTED, NOT_INTERESTED):
            if payload:
                raise PeerMessageError("Invalid control message length")
            if kind == CHOKE:
                self.choked = True
            elif kind == UNCHOKE:
                self.choked = False
        self.message_seen = True


async def read_message(reader: asyncio.StreamReader) -> Message:
    try:
        size = int.from_bytes(await reader.readexactly(4), "big")
        if size > MAX_MESSAGE_LENGTH:
            raise PeerMessageError("Peer message exceeds size limit")
        if size == 0:
            return Message(None)
        data = await reader.readexactly(size)
    except asyncio.IncompleteReadError as exc:
        raise PeerMessageError("Peer disconnected during a message") from exc
    except OSError as exc:
        raise PeerMessageError("Peer read failed: {}".format(exc)) from exc
    return Message(data[0], data[1:])


async def wait_until_ready(reader, writer, piece_count: int, timeout: float = 30) -> PeerState:
    """Express interest when a piece is available and wait until unchoked."""
    if timeout <= 0:
        raise ValueError("Timeout must be positive")
    state = PeerState(piece_count)

    async def exchange():
        interested = False
        while True:
            message = await read_message(reader)
            state.apply(message)
            if state.available and not interested:
                writer.write(b"\x00\x00\x00\x01\x02")
                await writer.drain()
                interested = True
            if interested and not state.choked:
                return state

    try:
        return await asyncio.wait_for(exchange(), timeout)
    except asyncio.TimeoutError as exc:
        raise PeerMessageError("Timed out waiting for a usable unchoked peer") from exc
    except OSError as exc:
        raise PeerMessageError("Peer write failed: {}".format(exc)) from exc
