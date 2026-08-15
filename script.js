let reconnectAttempts = 0;
let maxParticipants = 1;
let localStream = null;
let audioContext = null;
let analyser = null;
let microphone = null;
let speakingInterval = null;
let peerConnections = {};
let remoteStreams = {};
let participantTiles = {};
let participantMeta = {};
let isCaller = false;
let pendingIceCandidates = {};
let seconds = 0;
let totalMessages = 0;
let timerInterval = null;
let socket = null;
let isMicMuted = false;
let isCameraOff = false;
let handRaised = false;

const userId = document.getElementById("userId").value;
const userName = document.getElementById("userName").value;
const hostId = document.getElementById("hostId").value;
const isHost = String(userId) === String(hostId);

// The meeting UI now uses a different DOM structure, so element lookups are centralized here
// to avoid null-reference regressions when the page loads.
const elements = {
    networkQuality: document.getElementById("networkQuality"),

    raiseHand: document.getElementById("raiseHand"),
    meetingCode: document.getElementById("meetingCode"),
    timer: document.getElementById("timer"),
    meetingStatus: document.getElementById("meetingStatus"),
    meetingDate: document.getElementById("meetingDate"),
    startMeeting: document.getElementById("startMeeting"),

    localVideo: document.getElementById("localVideo"),
    remoteVideo: document.getElementById("remoteVideo"),

    videoGrid: document.getElementById("videoGrid"),

    localVideoLabel: document.getElementById("localVideoLabel"),
    remoteVideoLabel: document.getElementById("remoteVideoLabel"),

    localAvatar: document.getElementById("localAvatar"),
    remoteAvatar: document.getElementById("remoteAvatar"),

    toggleMic: document.getElementById("toggleMic"),
    toggleCamera: document.getElementById("toggleCamera"),

    shareScreen: document.getElementById("shareScreen"),
    backCamera: document.getElementById("backCamera"),
    endMeeting: document.getElementById("endMeeting"),
    participantList: document.getElementById("participantList"),
    participantCount: document.getElementById("participantCount"),
    chatBox: document.getElementById("chatBox"),
    chatInput: document.getElementById("chatInput"),
    sendMessage: document.getElementById("sendMessage"),
    notification: document.getElementById("notification"),
    copyMessage: document.getElementById("copyMessage"),
    micStatus: document.getElementById("micStatus"),
    meetingSettings: document.getElementById("meetingSettings"),
    settingsPanel: document.getElementById("settingsPanel"),
    closeSettings: document.getElementById("closeSettings")
};

console.log("Is Host:", isHost);
function updateLucideIcon(button, iconName) {
    if (!button) return;
    button.innerHTML = `<i data-lucide="${iconName}"></i>`;
    lucide.createIcons();
}

function setMeetingStatus(message) {
    if (elements.meetingStatus) {
        elements.meetingStatus.innerText = message;
    }
}

function showNotification(message, isError) {
    if (!elements.notification) {
        return;
    }
    elements.notification.innerText = message;
    elements.notification.style.background = isError ? "#ea4335" : "#34a853";
    elements.notification.style.display = "block";
    setTimeout(function () {
        elements.notification.style.display = "none";
    }, 2500);
}

function reconnectMeeting() {
    if (reconnectAttempts >= 5) {
        return;
    }
    reconnectAttempts++;
    setMeetingStatus("🔄 Reconnecting...");
    setTimeout(function () {
        initializeSocket();
    }, 3000);
}

function setLocalPreviewVisible(isVisible) {
    if (elements.localVideo) {
        elements.localVideo.style.display = isVisible ? "block" : "none";
    }
    if (elements.localAvatar) {
        elements.localAvatar.style.display = isVisible ? "none" : "flex";
    }
}

function showCopyMessage(message) {
    if (!elements.copyMessage) {
        return;
    }
    elements.copyMessage.innerText = message;
    elements.copyMessage.style.display = "block";
    setTimeout(function () {
        elements.copyMessage.style.display = "none";
    }, 2000);
}

