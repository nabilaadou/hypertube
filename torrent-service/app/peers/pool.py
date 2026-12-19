"""Sequential peer selection and bounded failover for one download."""

from contextlib import AsyncExitStack
from dataclasses import dataclass

from app.peers.handshake import PeerHandshakeError, open_peer
from app.peers.messages import PeerMessageError, wait_until_ready
from app.peers.piece import PieceDownloadError, download_piece

MAX_PEERS = 16


@dataclass
class Connection:
    reader: object
    writer: object
    state: object
    stack: AsyncExitStack


class PeerPool:
    """Connect lazily, reuse healthy connections, and discard failed peers."""

    def __init__(self, peers, metadata, peer_id, *, connect_timeout=10, ready_timeout=30, piece_timeout=30):
        self.peers = list(dict.fromkeys(peers))[:MAX_PEERS]
        self.metadata = metadata
        self.peer_id = peer_id
        self.connect_timeout = connect_timeout
        self.ready_timeout = ready_timeout
        self.piece_timeout = piece_timeout
        self.connections = {}
        self.failed = set()
        self._closed = False

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        await self.close()

    async def close(self):
        self._closed = True
        for connection in list(self.connections.values()):
            await connection.stack.aclose()
        self.connections.clear()

    async def _connect(self, peer):
        stack = AsyncExitStack()
        try:
            reader, writer, _ = await stack.enter_async_context(
                open_peer(peer.host, peer.port, bytes.fromhex(self.metadata.info_hash), self.peer_id, self.connect_timeout)
            )
            state = await wait_until_ready(reader, writer, self.metadata.piece_count, self.ready_timeout)
            connection = Connection(reader, writer, state, stack)
            self.connections[peer] = connection
            return connection
        except BaseException:
            await stack.aclose()
            raise

    async def get_piece(self, index):
        if self._closed:
            raise PieceDownloadError("Peer pool is closed")
        for peer in self.peers:
            if peer in self.failed:
                continue
            try:
                connection = self.connections.get(peer)
                if connection is None:
                    connection = await self._connect(peer)
                if index not in connection.state.available:
                    continue
                return await download_piece(connection.reader, connection.writer, connection.state, self.metadata, index, self.piece_timeout)
            except (PeerHandshakeError, PeerMessageError, PieceDownloadError, OSError):
                self.failed.add(peer)
                connection = self.connections.pop(peer, None)
                if connection is not None:
                    await connection.stack.aclose()
        raise PieceDownloadError("No usable peer could provide verified piece {}".format(index))
