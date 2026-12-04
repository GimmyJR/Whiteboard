using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;

namespace whiteboard.Hubs
{
    /// <summary>
    /// One drawing operation. Kept in room memory so a client that joins later
    /// can be sent everything that is already on the board.
    /// </summary>
    public sealed record BoardOp(
        string Kind,
        int X,
        int Y,
        int PrevX,
        int PrevY,
        string Color,
        int Size,
        string Emoji);

    public class Whiteboardhub : Hub
    {
        // Guard rails: nothing here may grow without a bound.
        private const int MaxOpsPerRoom = 5000;
        private const int MaxNameLength = 20;
        private const int MaxMessageLength = 500;
        private const int MaxEmojiLength = 16;
        private const int MaxCoordinate = 4000;
        private const int MaxBrushSize = 80;

        /// <summary>Per-room state: who is here and what has been drawn.</summary>
        private sealed class RoomState
        {
            public readonly object Gate = new();
            public readonly List<BoardOp> History = new();
            public readonly Dictionary<string, string> Members = new();
        }

        // The hub is created per method call, so shared state must be static.
        // A single server keeps every board in its own memory. Running more than
        // one instance would need a backplane (Redis) and sticky sessions.
        private static readonly ConcurrentDictionary<string, RoomState> Rooms = new();
        private static readonly ConcurrentDictionary<string, (string Room, string Name)> Sessions = new();

        /// <summary>
        /// Called by the client once the connection is open. Adds this connection
        /// to the room's SignalR group, sends back the board it has missed, and
        /// tells the room who arrived.
        /// </summary>
        public async Task Join(string? username, string? room)
        {
            var name = Clean(username, MaxNameLength, "Guest");
            var roomKey = NormalizeRoom(room);

            Sessions[Context.ConnectionId] = (roomKey, name);

            var state = Rooms.GetOrAdd(roomKey, _ => new RoomState());
            List<BoardOp> history;
            int count;
            lock (state.Gate)
            {
                state.Members[Context.ConnectionId] = name;
                history = new List<BoardOp>(state.History);
                count = state.Members.Count;
            }

            await Groups.AddToGroupAsync(Context.ConnectionId, roomKey);

            // Late joiner: the board as it stands, before any new stroke arrives.
            await Clients.Caller.SendAsync("ReceiveBoard", history);
            await Clients.Group(roomKey).SendAsync("UserJoined", name, count);
            await Clients.Caller.SendAsync(
                "ReceiveMessage", "System", $"Welcome to room '{roomKey}', {name}!");
        }

        public Task Draw(int x, int y, int prevX, int prevY, string? color, int size)
        {
            if (!TryGetSession(out var session))
            {
                return Task.CompletedTask;
            }

            var op = new BoardOp(
                "stroke",
                Clamp(x),
                Clamp(y),
                Clamp(prevX),
                Clamp(prevY),
                CleanColor(color),
                Math.Clamp(size, 1, MaxBrushSize),
                string.Empty);

            AddOp(session.Room, op);

            return Clients.Group(session.Room).SendAsync(
                "ReceiveDraw", op.X, op.Y, op.PrevX, op.PrevY, op.Color, op.Size);
        }

        public Task DrawEmoji(string? emoji, int x, int y, int size, string? color)
        {
            if (!TryGetSession(out var session))
            {
                return Task.CompletedTask;
            }

            var op = new BoardOp(
                "emoji",
                Clamp(x),
                Clamp(y),
                0,
                0,
                CleanColor(color),
                Math.Clamp(size, 1, 400),
                Clean(emoji, MaxEmojiLength, "😀"));

            AddOp(session.Room, op);

            return Clients.Group(session.Room).SendAsync(
                "ReceiveDrawEmoji", op.Emoji, op.X, op.Y, op.Size, op.Color);
        }

        public Task ClearBoard()
        {
            if (!TryGetSession(out var session))
            {
                return Task.CompletedTask;
            }

            var state = Rooms.GetOrAdd(session.Room, _ => new RoomState());
            lock (state.Gate)
            {
                state.History.Clear();
            }

            return Clients.Group(session.Room).SendAsync("ClearBoard");
        }

        /// <summary>
        /// The display name is taken from the session, not from the argument, so a
        /// client cannot post chat as somebody else. The parameter stays in the
        /// signature so the old JavaScript page keeps working.
        /// </summary>
        public Task SendMessage(string? user, string? message)
        {
            if (!TryGetSession(out var session))
            {
                return Task.CompletedTask;
            }

            var text = Clean(message, MaxMessageLength, string.Empty);
            if (text.Length == 0)
            {
                return Task.CompletedTask;
            }

            return Clients.Group(session.Room).SendAsync("ReceiveMessage", session.Name, text);
        }

        public override async Task OnDisconnectedAsync(Exception? exception)
        {
            if (Sessions.TryRemove(Context.ConnectionId, out var session))
            {
                var state = Rooms.GetOrAdd(session.Room, _ => new RoomState());
                int count;
                lock (state.Gate)
                {
                    state.Members.Remove(Context.ConnectionId);
                    count = state.Members.Count;
                }

                await Groups.RemoveFromGroupAsync(Context.ConnectionId, session.Room);
                await Clients.Group(session.Room).SendAsync("UserLeft", session.Name, count);
            }

            await base.OnDisconnectedAsync(exception);
        }

        private bool TryGetSession(out (string Room, string Name) session)
            => Sessions.TryGetValue(Context.ConnectionId, out session);

        private static void AddOp(string room, BoardOp op)
        {
            var state = Rooms.GetOrAdd(room, _ => new RoomState());
            lock (state.Gate)
            {
                state.History.Add(op);
                if (state.History.Count > MaxOpsPerRoom)
                {
                    // Oldest strokes go first: memory stays bounded on a long session.
                    state.History.RemoveRange(0, state.History.Count - MaxOpsPerRoom);
                }
            }
        }

        private static int Clamp(int value) => Math.Clamp(value, 0, MaxCoordinate);

        private static string Clean(string? value, int maxLength, string fallback)
        {
            var trimmed = (value ?? string.Empty).Trim();
            if (trimmed.Length == 0)
            {
                return fallback;
            }

            return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
        }

        private static string NormalizeRoom(string? room)
        {
            var cleaned = new string((room ?? string.Empty)
                .Trim()
                .ToLowerInvariant()
                .Where(c => char.IsLetterOrDigit(c) || c == '-')
                .ToArray());

            if (cleaned.Length == 0)
            {
                return "lobby";
            }

            return cleaned.Length <= 20 ? cleaned : cleaned[..20];
        }

        private static string CleanColor(string? color)
        {
            if (!string.IsNullOrWhiteSpace(color))
            {
                var value = color.Trim();
                var isHex = value.Length is 4 or 7 && value[0] == '#' &&
                            value.Skip(1).All(Uri.IsHexDigit);
                if (isHex)
                {
                    return value;
                }
            }

            return "#111827";
        }
    }
}