// Copy Meeting Code
function copyMeetingCode() {
    const meetingCode = elements.meetingCode.innerText.trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(meetingCode).catch(function () {
            showCopyMessage("Unable to copy automatically");
        });
    }
    showCopyMessage("✅ Meeting code copied!");
}

// Timer
function startTimer() {
    if (timerInterval !== null) {
        return;
    }
    timerInterval = setInterval(function () {
        seconds++;
        let minutes = Math.floor(seconds / 60);
        let remainingSeconds = seconds % 60;

        minutes = String(minutes).padStart(2, "0");
        remainingSeconds = String(remainingSeconds).padStart(2, "0");
        if (elements.timer) {
            elements.timer.innerText = minutes + ":" + remainingSeconds;
        }
    }, 1000);
}

// Camera
async function startCamera() {
    if (localStream) {
        setLocalPreviewVisible(true);
        return;
    }
    if (elements.localAvatar) {
        elements.localAvatar.style.display = "flex";
    }

    if (elements.localVideo) {
        elements.localVideo.style.display = "none";
    }
    try {
        localStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true
        });

        Object.values(peerConnections).forEach(function (pc) {
            localStream.getTracks().forEach(function (track) {
                const alreadyAdded = pc.getSenders().some(function (sender) {
                    return sender.track === track;
                });
                if (!alreadyAdded) {
                    pc.addTrack(track, localStream);
                    console.log("Added Track:", track.kind, "for participant", pc.participantId);
                }
            });
        });

        if (elements.localVideo) {
            elements.localVideo.srcObject = localStream;
        }

        setLocalPreviewVisible(true);
        startSpeakingDetection();

    } catch (error) {
        alert("Camera or Microphone Permission Denied.");
    }
}

function startSpeakingDetection() {

    if (!localStream) return;

    // Stop previous speaking detector
    if (speakingInterval) {
        clearInterval(speakingInterval);
        speakingInterval = null;
    }

    // Close previous audio context
    if (audioContext) {
        audioContext.close();
        audioContext = null;
    }

    audioContext = new AudioContext();

    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;

    microphone = audioContext.createMediaStreamSource(localStream);
    microphone.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);

    speakingInterval = setInterval(function () {

        if (!analyser || !elements.localVideo) return;

        analyser.getByteFrequencyData(data);

        let volume = data.reduce(function (a, b) {
            return a + b;
        }, 0) / data.length;

        const videoCard = elements.localVideo.parentElement;

        if (!videoCard) return;

        if (volume > 20) {

            videoCard.classList.add("speaking");

            if (elements.localVideoLabel) {
                elements.localVideoLabel.innerText =
                    userName + " 🟢 Speaking";
            }

        } else {

            videoCard.classList.remove("speaking");

            if (elements.localVideoLabel) {
                elements.localVideoLabel.innerText = userName;
            }
        }

    }, 200);
}
async function addPendingIceCandidates(participantId) {

    const pc = peerConnections[participantId];

    if (!pc || !pc.remoteDescription) {
        return;
    }

    const queue = pendingIceCandidates[participantId] || [];

    while (queue.length > 0) {

        const candidate = queue.shift();

        try {

            await pc.addIceCandidate(
                new RTCIceCandidate(candidate)
            );

            console.log("Pending ICE candidate added for", participantId);

        } catch (error) {

            console.error(
                "Error adding pending ICE candidate:",
                error
            );
        }
    }
}

function shouldCreateOffer(remoteUserId) {
    const local = Number(userId);
    const remote = Number(remoteUserId);

    if (Number.isNaN(local) || Number.isNaN(remote)) {
        return String(userId) < String(remoteUserId);
    }

    return local < remote;
}

