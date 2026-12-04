import { Routes } from '@angular/router';
import { boardGuard } from './core/board.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'join' },
  {
    path: 'join',
    loadComponent: () => import('./pages/join/join').then((m) => m.Join),
  },
  {
    path: 'board/:room',
    canActivate: [boardGuard],
    loadComponent: () => import('./pages/board/board').then((m) => m.Board),
  },
  { path: '**', redirectTo: 'join' },
];
