let localStream;
let seconds = 0;
let timerInterval = null;

// Copy Meeting Code
function copyMeetingCode() {

    const meetingCode =
        document.getElementById("meetingCode").innerText;

    navigator.clipboard.writeText(meetingCode);

    const message =
        document.getElementById("copyMessage");

    message.innerText = "✅ Meeting code copied!";

    setTimeout(function () {
        message.innerText = "";
    }, 2000);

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

        document.getElementById("timer").innerText =
            minutes + ":" + remainingSeconds;

    }, 1000);

}

// Camera
async function startCamera() {

    try {

        localStream = await navigator.mediaDevices.getUserMedia({

            video: true,
            audio: true

        });

        document.getElementById("localVideo").srcObject =
            localStream;

    }

    catch (error) {

        alert("Camera or Microphone Permission Denied.");

    }

}

// Start Meeting
document.getElementById("startMeeting").onclick = function () {
    document.getElementById("meetingStatus").innerText = "Meeting Started";

    startTimer();

    startCamera();

    this.style.display = "none";

};

// Camera ON/OFF
document.getElementById("toggleCamera").onclick = function () {

    if (!localStream) return;

    const videoTrack = localStream.getVideoTracks()[0];

    videoTrack.enabled = !videoTrack.enabled;

    if (videoTrack.enabled) {

        this.innerText = "Turn Camera Off";

    }

    else {

        this.innerText = "Turn Camera On";

    }

};

// Mic ON/OFF
document.getElementById("toggleMic").onclick = function () {

    if (!localStream) return;

    const audioTrack = localStream.getAudioTracks()[0];

    audioTrack.enabled = !audioTrack.enabled;

    if (audioTrack.enabled) {

        this.innerText = "Mute Microphone";

    }

    else {

        this.innerText = "Unmute Microphone";

    }

};

// End Meeting
document.getElementById("endMeeting").onclick = function () {
    document.getElementById("meetingStatus").innerText = "Meeting Ended";

    if (localStream) {

        localStream.getTracks().forEach(function (track) {

            track.stop();

        });

    }

    window.location.href = "/dashboard";

};

document.getElementById("shareScreen").onclick = async function () {

    try {

        const screenStream =
            await navigator.mediaDevices.getDisplayMedia({
                video: true
            });

        document.getElementById("localVideo").srcObject =
            screenStream;

    }

    catch (error) {

        alert("Screen sharing cancelled.");

    }

};

document.getElementById("backCamera").onclick = function () {

    if (localStream) {

        document.getElementById("localVideo").srcObject =
            localStream;

    }

};

document.getElementById("sendMessage").onclick = function () {

    const input =
        document.getElementById("chatInput");

    const chatBox =
        document.getElementById("chatBox");

    if(input.value.trim() === ""){
        return;
    }

    const message =
        document.createElement("p");

    message.innerHTML =
        "<b>You:</b> " + input.value;

    chatBox.appendChild(message);

    input.value = "";

    chatBox.scrollTop =
        chatBox.scrollHeight;

};

document.getElementById("chatInput").addEventListener("keypress", function(event){

    if(event.key === "Enter"){

        document.getElementById("sendMessage").click();

    }

});