function ensurePeerConnection(participantId) {
    if (!peerConnections[participantId]) {
        const configuration = {
            iceServers: [
                {
                    urls: "stun:stun.l.google.com:19302"
                }
            ]
        };

        const pc = new RTCPeerConnection(configuration);
        pc.participantId = participantId;

        pc.onicecandidate = function (event) {
            if (event.candidate) {
                console.log("Sending ICE Candidate for", participantId);
                if (!socket || socket.readyState !== WebSocket.OPEN) {
                    return;
                }
                socket.send(
                    JSON.stringify({
                        type: "ice_candidate",
                        from: userId,
                        to: participantId,
                        candidate: event.candidate
                    })
                );
            }
        };

        pc.ontrack = function (event) {
            console.log("========== REMOTE TRACK ==========");
            console.log("Track Kind:", event.track.kind);
            console.log("Track Enabled:", event.track.enabled);
            console.log("Track ReadyState:", event.track.readyState);
            console.log("Streams:", event.streams);

            if (event.streams.length > 0) {
                const remoteStream = event.streams[0];
                remoteStreams[participantId] = remoteStream;

                const tile = ensureParticipantTile(participantId, participantMeta[participantId] || "Remote Participant");
                const remoteVideo = tile.querySelector("video");

                if (remoteVideo) {
                    remoteVideo.autoplay = true;
                    remoteVideo.playsInline = true;
                    remoteVideo.muted = false;
                    remoteVideo.srcObject = remoteStream;
                    remoteVideo.style.display = "block";

                    remoteVideo.onloadedmetadata = async function () {
                        try {
                            await remoteVideo.play();
                            console.log("Remote video started for", participantId);
                        } catch (error) {
                            console.log("Play Error:", error);
                        }
                    };
                }
            }
        };

        pc.onconnectionstatechange = function () {
            console.log("Connection state for", participantId, ":", pc.connectionState);
            switch (pc.connectionState) {
                case "connected":
                    elements.networkQuality.innerText = "🟢 Excellent";
                    setMeetingStatus("🟢 Connected");
                    break;
                case "connecting":
                    elements.networkQuality.innerText = "🟡 Connecting...";
                    setMeetingStatus("🟡 Connecting...");
                    break;
                case "disconnected":
                    elements.networkQuality.innerText = "🔴 Connection Lost";
                    setMeetingStatus("🔴 Disconnected");
                    break;
                case "failed":
                    elements.networkQuality.innerText = "🔴 Connection Failed";
                    setMeetingStatus("⚠️ Connection Failed");
                    break;
                case "closed":
                    setMeetingStatus("🏁 Meeting Ended");
                    break;
            }
        };

        pc.oniceconnectionstatechange = function () {
            console.log("ICE State for", participantId, ":", pc.iceConnectionState);
        };

        pc.onicegatheringstatechange = function () {
            console.log("ICE Gathering for", participantId, ":", pc.iceGatheringState);
        };

        pc.onsignalingstatechange = function () {
            console.log("Signaling State for", participantId, ":", pc.signalingState);
        };

        peerConnections[participantId] = pc;

        if (localStream) {
            localStream.getTracks().forEach(function (track) {
                const alreadyAdded = pc.getSenders().some(function (sender) {
                    return sender.track === track;
                });
                if (!alreadyAdded) {
                    pc.addTrack(track, localStream);
                }
            });
        }
    }

    return peerConnections[participantId];
}

function ensureParticipantTile(participantId, participantName) {
    if (participantTiles[participantId]) {
        return participantTiles[participantId];
    }

    const tile = document.createElement("div");
    tile.className = "remote-video-card";
    tile.dataset.participantId = participantId;

    tile.innerHTML = `
        <div class="video-label">${participantName}</div>
        <div class="avatar">
            <span class="avatar-icon">👤</span>
            <p>Camera Off</p>
        </div>
        <video autoplay playsinline></video>
    `;

    elements.videoGrid.appendChild(tile);
    participantTiles[participantId] = tile;
    return tile;
}

function removeParticipantTile(participantId) {
    const tile = participantTiles[participantId];
    if (tile && tile.parentNode) {
        tile.parentNode.removeChild(tile);
    }
    delete participantTiles[participantId];
}

