from fastapi import WebSocket
from starlette.websockets import WebSocketState


class ConnectionManager:

    def __init__(self):
        self.rooms = {}
        self.participants = {}

    async def connect(self, websocket: WebSocket, meeting_code: str):
        if meeting_code not in self.rooms:
            self.rooms[meeting_code] = []

        if meeting_code not in self.participants:
            self.participants[meeting_code] = {}

        self.rooms[meeting_code].append(websocket)

        print("================================")
        print("User Connected")
        print("Room:", meeting_code)
        print("Users:", len(self.rooms[meeting_code]))
        print("================================")

    def register_user(
        self, meeting_code: str, websocket: WebSocket, user_id, user_name: str
    ):
        if meeting_code not in self.participants:
            self.participants[meeting_code] = {}

        self.participants[meeting_code][websocket] = {
            "user_id": user_id,
            "user_name": user_name,
        }

    def get_room_users(self, meeting_code: str):
        room = self.participants.get(meeting_code, {})
        return [info for info in room.values() if info]

    def get_user_websocket(self, meeting_code: str, user_id):
        room = self.participants.get(meeting_code, {})
        for websocket, info in room.items():
            if info.get("user_id") == user_id:
                return websocket
        return None

    def disconnect(self, websocket: WebSocket, meeting_code: str):
        metadata = None

        if meeting_code in self.participants:
            metadata = self.participants[meeting_code].pop(websocket, None)

        if meeting_code in self.rooms:

            if websocket in self.rooms[meeting_code]:
                self.rooms[meeting_code].remove(websocket)

            print("User Left")
            print("Room:", meeting_code)
            print("Users:", len(self.rooms[meeting_code]))

            if len(self.rooms[meeting_code]) == 0:
                del self.rooms[meeting_code]
                if meeting_code in self.participants:
                    del self.participants[meeting_code]

        return metadata

    async def broadcast(self, meeting_code: str, message: str):
        if meeting_code not in self.rooms:
            return

        print("Broadcast ->", message)

        for connection in list(self.rooms[meeting_code]):

            if connection.application_state != WebSocketState.CONNECTED:
                self.disconnect(connection, meeting_code)
                continue

            try:
                await connection.send_text(message)
            except RuntimeError:
                self.disconnect(connection, meeting_code)

    async def broadcast_except_sender(
        self, meeting_code: str, sender: WebSocket, message: str
    ):
        if meeting_code not in self.rooms:
            return

        print("Broadcast Except Sender")
        print("Room:", meeting_code)
        print("Connections:", len(self.rooms[meeting_code]))

        for connection in list(self.rooms[meeting_code]):

            if connection == sender:
                continue

            if connection.application_state != WebSocketState.CONNECTED:
                self.disconnect(connection, meeting_code)
                continue

            print("Sending message to another participant")

            try:
                await connection.send_text(message)
            except RuntimeError:
                self.disconnect(connection, meeting_code)

    async def send_to_user(
        self,
        meeting_code: str,
        target_user_id,
        message: str,
    ):
        target_socket = self.get_user_websocket(meeting_code, target_user_id)
        if not target_socket:
            return
        if target_socket.application_state != WebSocketState.CONNECTED:
            self.disconnect(target_socket, meeting_code)
            return
        try:
            await target_socket.send_text(message)
        except RuntimeError:
            self.disconnect(target_socket, meeting_code)


manager = ConnectionManager()
