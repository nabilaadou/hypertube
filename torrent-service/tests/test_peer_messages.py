import asyncio

import pytest

from app.peers.messages import MAX_MESSAGE_LENGTH, Message, PeerMessageError, PeerState, read_message, wait_until_ready


def frame(kind, payload=b""):
    body = bytes([kind]) + payload
    return len(body).to_bytes(4, "big") + body


def test_bitfield_and_have_track_pieces():
    state = PeerState(10)
    state.apply(Message(5, b"\xa0\x40"))
    assert state.available == {0, 2, 9}
    state.apply(Message(4, (5).to_bytes(4, "big")))
    assert state.available == {0, 2, 5, 9}
    state.apply(Message(1))
    assert not state.choked
    state.apply(Message(0))
    assert state.choked


@pytest.mark.parametrize("messages", [
    [Message(5, b"\xff")],  # nonzero padding
    [Message(5, b"")],
    [Message(5, b"\x80"), Message(5, b"\x80")],
    [Message(4, (0).to_bytes(4, "big")), Message(5, b"\x80")],
    [Message(4, (1).to_bytes(4, "big"))],
    [Message(4, b"\x00")],
    [Message(1, b"unexpected")],
])
def test_rejects_invalid_messages(messages):
    state = PeerState(1)
    with pytest.raises(PeerMessageError):
        for message in messages:
            state.apply(message)


def test_keepalive_does_not_prevent_initial_bitfield():
    state = PeerState(1)
    state.apply(Message(None))
    state.apply(Message(5, b"\x80"))
    assert state.available == {0}


def test_reads_fragmented_frames_and_keepalive():
    async def scenario():
        reader = asyncio.StreamReader()
        async def feed():
            wire = bytes(4) + frame(4, (2).to_bytes(4, "big"))
            for byte in wire:
                reader.feed_data(bytes([byte]))
                await asyncio.sleep(0)
        task = asyncio.create_task(feed())
        assert await read_message(reader) == Message(None)
        assert await read_message(reader) == Message(4, b"\x00\x00\x00\x02")
        await task
    asyncio.run(scenario())


def test_rejects_oversized_and_truncated_frames():
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data((MAX_MESSAGE_LENGTH + 1).to_bytes(4, "big"))
        with pytest.raises(PeerMessageError, match="size limit"):
            await read_message(reader)
        reader = asyncio.StreamReader()
        reader.feed_data(b"\x00\x00")
        reader.feed_eof()
        with pytest.raises(PeerMessageError, match="disconnected"):
            await read_message(reader)
    asyncio.run(scenario())


class Writer:
    def __init__(self):
        self.data = b""

    def write(self, data):
        self.data += data

    async def drain(self):
        pass


def test_ready_sends_interested_and_waits_for_unchoke():
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(frame(5, b"\x80") + frame(1))
        writer = Writer()
        state = await wait_until_ready(reader, writer, 1)
        assert writer.data == frame(2)
        assert not state.choked and state.available == {0}
    asyncio.run(scenario())


def test_early_unchoke_then_have():
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(frame(1) + frame(4, bytes(4)))
        writer = Writer()
        state = await wait_until_ready(reader, writer, 1)
        assert writer.data == frame(2)
        assert not state.choked and state.available == {0}
    asyncio.run(scenario())


def test_ready_times_out_when_still_choked():
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(frame(5, b"\x80"))
        writer = Writer()
        with pytest.raises(PeerMessageError, match="Timed out"):
            await wait_until_ready(reader, writer, 1, timeout=0.01)
        assert writer.data == frame(2)
    asyncio.run(scenario())
