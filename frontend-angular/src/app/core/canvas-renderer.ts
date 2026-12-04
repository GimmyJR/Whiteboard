import { BoardOp } from './models';

/**
 * Thin wrapper around CanvasRenderingContext2D.
 *
 * Everything is drawn in the logical board coordinate space, so the renderer
 * never needs to know how big the canvas is on screen. Keeping this out of the
 * component means the drawing rules (line caps, emoji baseline, clear) live in
 * one place and the component only decides *when* to draw.
 */
export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('This browser does not support the 2D canvas API.');
    }
    this.ctx = ctx;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(op: BoardOp): void {
    if (op.kind === 'stroke') {
      this.drawStroke(op.prevX, op.prevY, op.x, op.y, op.color, op.size);
      return;
    }
    this.drawEmoji(op.emoji, op.x, op.y, op.size, op.color);
  }

  drawStroke(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    color: string,
    size: number,
  ): void {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = size;
    this.ctx.beginPath();
    this.ctx.moveTo(prevX, prevY);
    this.ctx.lineTo(x, y);
    this.ctx.stroke();
  }

  drawEmoji(emoji: string, x: number, y: number, size: number, color: string): void {
    this.ctx.save();
    this.ctx.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillStyle = color;
    this.ctx.fillText(emoji, x, y);
    this.ctx.restore();
  }
}
