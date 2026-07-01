function copyMeetingCode() {

    const meetingCode = document.getElementById("meetingCode").innerText;

    navigator.clipboard.writeText(meetingCode);

    const message = document.getElementById("copyMessage");

    message.innerText = "✅ Meeting code copied!";

    setTimeout(function () {
        message.innerText = "";
    }, 2000);

}