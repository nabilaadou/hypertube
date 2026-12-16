import asyncio

import pytest

from app.peers.handshake import HANDSHAKE_SIZE, PROTOCOL, PeerHandshakeError, handshake_with_peer, make_handshake, parse_handshake

INFO_HASH = bytes(range(20))
LOCAL_ID = b"-HT0001-abcdefghijkl"
REMOTE_ID = b"-TR3000-abcdefghijkl"


def test_handshake_wire_format():
    message = make_handshake(INFO_HASH, LOCAL_ID)
    assert len(message) == HANDSHAKE_SIZE == 68
    assert message == b"\x13BitTorrent protocol" + bytes(8) + INFO_HASH + LOCAL_ID


def test_parses_peer_id_and_extension_bits():
    message = bytes([len(PROTOCOL)]) + PROTOCOL + b"\x00\x00\x00\x00\x00\x10\x00\x01" + INFO_HASH + REMOTE_ID
    result = parse_handshake(message, INFO_HASH)
    assert result.peer_id == REMOTE_ID
    assert result.reserved == b"\x00\x00\x00\x00\x00\x10\x00\x01"


@pytest.mark.parametrize("data", [b"", b"x" * 68, make_handshake(b"x" * 20, REMOTE_ID)])
def test_rejects_invalid_handshakes(data):
    with pytest.raises(PeerHandshakeError):
        parse_handshake(data, INFO_HASH)


def test_identifier_lengths_checked():
    with pytest.raises(ValueError):
        make_handshake(b"short", LOCAL_ID)
    with pytest.raises(ValueError):
        make_handshake(INFO_HASH, b"short")


class Writer:
    def __init__(self):
        self.data = b""
        self.closed = False

    def write(self, data):
        self.data += data

    async def drain(self):
        pass

    def close(self):
        self.closed = True

    async def wait_closed(self):
        pass


def test_exchange_handles_fragmented_input_and_closes(monkeypatch):
    writer = Writer()

    async def scenario():
        reader = asyncio.StreamReader()
        async def connect(host, port):
            async def feed():
                response = make_handshake(INFO_HASH, REMOTE_ID)
                reader.feed_data(response[:11])
                await asyncio.sleep(0)
                reader.feed_data(response[11:])
            asyncio.create_task(feed())
            return reader, writer
        monkeypatch.setattr(asyncio, "open_connection", connect)
        return await handshake_with_peer("127.0.0.1", 51413, INFO_HASH, LOCAL_ID)

    result = asyncio.run(scenario())
    assert result.peer_id == REMOTE_ID
    assert writer.data == make_handshake(INFO_HASH, LOCAL_ID)
    assert writer.closed


def test_peer_disconnect_is_reported_and_closed(monkeypatch):
    writer = Writer()
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(b"partial")
        reader.feed_eof()
        async def connect(host, port):
            return reader, writer
        monkeypatch.setattr(asyncio, "open_connection", connect)
        with pytest.raises(PeerHandshakeError, match="closed"):
            await handshake_with_peer("host", 1, INFO_HASH, LOCAL_ID)
    asyncio.run(scenario())
    assert writer.closed


def test_timeout_closes_connection(monkeypatch):
    writer = Writer()
    async def scenario():
        reader = asyncio.StreamReader()
        async def connect(host, port):
            return reader, writer
        monkeypatch.setattr(asyncio, "open_connection", connect)
        with pytest.raises(PeerHandshakeError, match="timed out"):
            await handshake_with_peer("host", 1, INFO_HASH, LOCAL_ID, timeout=0.01)
    asyncio.run(scenario())
    assert writer.closed


def test_connection_failure_is_reported(monkeypatch):
    async def connect(host, port):
        raise ConnectionRefusedError("refused")
    monkeypatch.setattr(asyncio, "open_connection", connect)
    with pytest.raises(PeerHandshakeError, match="connection failed"):
        asyncio.run(handshake_with_peer("host", 1, INFO_HASH, LOCAL_ID))
