# MeetFlow - Google Meet Clone

MeetFlow is a FastAPI-powered Google Meet-style video conferencing application that combines session authentication, meeting creation and joining, real-time chat, WebSocket communication, and browser-based WebRTC audio/video conferencing.

## Project Overview

MeetFlow is a full-stack video conferencing application built using FastAPI, SQLite, SQLAlchemy, WebSockets, and browser-based WebRTC. It supports user authentication, meeting creation and joining, real-time chat, participant management, and peer-to-peer audio/video communication. Audio and video have been successfully tested between two browser sessions using Chrome and Incognito mode on the same laptop.

## Features

Implemented and verified at the project code/runtime level where possible:

- User registration, login, logout, and session authentication.
- Dashboard for creating or joining meeting rooms.
- Meeting code-driven page routing.
- Meeting room shell with timer, meeting controls, participant list, participant count, and chat.
- WebSocket lifecycle for join, participant count, chat, and leave handling.
- Browser media access for local camera and microphone.
- Participant-aware browser maps for peer connections, streams, and dynamic tiles.
- Targeted WebSocket delivery for WebRTC signaling payloads carrying `from` and `to` semantics.
- Room participant snapshot delivery to a joining client.

## Technology Stack

- Python
- FastAPI
- HTML
- CSS
- JavaScript
- SQLite
- SQLAlchemy
- Jinja2
- WebSocket
- WebRTC
- Session authentication

## Architecture

Browser
↓
FastAPI routes and Jinja2 templates
↓
WebSocket endpoint and ConnectionManager
↓
Participant identity lookup and room membership
↓
Participant-specific WebRTC signaling (`offer`, `answer`, `ice_candidate`)
↓
RTCPeerConnection and remote MediaStream per peer

Database:

SQLite
↓
SQLAlchemy
↓
Users / Meetings

## Project Structure

- app/main.py — FastAPI routes, authentication flows, dashboard pages, meeting page rendering, and the WebSocket loop.
- app/websocket_manager.py — room connection and participant registry support.
- app/models.py — SQLAlchemy table definitions for users and meetings.
- app/database.py — SQLAlchemy engine and session factory setup.
- app/security.py — password hashing and password verification.
- templates/ — Jinja2 server-rendered interfaces.
- static/css/ — global and meeting-specific styles.
- static/js/script.js — browser-side WebRTC, peer maps, chat, UI, Join/Leave, and control logic.

## Installation

1. Create and activate a virtual environment.
2. Install dependencies:

   pip install -r requirements.txt

3. Start the API:

   python -m uvicorn app.main:app --host 127.0.0.1 --port 8001

## Environment Variables

The project is currently configured for local deployment. A future production setup can add:

- SECRET_KEY
- TURN_SERVER
- TURN_USERNAME
- TURN_PASSWORD

The project does not currently claim live TURN support. The STUN configuration remains the public Google STUN endpoint used in the browser peer configuration.

## Authentication Flow

The user register route creates a new account with a salted password hash. Login validates the password using the bcrypt-backed security helpers. The FastAPI session middleware stores a simple user identity and authenticated routes protect dashboard, history, profile, and meeting access.

## Database

The SQLite database stores users and meeting records through SQLAlchemy models:

- User: id, name, email, password
- Meeting: id, meeting_code, host_id, created_at

## WebSocket Architecture

FastAPI exposes a WebSocket endpoint at `/ws`. A `ConnectionManager` tracks `rooms` and `participants` per meeting code. The browser sends a `join` message first. Additional messages are handled as room-wide or peer-targeted signaling.

## WebRTC Architecture

The browser page creates the WebRTC transport on the client side. The current implementation is organized around peer-specific browser maps:

- `peerConnections` keyed by participant ID
- `remoteStreams` keyed by participant ID
- `participantTiles` keyed by participant ID

The browser uses `RTCPeerConnection` plus a STUN configuration (`stun:stun.l.google.com:19302`). The project does not claim TURN is active or configured at runtime.

## Multi-user Architecture

The application supports participant-aware meeting rooms. When a user joins a meeting, the server sends a `participants_snapshot` containing the existing participants. The browser manages separate WebRTC peer connections for remote participants and uses targeted WebSocket signaling through `target_user_id`. Two-user communication has been tested successfully with working audio and video between browser sessions.

## Screen Sharing

The application includes a browser-based screen-sharing feature using the `getDisplayMedia()` API and track replacement on the existing peer connection. Screen sharing has been tested successfully on the laptop browser. Support and behavior may vary across devices and browsers.

## Chat

User-generated chat messages are posted through the WebSocket channel and displayed on the page using safe DOM APIs. The UI uses `textContent` for message payloads rather than injecting raw HTML.

## Device Selection

The meeting settings panel is present in the meeting template, but the settings controls are currently represented as `Coming Soon` and not backed by a working device enumeration / selection flow. The existing browser code does not yet implement device selection reliably.

## Recording

The current codebase does not implement browser-side `MediaRecorder` recording. The README therefore documents recording as a known limitation rather than a completed feature.

## Network Monitoring

The existing browser layer contains connection-state and ICE-state logging, but it does not yet maintain a meaningful telemetry/statistics screen beyond those UI status strings. No production-quality network stats UI exists.

## Responsive UI

The meeting CSS includes a responsive grid and mobile media rules. The grid layout is dynamic enough to hold a dynamic tile set, but no browser automation has validated the visual behavior across screen sizes in this environment.

## Known Limitations

- Two-user WebRTC testing completed successfully using Chrome and Incognito mode on the same laptop.
- Audio and video communication verified between both participants.
- Additional testing across different devices, networks, and browsers is recommended.
- Recording, device selection, TURN server integration, speaker selection, and background blur are not fully implemented.
- Browser automation has not been configured, so automated testing of UI behavior and WebRTC edge cases is not available.

## Deployment

The project is configured for local development. Production deployment should move to HTTPS, WSS, a secure secret key, and an environment-driven TURN/STUN setup. Static container or ASGI deployment can be layered on top of the current FastAPI structure after the negotiation contract is proven in browsers.

## Future Improvements

- Complete browser-driven two-user and three-user negotiation observation.
- Expand remote media UI to a stronger participant card model.
- Implement device selection, speaker selection, and per-device stream replacement.
- Add screen-share remote tile and participant state propagation.
- Build local recording with `MediaRecorder`.
- Add TURN configuration and deployment environment variables.
- Add a more complete network quality statistics dashboard.

## 60-second Interview Summary

MeetFlow is a full-stack video conferencing application developed using FastAPI, WebSockets, WebRTC, SQLite, and SQLAlchemy. It allows authenticated users to register, log in, create meetings, and join meeting rooms using a unique meeting code. WebSockets handle real-time communication, participant management, and chat, while WebRTC enables peer-to-peer audio and video communication. The application has been tested successfully with two browser sessions using Chrome and Incognito mode, with audio and video working between participants. It also includes browser-based screen sharing. This project helped me understand real-time communication, WebSocket signaling, peer connections, and full-stack application development.
