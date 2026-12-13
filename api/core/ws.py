from __future__ import annotations

from collections import defaultdict
from typing import Any
from fastapi import WebSocket


class ConnectionManager:
    """In-memory WebSocket connection hub keyed by user_id."""

    def __init__(self) -> None:
        self.active: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.register(user_id, websocket)

    def register(self, user_id: str, websocket: WebSocket) -> None:
        self.active[user_id].add(websocket)

    def disconnect(self, user_id: str, websocket: WebSocket) -> None:
        if user_id in self.active:
            self.active[user_id].discard(websocket)
            if not self.active[user_id]:
                del self.active[user_id]

    def is_online(self, user_id: str) -> bool:
        return bool(self.active.get(user_id))

    async def send_to_users(self, user_ids: list[str], payload: dict[str, Any]) -> None:
        for uid in set(user_ids):
            sockets = list(self.active.get(uid, ()))
            for ws in sockets:
                try:
                    await ws.send_json(payload)
                except Exception:
                    self.disconnect(uid, ws)


ws_manager = ConnectionManager()
