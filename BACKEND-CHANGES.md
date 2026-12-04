# What changed in the backend, and how to apply it

Two files are replaced. Nothing else in `backend/whiteboard` changes.

- `backend/whiteboard/Hubs/whiteboardhub.cs`
- `backend/whiteboard/Program.cs`

Copy both over the ones in your repo, then:

```bash
cd backend/whiteboard
dotnet build
dotnet run --launch-profile http
```

## `whiteboardhub.cs`

| Change | Why |
| --- | --- |
| `Join(string username, string room)` and `Groups.AddToGroupAsync` | Rooms. Every other method now sends to `Clients.Group(room)` instead of `Clients.All`, so two boards do not see each other's strokes. |
| `RoomState` + `Sessions` static dictionaries | The hub is created per call, so room membership, names and the drawing history have to live outside the instance. |
| `ReceiveBoard(history)` sent to the caller in `Join` | A client that joins late gets the board as it stands. |
| Online count = `state.Members.Count` | The old code used `Context.ConnectionId.Count()`, the length of the connection id string, which is always 36. |
| `UserLeft` sends the name | It used to send `Context.ConnectionId`, so chat showed a GUID instead of a person. |
| `SendMessage` uses the name from the session | A client can no longer post chat as somebody else. The `user` parameter stays so the old page still compiles and runs. |
| Bounds: 5000 ops per room, 500-char messages, 20-char names, coordinates clamped to 0..4000, brush size 1..80, hex-only colours | Nothing on a server should grow without a limit because a browser asked it to. |
| `OnDisconnectedAsync(Exception? exception)` | Matches the base signature, removes the nullable warning. |

## `Program.cs`

| Change | Why |
| --- | --- |
| CORS origins `http://localhost:4200` and `http://127.0.0.1:4200` added | The Angular dev server. The old list had 4200 already; 127.0.0.1 was missing and `ng serve` can be reached either way. |
| `UseDefaultFiles()` + `UseStaticFiles()` | Lets the same process serve the built Angular app from `wwwroot`. |
| `MapFallbackToFile("index.html")` | Client routes like `/board/demo` are not files; without this a refresh or a shared link returns 404. |
| `UseHttpsRedirection()` removed | With the `http` profile there is no HTTPS port to redirect to, so it only logged a warning. Add it back if you deploy behind HTTPS. |

`UseAuthorization()` is kept even though no endpoint requires a policy yet, so
adding `[Authorize]` later does not silently do nothing.

## Not changed, but worth knowing

- `backend/whiteboard/whiteboard.csproj` pins `Microsoft.AspNetCore.SignalR` 1.2.0.
  That package is not needed on .NET 8 (SignalR is in the shared framework) but
  it is harmless. You can delete the line and the project still builds.
- The old `frontend/` folder still works. Leave it or delete it once the Angular
  app is in place.