// Start Meeting
elements.startMeeting.onclick = async function () {

    setMeetingStatus("🟢 Meeting Live");
    startTimer();
    await startCamera();

    if (isHost) {
        console.log("Host is waiting for participant...");
    }
    else {
        console.log("Waiting for offer from host...");
    }

    this.style.display = "none";
};

// Camera ON/OFF
elements.toggleCamera.onclick = function () {
    if (!localStream) return;
    const videoTrack = localStream.getVideoTracks()[0];
    if (!videoTrack) return;
    videoTrack.enabled = !videoTrack.enabled;
    if (videoTrack.enabled) {
        elements.toggleCamera.innerText = "📷 Camera";
        if (elements.localAvatar)
            elements.localAvatar.style.display = "none";
        elements.localVideo.style.display = "block";
    } else {
        elements.toggleCamera.innerText = "📷 Camera Off";
        if (elements.localAvatar)
            elements.localAvatar.style.display = "flex";
        elements.localVideo.style.display = "none";
    }
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(
            JSON.stringify({
                type: "camera_status",
                user_id: userId,
                user_name: userName,
                camera_off: !videoTrack.enabled
            })
        );
    }
};

// Mic ON/OFF
elements.toggleMic.onclick = function () {
    if (!localStream) return;
    const audioTrack = localStream.getAudioTracks()[0];
    if (!audioTrack) return;
    audioTrack.enabled = !audioTrack.enabled;
    isMicMuted = !audioTrack.enabled;
    if (audioTrack.enabled) {
        elements.toggleMic.classList.add("active");
        elements.toggleMic.classList.remove("disabled-state");
        updateLucideIcon(
            elements.toggleMic,
            "mic"
        );
        if (elements.micStatus)
            elements.micStatus.innerText = "🎤";
    }
    else {
        elements.toggleMic.classList.remove("active");
        elements.toggleMic.classList.add("disabled-state");
        updateLucideIcon(
            elements.toggleMic,
            "mic-off"
        );
        if (elements.micStatus)
            elements.micStatus.innerText = "🔇";
    }
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(
            JSON.stringify({
                type: "mic_status",
                user_id: userId,
                user_name: userName,
                muted: isMicMuted
            })
        );
    }
};
elements.raiseHand.onclick = function () {

    handRaised = !handRaised;

    elements.raiseHand.classList.toggle(
        "hand-raised",
        handRaised
    );

    updateLucideIcon(
        elements.raiseHand,
        handRaised ? "hand" : "hand"
    );

    if (socket && socket.readyState === WebSocket.OPEN) {

        socket.send(
            JSON.stringify({
                type: "raise_hand",
                user_id: userId,
                user_name: userName,
                raised: handRaised
            })
        );
    }
};

// End Meeting
elements.endMeeting.onclick = function () {
    const confirmLeave = confirm("Are you sure you want to leave the meeting?");

    if (!confirmLeave) {
        return;
    }

    elements.endMeeting.disabled = true;
    elements.toggleMic.disabled = true;
    elements.toggleCamera.disabled = true;
    elements.shareScreen.disabled = true;

    setMeetingStatus("🏁 Meeting Ended");

    if (localStream) {
        localStream.getTracks().forEach(function (track) {
            track.stop();
        });
        localStream = null;
    }

    Object.keys(peerConnections).forEach(function (participantId) {
        peerConnections[participantId].close();
        delete peerConnections[participantId];
    });

    Object.keys(remoteStreams).forEach(function (participantId) {
        delete remoteStreams[participantId];
    });

    Object.keys(participantTiles).forEach(function (participantId) {
        removeParticipantTile(participantId);
    });

    pendingIceCandidates = {};
    participantMeta = {};

    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close();
    }

    if (elements.remoteVideo) {
        elements.remoteVideo.srcObject = null;
    }

    if (elements.localVideo) {
        elements.localVideo.srcObject = null;
        setLocalPreviewVisible(false);
    }

    clearInterval(timerInterval);

    if (speakingInterval) {
        clearInterval(speakingInterval);
        speakingInterval = null;
    }
    timerInterval = null;
    seconds = 0;

    elements.toggleCamera.disabled = true;
    elements.toggleMic.disabled = true;
    elements.shareScreen.disabled = true;

    showNotification("Leaving meeting...", false);

    alert(
        "Meeting Summary\n\n" +
        "Duration : " + elements.timer.innerText +
        "\nParticipants : " + maxParticipants +
        "\nMessages : " + totalMessages
    );

    window.location.href = "/dashboard";

};

