import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { WhiteboardService } from '../../core/whiteboard.service';

@Component({
  selector: 'app-join',
  imports: [FormsModule],
  templateUrl: './join.html',
  styleUrl: './join.scss',
})
export class Join {
  private readonly whiteboard = inject(WhiteboardService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly username = signal('');
  readonly room = signal(this.route.snapshot.queryParamMap.get('room') ?? 'demo');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly serverUrl = environment.hubUrl;

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }

    const username = this.username().trim();
    const room = this.room().trim().toLowerCase();

    if (username.length < 2) {
      this.error.set('Pick a name with at least 2 characters.');
      return;
    }
    if (!/^[a-z0-9-]{3,20}$/.test(room)) {
      this.error.set('Room code: 3 to 20 characters, letters, numbers or dashes.');
      return;
    }

    this.error.set(null);
    this.busy.set(true);
    try {
      await this.whiteboard.connect(environment.hubUrl, room, username);
      await this.router.navigate(['/board', room]);
    } catch {
      this.error.set(
        this.whiteboard.lastError() ??
          'Could not connect to the whiteboard server. Is the backend running?',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
