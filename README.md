# Whiteboard

A **real-time collaborative whiteboard**. Several people open the page, draw on the same canvas, drop emojis and chat. Built with ASP.NET Core and SignalR.

## Features

- Shared drawing canvas with color and brush size, synced live to everyone
- Emoji stamps
- Clear the board for all users
- Join with a username, with join and leave notices
- Chat messages

## How it works

The `frontend/index.html` page draws on a canvas and talks to the SignalR hub at `/whiteboardhub` (`Draw`, `DrawEmoji`, `ClearBoard`, `Join`, `SendMessage`). The hub broadcasts every action to all connected clients.

## Tech stack

C#, ASP.NET Core, SignalR, HTML canvas and JavaScript.

## Run

```bash
cd backend/whiteboard
dotnet run
```

Then open `frontend/index.html` in several browser tabs and make sure the hub URL in the page points at the running backend.