// Share Screen
elements.shareScreen.onclick = async function () {
    if (!localStream || Object.keys(peerConnections).length === 0) {
        showNotification("No participant connected yet.", true);
        return;
    }

    try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false
        });

        const screenTrack = screenStream.getVideoTracks()[0];

        Object.values(peerConnections).forEach(function (pc) {

            const videoSender = pc.getSenders().find(function (sender) {
                return sender.track && sender.track.kind === "video";
            });

            if (videoSender) {
                videoSender.replaceTrack(screenTrack)
                    .catch(function (error) {
                        console.error("Screen replaceTrack error:", error);
                    });
            }
        });

        if (elements.localVideo) {
            elements.localVideo.srcObject = screenStream;
            elements.localVideo.style.display = "block";
        }

        screenTrack.onended = async function () {

            if (!localStream) return;

            const cameraTrack = localStream.getVideoTracks()[0];

            Object.values(peerConnections).forEach(function (pc) {

                const videoSender = pc.getSenders().find(function (sender) {
                    return sender.track && sender.track.kind === "video";
                });

                if (videoSender && cameraTrack) {
                    videoSender.replaceTrack(cameraTrack)
                        .catch(function (error) {
                            console.error(
                                "Camera restore error:",
                                error
                            );
                        });
                }
            });

            if (elements.localVideo) {
                elements.localVideo.srcObject = localStream;
            }

            console.log("Returned to camera.");
        };

    } catch (error) {
        console.error("Screen sharing cancelled/error:", error);
    }
};

// Revert to Camera
async function switchCamera() {

    if (!localStream) {
        return;
    }

    const currentVideoTrack = localStream.getVideoTracks()[0];

    const currentFacing =
        currentVideoTrack?.getSettings().facingMode;

    if (currentVideoTrack) {
        currentVideoTrack.stop();
    }

    const newFacing =
        currentFacing === "user" ? "environment" : "user";

    try {

        const newStream =
            await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: newFacing
                },
                audio: false
            });

        const newVideoTrack = newStream.getVideoTracks()[0];

        // Replace camera track for every connected participant
        Object.values(peerConnections).forEach(function (pc) {

            const sender = pc.getSenders().find(function (s) {
                return s.track && s.track.kind === "video";
            });

            if (sender) {
                sender.replaceTrack(newVideoTrack);
            }
        });

        // Keep existing microphone
        const audioTracks = localStream.getAudioTracks();

        localStream = new MediaStream([
            newVideoTrack,
            ...audioTracks
        ]);

        // Update local preview
        elements.localVideo.srcObject = localStream;

        setLocalPreviewVisible(true);

        console.log("Camera switched to:", newFacing);

    } catch (error) {

        console.error("Unable to switch camera:", error);

        showNotification(
            "Camera switch is not available.",
            true
        );
    }
}

elements.backCamera.onclick = switchCamera;

// Send Chat Message
elements.sendMessage.onclick = function () {
    const input = elements.chatInput;
    const chatBox = elements.chatBox;
    if (!input || input.value.trim() === "") {
        return;
    }
    const message = document.createElement("p");

    const sender = document.createElement("strong");
    sender.innerText = "You";

    const messageText = document.createElement("span");
    messageText.innerText = input.value;

    message.appendChild(sender);
    message.appendChild(document.createElement("br"));
    message.appendChild(messageText);
    message.style.alignSelf = "flex-end";
    message.style.background =
        "linear-gradient(135deg,#1a73e8,#4285f4)";
    message.style.color = "white";
    chatBox.appendChild(message);

    totalMessages++;
    const chatText = input.value;
    input.value = "";
    chatBox.scrollTop = chatBox.scrollHeight;

    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(
            JSON.stringify({
                type: "chat",
                sender: userId,
                text: chatText
            })
        );
    }
};

