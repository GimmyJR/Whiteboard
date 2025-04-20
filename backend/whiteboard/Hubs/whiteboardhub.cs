using Microsoft.AspNetCore.SignalR;

namespace whiteboard.Hubs
{
    public class Whiteboardhub:Hub
    {
        public async Task Draw(int x, int y,int prevX, int prevY,string color,int size)
        {
            await Clients.All.SendAsync("ReceiveDraw",x,y,prevX,prevY,color,size);
        }

        public async Task ClearBoard()
        {
            await Clients.All.SendAsync("ClearBoard");
        }

        public async Task Join(string username)
        {
            await Clients.All.SendAsync("UserJoined", username, Context.ConnectionId.Count());
            await Clients.Caller.SendAsync("ReceiveMessage", "System", "Welcome to the whiteboard!");
        }

        public async Task SendMessage(string user, string message)
        {
            await Clients.All.SendAsync("ReceiveMessage", user, message);
        }

        public override async Task OnDisconnectedAsync(Exception exception)
        {
            await Clients.All.SendAsync("UserLeft", Context.ConnectionId, Context.ConnectionId.Count());
            await base.OnDisconnectedAsync(exception);
        }

        public async Task DrawEmoji(string emoji, int x, int y, int size, string color)
        {
            await Clients.All.SendAsync("ReceiveDrawEmoji", emoji, x, y, size, color);
        }
    }
}
