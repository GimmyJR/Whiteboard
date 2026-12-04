/**
 * The board is drawn in a fixed logical coordinate space (1600 x 900).
 * Every client maps its own pixels into this space before sending, so a stroke
 * drawn on a small laptop lands in the same place on a large monitor.
 */
export const BOARD_WIDTH = 1600;
export const BOARD_HEIGHT = 900;

/** One drawing operation, as stored by the server and replayed to late joiners. */
export type BoardOp =
  | {
      kind: 'stroke';
      x: number;
      y: number;
      prevX: number;
      prevY: number;
      color: string;
      size: number;
    }
  | {
      kind: 'emoji';
      emoji: string;
      x: number;
      y: number;
      size: number;
      color: string;
    };

/** What the board component receives from the service. */
export type BoardEvent =
  | { type: 'op'; op: BoardOp }
  | { type: 'history'; ops: BoardOp[] }
  | { type: 'clear' };

export type ChatKind = 'user' | 'system';

export interface ChatMessage {
  id: number;
  user: string;
  text: string;
  kind: ChatKind;
  time: string;
}

export type ConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';
