import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { WhiteboardService } from './whiteboard.service';

/**
 * The board lives on a live SignalR connection, so there is nothing to show on a
 * cold page load. If someone opens /board/demo directly (or refreshes), send them
 * back to the join screen with the room code already filled in.
 */
export const boardGuard: CanActivateFn = (route) => {
  const whiteboard = inject(WhiteboardService);
  const router = inject(Router);

  if (whiteboard.isConnected()) {
    return true;
  }

  return router.createUrlTree(['/join'], {
    queryParams: { room: route.paramMap.get('room') ?? null },
  });
};
