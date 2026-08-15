import json
import os
from app.websocket_manager import manager
from starlette.middleware.sessions import SessionMiddleware
from app.security import verify_password
from app.security import hash_password
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
from app.database import SessionLocal, engine
from app.models import Base, User, Meeting
from fastapi import (
    FastAPI,
    Request,
    Form,
    WebSocket,
    WebSocketDisconnect,
)  # We are importing the FastAPI class
from fastapi.responses import HTMLResponse  # Now we'll return HTML
from fastapi.templating import (
    Jinja2Templates,
)  # This tells FastAPI--> HTML pages are inside the templates folder
from fastapi import (
    Request,
)  # Whenever a browser opens a page, FastAPI creates a Request that contain browser info, url, cookies, header
from fastapi.staticfiles import StaticFiles
import random
import string

app = FastAPI()
app.add_middleware(
    SessionMiddleware,
    secret_key=os.getenv("SECRET_KEY", "google_meet_secret_key")
)

app.mount(
    "/static", StaticFiles(directory="static"), name="static"
)  # Without app.mount(), the browser would get a 404 Not Found for your CSS.

templates = Jinja2Templates(
    directory="templates"
)  # HTML files are inside the templates folder

Base.metadata.create_all(bind=engine)


def generate_meeting_code():
    letters = string.ascii_uppercase
    numbers = string.digits
    code = "".join(random.choices(letters, k=4)) + "".join(random.choices(numbers, k=4))
    return code


@app.get(
    "/", response_class=HTMLResponse
)  # This is called a route(A route tells FastAPI), "/" means the home page, it sends html
def home(request: Request):  # Browser requests, FastAPI receives Request, Function runs

    return templates.TemplateResponse(  # Open an HTML page
        request=request, name="index.html"  # Pass browser information
    )


@app.get("/login", response_class=HTMLResponse)
def login(request: Request):

    return templates.TemplateResponse(request=request, name="login.html")


@app.post("/login")
def login_user(request: Request, email: str = Form(...), password: str = Form(...)):
    db = SessionLocal()
    user = db.query(User).filter(User.email == email).first()
    if user and verify_password(password, user.password):
        request.session["user_id"] = user.id
        request.session["user_name"] = user.name
        db.close()
        return RedirectResponse(url="/dashboard", status_code=303)

    db.close()
    return "Invalid Email or Password"


@app.get("/register", response_class=HTMLResponse)  # Show Register Page
def register(request: Request):
    return templates.TemplateResponse(request=request, name="register.html")


@app.post("/register")  # Handle Register Form
def register_user(
    request: Request,
    name: str = Form(...),
    email: str = Form(...),
    password: str = Form(...),
):
    db = SessionLocal()
    existing_user = (
        db.query(User).filter(User.email == email).first()
    )  ## Step 1: Check if email already exists
    if existing_user:
        db.close()
        return "Email already exists!"
    new_user = User(  # Step 2: Create a new user
        name=name, email=email, password=hash_password(password)
    )
    db.add(new_user)  # Step 3: Save the user
    db.commit()
    db.close()
    return templates.TemplateResponse(request=request, name="success.html")


@app.get("/dashboard")
def dashboard(request: Request):

    if "user_id" not in request.session:
        return RedirectResponse(url="/login", status_code=303)
    return templates.TemplateResponse(
        request=request,
        name="dashboard.html",
        context={"user_name": request.session["user_name"]},
    )


@app.get("/meeting", response_class=HTMLResponse)
def meeting(request: Request, code: str = ""):
    db = SessionLocal()
    meeting = db.query(Meeting).filter(Meeting.meeting_code == code).first()

    user = db.query(User).filter(User.id == request.session["user_id"]).first()

    db.close()

    return templates.TemplateResponse(
        request=request,
        name="meeting.html",
        context={
            "code": code,
            "user_id": request.session["user_id"],
            "host_id": meeting.host_id,
            "user_name": user.name,
        },
    )


@app.post("/create-meeting")
def create_meeting(request: Request):
    db = SessionLocal()
    meeting_code = generate_meeting_code()
    meeting = Meeting(meeting_code=meeting_code, host_id=request.session["user_id"])
    db.add(meeting)
    db.commit()
    db.close()
    return RedirectResponse(url=f"/meeting?code={meeting_code}", status_code=303)


