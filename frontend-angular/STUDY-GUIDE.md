# Study guide: the Angular whiteboard

Read these in order. Each one is short, and after them you can explain the whole
app end to end. About 2 hours of reading, less if you already know Angular.

> لكل ملف سطر بالعربي تحت، عشان تعرف أهميته بسرعة قبل ما تقرا.

## 1. `src/app/core/whiteboard.service.ts` (most important)

The only file that knows SignalR exists. It builds the connection, registers the
seven server events, exposes state as signals, and keeps the board history that
arrived while the join screen was still showing.

> أهم ملف في المشروع. هو المكان الوحيد اللي بيكلم الـSignalR، وبيحوّل الأحداث لـsignals.

Questions you will get:

- *Why a service and not the component?* Two screens need the connection: the
  join screen opens it, the board screen uses it. A root service keeps it alive
  across the navigation instead of reconnecting.
- *Why `withAutomaticReconnect` and a `Join` on reconnect?* A reconnect is a new
  connection id on the server, so the client has to rejoin the room and will
  receive a fresh board.
- *Why does `lastHistory` exist?* `Join` is invoked before the board component
  is created, so the history event arrives with nobody listening. The service
  stores it and the board draws it on init.
- *What happens if the hub is down?* `connect()` rejects, the join screen shows
  the error, and the user stays on the form.

## 2. `src/app/pages/board/board.ts` + `board.html`

The canvas wiring: pointer events, the tool state, the chat, leaving. Read the
`toBoardPoint()` method carefully, that is the coordinate mapping.

> هنا الرسم نفسه: تحويل إحداثيات الماوس لمساحة 1600×900، والأدوات، والشات.

Questions:

- *Why `setPointerCapture`?* So a stroke keeps tracking when the pointer leaves
  the canvas and comes back, and `pointerup` is not lost.
- *Why the distance check in `onPointerMove`?* Skips sub-pixel moves so you do
  not flood the hub with useless events.
- *Why `pointerup`, `pointercancel` and `pointerleave` all end the stroke?* Any
  of them can be the last event the browser sends.

## 3. `src/app/core/canvas-renderer.ts`

Forty lines around `CanvasRenderingContext2D`. Line caps, emoji baseline, clear.

> ملف صغير بيلف حوالين الـcanvas API. لو سألوك عن الـcanvas ابدأ منه.

## 4. `src/app/core/board.guard.ts` and `app.routes.ts`

Lazy routes and the guard that sends a cold `/board/demo` load back to the join
screen with the room prefilled.

> الجارد بيمنع إنك تفتح البورد من غير اتصال، وبيرجعك لشاشة الدخول والغرفة متعبّية.

## 5. `src/app/core/models.ts`

The 1600x900 space and the `BoardOp` union. This is why two clients agree on
where a line is.

> الاتفاق على مساحة إحداثيات واحدة هو سبب إن الرسم بيظهر في نفس المكان عند الكل.

## 6. The backend: `backend/whiteboard/Hubs/whiteboardhub.cs`

Read `Join`, then `Draw`, then `OnDisconnectedAsync`. Notice `Rooms`,
`Sessions`, `Groups.AddToGroupAsync`, and the `lock` around room state.

> الباك إند: الأوض بقت SignalR groups، والتاريخ في الذاكرة، والعدّاد بقى عدد الأعضاء.

Questions:

- *Why `static` dictionaries?* The hub is created per call, so instance fields
  would be thrown away after every method.
- *Why `lock (state.Gate)`?* Two connections can touch one room at the same
  time; the lock keeps the history list and the member count consistent.
- *Why groups instead of `Clients.All`?* `Clients.All` sends every stroke to
  every room. `Clients.Group(room)` sends it to one board.

## Demo script (2 minutes)

1. Two tabs, same room code, show the presence count going to 2.
2. Draw in one tab, let them watch the other.
3. Stamp an emoji, send a chat message.
4. Open a third tab, same room: the board is already there (history).
5. Open a tab with another room code: empty board, count 1.
6. Press Clear: every tab clears.

## What to say when asked "what was hard?"

The honest answer: making two clients agree on the same pixel, and the history
that arrives before the component exists. Both are in this guide.
