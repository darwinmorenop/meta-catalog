import { Injectable, inject, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { LoggerService } from 'src/app/core/services/logger/logger.service';
import { SupabaseAuthService } from 'src/app/core/services/supabase/supabase.auth.service';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private supabaseAuthService = inject(SupabaseAuthService);
  private router = inject(Router);
  private logger = inject(LoggerService);
  private readonly CLASS_NAME = 'AuthService';

  session = signal<Session | null>(null);
  user = signal<User | null>(null);
  isInitialized = signal<boolean>(false);

  constructor() {
    this.logger.trace('Initializing AuthService', this.CLASS_NAME);

    // Initializing state directly from onAuthStateChange to avoid redundancy
    this.supabaseAuthService.onAuthStateChange((event, session) => {
      const context = 'onAuthStateChange';
      this.logger.trace(`Auth event: ${event}`, this.CLASS_NAME, context);
      this.handleAuthChange(event, session);

      // Only mark as initialized if it hasn't been done yet
      if (!this.isInitialized()) {
        this.isInitialized.set(true);
        this.logger.debug('Initial auth context determined', this.CLASS_NAME, context);
      }
    });

  }

  private handleAuthChange(event: AuthChangeEvent, session: Session | null) {
    this.logger.trace(`Auth event: ${event}`, this.CLASS_NAME);
    if (session) {
      this.session.set(session);
      this.user.set(session.user);
      this.logger.debug(`Updated session with user: ${session.user?.email ?? 'No email'}`, this.CLASS_NAME, event);
    } else {
      this.session.set(null);
      this.user.set(null);
      this.logger.warn(`Not found session`, this.CLASS_NAME, event);
    }

    if (event === 'SIGNED_OUT') {
      this.router.navigate(['/login']);
    }
  }

  isAuthenticated = computed(() => !!this.user());
}