@app.post("/join-meeting")
def join_meeting(meeting_code: str = Form(...)):
    db = SessionLocal()
    meeting = db.query(Meeting).filter(Meeting.meeting_code == meeting_code).first()
    db.close()
    if meeting:
        return RedirectResponse(url=f"/meeting?code={meeting_code}", status_code=303)
    return "Meeting Not Found"


@app.get("/logout")
def Logout(request: Request):
    request.session.clear()
    return RedirectResponse(url="/login", status_code=303)


@app.get("/history")
def history(request: Request):

    if "user_id" not in request.session:
        return RedirectResponse(url="/login", status_code=303)

    db = SessionLocal()

    meetings = (
        db.query(Meeting)
        .filter(Meeting.host_id == request.session["user_id"])
        .order_by(Meeting.created_at.desc())
        .all()
    )

    meeting_count = len(meetings)

    db.close()

    return templates.TemplateResponse(
        request=request,
        name="history.html",
        context={"meetings": meetings, "meeting_count": meeting_count},
    )


@app.get("/profile")
def profile(request: Request):

    if "user_id" not in request.session:
        return RedirectResponse(url="/login", status_code=303)

    db = SessionLocal()

    user = db.query(User).filter(User.id == request.session["user_id"]).first()

    meeting_count = db.query(Meeting).filter(Meeting.host_id == user.id).count()

    db.close()

    return templates.TemplateResponse(
        request=request,
        name="profile.html",
        context={"user": user, "meeting_count": meeting_count},
    )


# WebSocket
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()

    meeting_code = ""
    print("New user connected")

    try:
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)

            print("Received from browser:")
            print(message)

            print("Message Type:", message["type"])

            # User joins meeting
            if message["type"] == "join":
                meeting_code = message["meeting"]

                user_name = message.get("user_name", "Unknown User")
                user_id = message.get("user_id")

                await manager.connect(websocket, meeting_code)

                manager.register_user(meeting_code, websocket, user_id, user_name)

                connected_users = len(manager.rooms[meeting_code])

                print(f"User joined room: {meeting_code}")

                await manager.broadcast(
                    meeting_code,
                    json.dumps({"type": "participant_count", "count": connected_users}),
                )

                existing_users = [
                    participant
                    for participant in manager.get_room_users(meeting_code)
                    if str(participant.get("user_id")) != str(user_id)
                ]
                await websocket.send_text(
                    json.dumps(
                        {
                            "type": "participants_snapshot",
                            "participants": existing_users,
                        }
                    )
                )

                await manager.broadcast_except_sender(
                    meeting_code,
                    websocket,
                    json.dumps(
                        {
                            "type": "participant_joined",
                            "user_id": user_id,
                            "user_name": user_name,
                        }
                    ),
                )

                await manager.broadcast_except_sender(
                    meeting_code,
                    websocket,
                    json.dumps(
                        {
                            "type": "participant_joined",
                            "user_id": user_id,
                            "user_name": user_name,
                        }
                    ),
                )
                continue
            if message["type"] in {"offer", "answer", "ice_candidate"}:
                target_user_id = message.get("to")
                if target_user_id:
                    await manager.send_to_user(
                        meeting_code,
                        target_user_id,
                        json.dumps(message),
                    )
                else:
                    await manager.broadcast_except_sender(
                        meeting_code, websocket, json.dumps(message)
                    )
                continue

            print("====================================")
            print("About to broadcast")
            print("Meeting Code:", repr(meeting_code))
            print("Message Type:", message["type"])
            print("Rooms:", manager.rooms.keys())
            print("====================================")

            await manager.broadcast_except_sender(
                meeting_code, websocket, json.dumps(message)
            )
            print("Broadcast Finished")

            print("Room:", repr(meeting_code))
            print("Current connections:", len(manager.rooms[meeting_code]))
            print("Message:", message)

    except WebSocketDisconnect:

        if meeting_code:
            metadata = manager.disconnect(websocket, meeting_code)

            connected_users = len(manager.rooms.get(meeting_code, []))

            if connected_users > 0:
                await manager.broadcast(
                    meeting_code,
                    json.dumps({"type": "participant_count", "count": connected_users}),
                )

            if metadata:
                await manager.broadcast(
                    meeting_code,
                    json.dumps(
                        {
                            "type": "participant_left",
                            "user_id": metadata.get("user_id"),
                            "user_name": metadata.get("user_name"),
                        }
                    ),
                )

        print("User disconnected")
