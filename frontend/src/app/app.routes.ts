import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home.page';

export const routes: Routes = [
  { path: '', component: HomePage },
  {
    path: 'tv/:code',
    loadComponent: () => import('./pages/stage/stage.page').then((m) => m.StagePage),
  },
  {
    path: 'festa/:code',
    loadComponent: () => import('./pages/party/party.page').then((m) => m.PartyPage),
  },
  { path: '**', redirectTo: '' },
];
