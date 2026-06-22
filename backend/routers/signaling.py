from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from collections import defaultdict
from typing import Dict, Set
import json

router = APIRouter(tags=["signaling"])

_rooms: Dict[str, Set[WebSocket]] = defaultdict(set)


async def _broadcast_presence(room_id: str) -> None:
    count = len(_rooms[room_id])
    msg = json.dumps({"type": "presence", "count": count})
    for client in list(_rooms[room_id]):
        try:
            await client.send_text(msg)
        except Exception:
            pass


@router.websocket("/ws/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str):
    await websocket.accept()

    existing_peers = list(_rooms[room_id])
    _rooms[room_id].add(websocket)
    await _broadcast_presence(room_id)

    peer_joined_msg = json.dumps({"type": "peer-joined"})
    for peer in existing_peers:
        try:
            await peer.send_text(peer_joined_msg)
        except Exception:
            pass

    try:
        while True:
            data = await websocket.receive_text()
            for client in list(_rooms[room_id]):
                if client != websocket:
                    try:
                        await client.send_text(data)
                    except Exception:
                        pass
    except (WebSocketDisconnect, RuntimeError):
        _rooms[room_id].discard(websocket)
        if not _rooms[room_id]:
            del _rooms[room_id]
        else:
            await _broadcast_presence(room_id)