// Send Message on Enter Key
elements.chatInput.addEventListener("keypress", function (event) {
    if (event.key === "Enter") {
        elements.sendMessage.click();
        this.focus();
    }
});

// Display Meeting Date
if (elements.meetingDate) {
    const today = new Date();
    elements.meetingDate.innerText =
        today.toLocaleDateString() +
        " • " +
        today.toLocaleTimeString();
}

function initializeSocket() {
    if (
        socket &&
        (socket.readyState === WebSocket.OPEN ||
            socket.readyState === WebSocket.CONNECTING)
    ) {
        socket.close();
    }
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";

    socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
    socket.onopen = function () {
        console.log("Connected to WebSocket Server");
        reconnectAttempts = 0;
        socket.send(
            JSON.stringify({
                type: "join",
                meeting: elements.meetingCode.innerText.trim(),
                user_id: userId,
                user_name: userName,
                is_host: isHost
            })
        );
        console.log("Joined Meeting:", elements.meetingCode.innerText.trim());
    };
    socket.onclose = function () {
        console.log("Disconnected");
        showNotification(
            "Connection lost. Reconnecting...",
            true
        );
        reconnectMeeting();
    };

    socket.onerror = function (error) {
        console.log(error);
    };

    socket.onmessage = async function (event) {
        const message = JSON.parse(event.data);
        console.log("Received:", message);
        if (message.type === "chat") {
            const chatMessage = document.createElement("p");

            const sender = document.createElement("strong");
            sender.innerText = message.user_name || message.sender || "Unknown User";

            const messageText = document.createElement("span");
            messageText.innerText = message.text || "";

            chatMessage.appendChild(sender);
            chatMessage.appendChild(document.createElement("br"));
            chatMessage.appendChild(messageText);
            chatMessage.style.alignSelf = "flex-start";
            chatMessage.style.background = "rgba(255,255,255,.08)";
            chatMessage.style.color = "white";

            elements.chatBox.appendChild(chatMessage);

            totalMessages++;
            elements.chatBox.scrollTop = elements.chatBox.scrollHeight;
        }

        if (message.type === "raise_hand") {

            showNotification(
                message.user_name +
                (message.raised ? " raised a hand ✋" : " lowered their hand"),
                false
            );
        }

        if (message.type === "participant_count") {

            if (elements.participantCount) {

                elements.participantCount.innerText =
                    message.count +
                    (message.count === 1 ? " Participant" : " Participants");

                maxParticipants = Math.max(maxParticipants, message.count);
            }
        }
        if (message.type === "participants_snapshot") {

            const participants = Array.isArray(message.participants)
                ? message.participants
                : [];

            for (const p of participants) {

                const remoteUserId = String(p.user_id);

                // Ignore ourselves
                if (remoteUserId === String(userId)) {
                    continue;
                }

                const remoteUserName =
                    p.user_name || "Remote Participant";

                participantMeta[remoteUserId] =
                    remoteUserName;

                // Create video tile
                ensureParticipantTile(
                    remoteUserId,
                    remoteUserName
                );

                // Create peer connection
                const peer =
                    ensurePeerConnection(remoteUserId);

                // Add local camera + microphone
                if (localStream) {

                    localStream.getTracks().forEach(function (track) {

                        const alreadyAdded =
                            peer.getSenders().some(function (sender) {
                                return sender.track === track;
                            });

                        if (!alreadyAdded) {

                            peer.addTrack(
                                track,
                                localStream
                            );

                            console.log(
                                "Snapshot: Added",
                                track.kind,
                                "for",
                                remoteUserId
                            );
                        }
                    });
                }

                // IMPORTANT:
                // If we are the smaller ID,
                // create the offer.
                if (shouldCreateOffer(remoteUserId)) {

                    console.log(
                        "Snapshot: Creating offer for",
                        remoteUserId
                    );

                    await createOffer(remoteUserId);

                } else {

                    console.log(
                        "Snapshot: Waiting for offer from",
                        remoteUserId
                    );
                }
            }
        }
        if (message.type === "participant_joined") {

            console.log("Participant Joined:", message);

            const participantId = String(message.user_id);
            const participantName = message.user_name || "Unknown User";

            // Ignore ourselves
            if (participantId === String(userId)) {
                return;
            }

            participantMeta[participantId] = participantName;

            // Add participant to participant list
            const alreadyExists = Array.from(
                elements.participantList.children
            ).some(function (item) {
                return item.dataset.userId === participantId;
            });

            if (!alreadyExists) {

                const participant = document.createElement("li");

                participant.dataset.userId = participantId;
                participant.dataset.mic = "on";
                participant.dataset.camera = "on";

                participant.textContent =
                    participantName + " 🎤 📷";

                elements.participantList.appendChild(participant);
            }

            // Create video tile
            ensureParticipantTile(
                participantId,
                participantName
            );

            // Create peer connection
            const peer = ensurePeerConnection(participantId);

            // Add our camera + microphone
            if (localStream) {

                localStream.getTracks().forEach(function (track) {

                    const alreadyAdded = peer
                        .getSenders()
                        .some(function (sender) {
                            return sender.track === track;
                        });

                    if (!alreadyAdded) {

                        peer.addTrack(
                            track,
                            localStream
                        );

                        console.log(
                            "Added",
                            track.kind,
                            "track for",
                            participantId
                        );
                    }
                });
            }

            // Update participant count
            const count =
                elements.participantList.children.length;

            if (elements.participantCount) {

                elements.participantCount.innerText =
                    count +
                    (count === 1
                        ? " Participant"
                        : " Participants");
            }

            maxParticipants = Math.max(
                maxParticipants,
                count
            );

            showNotification(
                participantName +
                " joined the meeting",
                false
            );

            setMeetingStatus("🟢 Connected");

            // -----------------------------------------
            // IMPORTANT:
            // Only ONE side creates the offer.
            // Smaller user ID creates the offer.
            // -----------------------------------------

            if (shouldCreateOffer(participantId)) {

                console.log(
                    "I should create offer for",
                    participantId
                );

                await createOffer(participantId);

            } else {

                console.log(
                    "Waiting for offer from",
                    participantId
                );
            }
        }
        if (message.type === "offer") {

            const fromParticipant = String(message.from);

            if (String(message.to) !== String(userId)) {
                return;
            }

            try {

                const pc =
                    ensurePeerConnection(fromParticipant);

                console.log(
                    "Offer received from",
                    fromParticipant
                );

                // Ignore duplicate/unexpected offers
                if (
                    pc.signalingState !== "stable"
                ) {

                    console.log(
                        "Ignoring offer because signaling state is:",
                        pc.signalingState
                    );

                    return;
                }

                if (!localStream) {
                    await startCamera();
                }

                // Make sure local tracks exist
                localStream.getTracks().forEach(function (track) {

                    const alreadyAdded =
                        pc.getSenders().some(function (sender) {
                            return sender.track === track;
                        });

                    if (!alreadyAdded) {

                        pc.addTrack(
                            track,
                            localStream
                        );

                        console.log(
                            "Offer handler added",
                            track.kind,
                            "track for",
                            fromParticipant
                        );
                    }
                });

                // Set remote offer
                await pc.setRemoteDescription(
                    new RTCSessionDescription(
                        message.offer
                    )
                );

                console.log(
                    "Remote description set for",
                    fromParticipant
                );

                // Add ICE candidates that arrived early
                await addPendingIceCandidates(
                    fromParticipant
                );

                // Create answer
                const answer =
                    await pc.createAnswer();

                await pc.setLocalDescription(
                    answer
                );

                console.log(
                    "Sending answer to",
                    fromParticipant
                );

                if (
                    socket &&
                    socket.readyState === WebSocket.OPEN
                ) {

                    socket.send(
                        JSON.stringify({
                            type: "answer",
                            from: userId,
                            to: fromParticipant,
                            answer: answer
                        })
                    );

                    console.log(
                        "Answer sent to",
                        fromParticipant
                    );
                }

            } catch (error) {

                console.error(
                    "Error handling offer:",
                    error
                );

                setMeetingStatus(
                    "⚠️ Connection error"
                );
            }
        }


        if (message.type === "answer") {
            const fromParticipant = String(message.from);
            if (String(message.to) !== String(userId)) {
                return;
            }

            try {

                const pc = ensurePeerConnection(fromParticipant);

                console.log("Answer received from", fromParticipant);

                await pc.setRemoteDescription(
                    new RTCSessionDescription(message.answer)
                );

                console.log("Remote answer description set.");

                await addPendingIceCandidates(fromParticipant);

            } catch (error) {

                console.error("Error handling answer:", error);

                setMeetingStatus("⚠️ Connection error");

                showNotification(
                    "Unable to complete video connection.",
                    true
                );
            }
        }
        if (message.type === "ice_candidate") {
            const fromParticipant = String(message.from);
            if (String(message.to) !== String(userId)) {
                return;
            }

            const pc = ensurePeerConnection(fromParticipant);
            if (pc && pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(message.candidate));
            } else {
                if (!pendingIceCandidates[fromParticipant]) {
                    pendingIceCandidates[fromParticipant] = [];
                }
                pendingIceCandidates[fromParticipant].push(message.candidate);
            }
        }

        if (message.type === "participant_left") {
            const userIdToRemove = String(message.user_id);
            const userNameToRemove = message.user_name || "Unknown User";

            if (peerConnections[userIdToRemove]) {
                peerConnections[userIdToRemove].close();
                delete peerConnections[userIdToRemove];
            }

            if (remoteStreams[userIdToRemove]) {
                remoteStreams[userIdToRemove].getTracks().forEach(function (track) {
                    track.stop();
                });
                delete remoteStreams[userIdToRemove];
            }

            removeParticipantTile(userIdToRemove);

            Array.from(elements.participantList.children).forEach(function (item) {
                const itemText = item.textContent.trim();
                if (String(item.dataset.userId) === userIdToRemove || itemText.startsWith(userNameToRemove)) {
                    elements.participantList.removeChild(item);
                }
            });

            const count = elements.participantList.children.length;
            if (elements.participantCount) {
                elements.participantCount.innerText = String(count);
            }

            showNotification(
                userNameToRemove + " left the meeting",
                true
            );
            setMeetingStatus("🟡 Waiting for Participant");
        }
    }
    async function createOffer(targetParticipantId) {
        if (!targetParticipantId) return;

        const peerConnection = ensurePeerConnection(targetParticipantId);
        if (peerConnection.signalingState !== "stable") {
            console.log(
                "Skipping offer for",
                targetParticipantId,
                "because signaling state is",
                peerConnection.signalingState
            );
            return;
        }

        if (!localStream) {
            await startCamera();
        }

        // Make sure local tracks are added
        localStream.getTracks().forEach(function (track) {
            const alreadyAdded = peerConnection
                .getSenders()
                .some(function (sender) {
                    return sender.track === track;
                });

            if (!alreadyAdded) {
                peerConnection.addTrack(track, localStream);
            }
        });

        try {
            const offer = await peerConnection.createOffer();

            await peerConnection.setLocalDescription(offer);

            console.log(
                "Sending Offer to",
                targetParticipantId
            );

            if (
                socket &&
                socket.readyState === WebSocket.OPEN
            ) {
                socket.send(
                    JSON.stringify({
                        type: "offer",
                        from: userId,
                        to: targetParticipantId,
                        offer: offer
                    })
                );

                console.log(
                    "Offer sent successfully to",
                    targetParticipantId
                );
            }

        } catch (error) {
            console.error(
                "Error creating offer for",
                targetParticipantId,
                error
            );
        }
    }
}
initializeSocket();