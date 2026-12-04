import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { CanvasRenderer } from '../../core/canvas-renderer';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../../core/models';
import { WhiteboardService } from '../../core/whiteboard.service';

type Tool = 'pen' | 'eraser' | 'emoji';

interface Point {
  x: number;
  y: number;
}

@Component({
  selector: 'app-board',
  imports: [FormsModule],
  templateUrl: './board.html',
  styleUrl: './board.scss',
})
export class Board implements AfterViewInit, OnDestroy {
  readonly whiteboard = inject(WhiteboardService);
  private readonly router = inject(Router);

  readonly boardWidth = BOARD_WIDTH;
  readonly boardHeight = BOARD_HEIGHT;

  readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  readonly chatListRef = viewChild<ElementRef<HTMLDivElement>>('chatList');

  readonly tool = signal<Tool>('pen');
  readonly color = signal('#111827');
  readonly brush = signal(6);
  readonly pendingEmoji = signal<string | null>(null);
  readonly draft = signal('');

  readonly palette = [
    '#111827',
    '#ef4444',
    '#f59e0b',
    '#10b981',
    '#3b82f6',
    '#8b5cf6',
  ];
  readonly emojis = ['😀', '😂', '❤️', '⭐', '🎨', '🔥', '👍', '🎉', '✅', '💡'];

  /** The eraser paints in the board colour, so it works with the existing Draw call. */
  readonly penColor = computed(() => (this.tool() === 'eraser' ? '#ffffff' : this.color()));

  readonly stateLabel = computed(() => {
    switch (this.whiteboard.connectionState()) {
      case 'connected':
        return 'Live';
      case 'connecting':
        return 'Connecting';
      case 'reconnecting':
        return 'Reconnecting';
      default:
        return 'Offline';
    }
  });

  private renderer: CanvasRenderer | null = null;
  private subscription: Subscription | null = null;
  private drawing = false;
  private lastPoint: Point | null = null;

  constructor() {
    // Keep the chat pinned to the newest message.
    effect(() => {
      this.whiteboard.messages();
      const list = this.chatListRef()?.nativeElement;
      if (list) {
        queueMicrotask(() => {
          list.scrollTop = list.scrollHeight;
        });
      }
    });
  }

  ngAfterViewInit(): void {
    const canvas = this.canvasRef().nativeElement;
    canvas.width = BOARD_WIDTH;
    canvas.height = BOARD_HEIGHT;
    this.renderer = new CanvasRenderer(canvas);

    this.subscription = this.whiteboard.board$.subscribe((event) => {
      if (!this.renderer) {
        return;
      }
      switch (event.type) {
        case 'op':
          this.renderer.draw(event.op);
          break;
        case 'history':
          this.renderer.clear();
          for (const op of event.ops) {
            this.renderer.draw(op);
          }
          break;
        case 'clear':
          this.renderer.clear();
          break;
      }
    });

    // Join already happened before this component existed, so the board the
    // server sent is waiting in the service. Draw it once, then live strokes
    // keep arriving through board$.
    const history = this.whiteboard.lastHistory();
    if (history && history.length > 0) {
      this.renderer.clear();
      for (const op of history) {
        this.renderer.draw(op);
      }
    }
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  setTool(tool: Tool): void {
    this.tool.set(tool);
    this.pendingEmoji.set(null);
  }

  pickColor(value: string): void {
    this.color.set(value);
    if (this.tool() === 'eraser') {
      this.tool.set('pen');
    }
  }

  onColorInput(event: Event): void {
    this.pickColor((event.target as HTMLInputElement).value);
  }

  onBrushInput(event: Event): void {
    this.brush.set(Number((event.target as HTMLInputElement).value));
  }

  toggleEmoji(emoji: string): void {
    this.pendingEmoji.set(this.pendingEmoji() === emoji ? null : emoji);
    this.tool.set('emoji');
  }

  clear(): void {
    this.whiteboard.clearBoard();
  }

  onPointerDown(event: PointerEvent): void {
    const point = this.toBoardPoint(event);
    if (!point) {
      return;
    }

    const emoji = this.pendingEmoji();
    if (emoji) {
      this.whiteboard.drawEmoji(emoji, point.x, point.y, this.brush() * 6, this.color());
      this.pendingEmoji.set(null);
      this.tool.set('pen');
      return;
    }

    this.drawing = true;
    this.lastPoint = point;
    this.canvasRef().nativeElement.setPointerCapture(event.pointerId);
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.drawing || !this.lastPoint) {
      return;
    }
    const point = this.toBoardPoint(event);
    if (!point) {
      return;
    }

    const dx = point.x - this.lastPoint.x;
    const dy = point.y - this.lastPoint.y;
    if (dx * dx + dy * dy < 2) {
      return; // ignore sub-pixel jitter
    }

    this.whiteboard.drawStroke(
      point.x,
      point.y,
      this.lastPoint.x,
      this.lastPoint.y,
      this.penColor(),
      this.brush(),
    );
    this.lastPoint = point;
  }

  onPointerUp(event: PointerEvent): void {
    this.drawing = false;
    this.lastPoint = null;
    const canvas = this.canvasRef().nativeElement;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  }

  send(event: Event): void {
    event.preventDefault();
    const text = this.draft();
    if (!text.trim()) {
      return;
    }
    this.whiteboard.sendMessage(text);
    this.draft.set('');
  }

  async leave(): Promise<void> {
    await this.whiteboard.disconnect();
    await this.router.navigate(['/join']);
  }

  /** Converts a pointer event into the fixed 1600x900 board space. */
  private toBoardPoint(event: PointerEvent): Point | null {
    const canvas = this.canvasRef().nativeElement;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }
    return {
      x: Math.round(((event.clientX - rect.left) / rect.width) * BOARD_WIDTH),
      y: Math.round(((event.clientY - rect.top) / rect.height) * BOARD_HEIGHT),
    };
  }
}
