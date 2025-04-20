let username = "";
const canvas = document.getElementById("whiteboard");
const ctx = canvas.getContext("2d");
let drawing = false;
let prevX = 0, prevY = 0;
let color = document.getElementById("colorPicker").value;
let size = document.getElementById("sizePicker").value;

const connection = new signalR.HubConnectionBuilder()
    .withUrl("https://localhost:7220/whiteboardhub") 
    .build();


connection.start()
    .then(() => {
        username = prompt("Enter your username:") || "Anonymous";
        connection.invoke("Join", username);
    })
    .catch(err => console.error("Connection error:", err));

connection.on("ReceiveDraw", (x, y, prevX, prevY, color, size) => {
    drawLine(prevX, prevY, x, y, color, size);
});

connection.on("ClearBoard", () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
});

connection.on("ReceiveMessage", (user, message) => {
    addMessage(user, message);
});

connection.on("UserJoined", (user, count) => {
    addSystemMessage(`${user} joined the session`);
    document.getElementById("usersOnline").textContent = `${count} users online`;
});

connection.on("UserLeft", (user, count) => {
    addSystemMessage(`${user} left the session`);
    document.getElementById("usersOnline").textContent = `${count} users online`;
});

function sendMessage() {
    const input = document.getElementById("messageInput");
    const message = input.value.trim();
    if (message) {
        connection.invoke("SendMessage", username, message);
        input.value = "";
    }
}

function addMessage(user, message) {
    const chat = document.getElementById("chatMessages");
    const div = document.createElement("div");
    div.className = "message user-message";
    div.innerHTML = `<strong>${user}:</strong> ${message}`;
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
}

function addSystemMessage(message) {
    const chat = document.getElementById("chatMessages");
    const div = document.createElement("div");
    div.className = "message system-message";
    div.textContent = message;
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
}

function toggleEmojiPalette() {
    const palette = document.getElementById("emojiPalette");
    palette.style.display = palette.style.display === "block" ? "none" : "block";
}

function addEmoji(emoji) {
    const x = prevX + 15;
    const y = prevY + 15;
    ctx.font = `${size * 5}px Arial`;
    ctx.fillText(emoji, x, y);
    connection.invoke("DrawEmoji", emoji, x, y, size * 5, color);
    toggleEmojiPalette();
}

connection.on("ReceiveDraw", (x, y, prevX, prevY, color, size) => {
    drawLine(prevX, prevY, x, y, color, size);
});

connection.on("ClearBoard", () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
});

canvas.addEventListener("mousedown", (e) => {
    drawing = true;
    [prevX, prevY] = [e.offsetX, e.offsetY];
});

canvas.addEventListener("mousemove", (e) => {
    if (!drawing) return;
    let x = parseInt(e.offsetX);
    let y = parseInt(e.offsetY);
    prevX = parseInt(prevX); 
    prevY = parseInt(prevY);
    drawLine(prevX, prevY, x, y, color, size);
    connection.invoke("Draw", x, y, parseInt(prevX), parseInt(prevY), color, parseInt(size)).catch(err => console.error(err));
    [prevX, prevY] = [x, y];
});

canvas.addEventListener("mouseup", () => drawing = false);
canvas.addEventListener("mouseout", () => drawing = false);

function drawLine(x1, y1, x2, y2, color, size) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}

function clearBoard() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    connection.invoke("ClearBoard").catch(err => console.error(err));
}

document.getElementById("colorPicker").addEventListener("change", (e) => {
    color = e.target.value;
});

document.getElementById("sizePicker").addEventListener("change", (e) => {
    size = parseInt(e.target.value);
});

function resizeCanvas() {
    const container = document.querySelector('.whiteboard-section');
    canvas.width = container.offsetWidth - 40; 
    canvas.height = canvas.offsetHeight; 
}

resizeCanvas();

window.addEventListener('resize', resizeCanvas);