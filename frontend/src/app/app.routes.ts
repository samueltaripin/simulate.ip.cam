import { Routes } from '@angular/router';
import { VideosComponent } from './pages/videos/videos.component';
import { CamerasComponent } from './pages/cameras/cameras.component';

export const routes: Routes = [
  { path: '', redirectTo: 'videos', pathMatch: 'full' },
  { path: 'videos', component: VideosComponent },
  { path: 'cameras', component: CamerasComponent },
  { path: '**', redirectTo: 'videos' }
];
