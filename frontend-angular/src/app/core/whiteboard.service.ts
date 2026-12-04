import { Injectable, computed, signal } from '@angular/core';
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { Subject } from 'rxjs';
import {
  BoardEvent,
  BoardOp,
  ChatKind,
  ChatMessage,
  ConnectionState,
} from './models';

const MAX_CHAT_MESSAGES = 200;

/**
 * The single place that talks to the SignalR hub at /whiteboardhub.
 *
 * Low-frequency state (connection, presence, chat) is exposed as signals so the
 * templates react to it. Drawing is exposed as an rxjs Subject instead: it can
 * fire dozens of times per second and the canvas is drawn imperatively, so
 * pushing every stroke through change detection would only cost frames.
 */
@Injectable({ providedIn: 'root' })
export class WhiteboardService {
  readonly connectionState = signal<ConnectionState>('idle');
  readonly isConnected = computed(() => this.connectionState() === 'connected');
  readonly lastError = signal<string | null>(null);
  readonly room = signal('');
  readonly username = signal('');
  readonly usersOnline = signal(0);
  readonly messages = signal<ChatMessage[]>([]);

  /** Drawing events from the server (live strokes, history replay, clear). */
  readonly board$ = new Subject<BoardEvent>();

  /**
   * The board the server sent when this client joined. The board component is
   * created after Join returns, so it reads this on init and then listens to
   * board$ for live strokes.
   */
  private readonly _lastHistory = signal<BoardOp[] | null>(null);
  readonly lastHistory = this._lastHistory.asReadonly();

  private connection: HubConnection | null = null;
  private messageSeq = 0;
  private joinedRoom = '';

  /** Opens the connection and joins a room. Throws if the server is unreachable. */
  async connect(hubUrl: string, room: string, username: string): Promise<void> {
    await this.disconnect();

    this.room.set(room);
    this.username.set(username);
    this.joinedRoom = room;
    this.messages.set([]);
    this.usersOnline.set(0);
    this._lastHistory.set(null);
    this.lastError.set(null);
    this.connectionState.set('connecting');

    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl)
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(LogLevel.Warning)
      .build();

    this.registerHandlers(connection);
    this.connection = connection;

    try {
      await connection.start();
      this.connectionState.set('connected');
      // Join takes the username and the room; the hub adds this connection to a
      // SignalR group named after the room and replies with the board history.
      await connection.invoke('Join', username, room);
    } catch (error) {
      this.connectionState.set('disconnected');
      this.lastError.set(
        `Could not reach the whiteboard server at ${hubUrl}. ` +
          'Check that the backend is running and that its CORS policy allows this origin.',
      );
      await this.disconnect();
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    const connection = this.connection;
    this.connection = null;
    this.joinedRoom = '';
    if (connection) {
      await connection.stop().catch(() => undefined);
    }
    this.connectionState.set('idle');
  }

  /** Local echo of the line we just drew, so the drawer sees it before the round trip. */
  drawStroke(
    x: number,
    y: number,
    prevX: number,
    prevY: number,
    color: string,
    size: number,
  ): void {
    const op: BoardOp = { kind: 'stroke', x, y, prevX, prevY, color, size };
    this.board$.next({ type: 'op', op });
    this.invoke('Draw', x, y, prevX, prevY, color, size);
  }

  drawEmoji(emoji: string, x: number, y: number, size: number, color: string): void {
    const op: BoardOp = { kind: 'emoji', emoji, x, y, size, color };
    this.board$.next({ type: 'op', op });
    this.invoke('DrawEmoji', emoji, x, y, size, color);
  }

  clearBoard(): void {
    this.board$.next({ type: 'clear' });
    this.invoke('ClearBoard');
  }

  sendMessage(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    this.invoke('SendMessage', this.username(), trimmed);
  }

  private invoke(method: string, ...args: unknown[]): void {
    const connection = this.connection;
    if (!connection || connection.state !== HubConnectionState.Connected) {
      return;
    }
    connection.invoke(method, ...args).catch((error: unknown) => {
      // eslint-disable-next-line no-console
      console.error(`Hub call ${method} failed`, error);
    });
  }

  private registerHandlers(connection: HubConnection): void {
    connection.on(
      'ReceiveDraw',
      (x: number, y: number, prevX: number, prevY: number, color: string, size: number) => {
        this.board$.next({
          type: 'op',
          op: { kind: 'stroke', x, y, prevX, prevY, color, size },
        });
      },
    );

    connection.on(
      'ReceiveDrawEmoji',
      (emoji: string, x: number, y: number, size: number, color: string) => {
        this.board$.next({ type: 'op', op: { kind: 'emoji', emoji, x, y, size, color } });
      },
    );

    connection.on('ClearBoard', () => {
      this.board$.next({ type: 'clear' });
    });

    connection.on('ReceiveBoard', (ops: BoardOp[]) => {
      const history = ops ?? [];
      this._lastHistory.set(history);
      this.board$.next({ type: 'history', ops: history });
    });

    connection.on('ReceiveMessage', (user: string, text: string) => {
      const isSystem = user === 'System';
      this.pushMessage(isSystem ? 'System' : user, text, isSystem ? 'system' : 'user');
    });

    connection.on('UserJoined', (user: string, count: number) => {
      this.usersOnline.set(count);
      this.pushMessage(user, `${user} joined the board`, 'system');
    });

    connection.on('UserLeft', (user: string, count: number) => {
      this.usersOnline.set(count);
      this.pushMessage(user, `${user} left the board`, 'system');
    });

    connection.onreconnecting(() => this.connectionState.set('reconnecting'));

    connection.onreconnected(async () => {
      this.connectionState.set('connected');
      // A reconnected client is a new connection on the server, so it has to
      // join the room again and will receive a fresh copy of the board.
      if (this.joinedRoom) {
        try {
          await connection.invoke('Join', this.username(), this.joinedRoom);
        } catch {
          this.connectionState.set('disconnected');
        }
      }
    });

    connection.onclose(() => this.connectionState.set('disconnected'));
  }

  private pushMessage(user: string, text: string, kind: ChatKind): void {
    const now = new Date();
    const time = `${now.getHours().toString().padStart(2, '0')}:${now
      .getMinutes()
      .toString()
      .padStart(2, '0')}`;

    const next: ChatMessage[] = [
      ...this.messages(),
      { id: ++this.messageSeq, user, text, kind, time },
    ];
    this.messages.set(
      next.length > MAX_CHAT_MESSAGES ? next.slice(next.length - MAX_CHAT_MESSAGES) : next,
    );
  }
}
