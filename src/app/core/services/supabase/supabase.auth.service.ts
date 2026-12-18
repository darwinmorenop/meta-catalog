import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseService } from 'src/app/core/services/supabase/supabase.service';
import { Router } from '@angular/router';
import { from, Observable, of } from 'rxjs';
import { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { LoggerService } from 'src/app/core/services/logger/logger.service';

@Injectable({
    providedIn: 'root'
})
export class SupabaseAuthService {
    private supabaseAuth = inject(SupabaseService).getSupabaseClient().auth;
    private logger = inject(LoggerService);
    private readonly CLASS_NAME = SupabaseAuthService.name;

    constructor() {
    }

    signIn(email: string): Observable<any> {
        // Magic link is often preferred, but user might want password. 
        // Usually a "Magic Link" is standard for premium Supabase setups.
        return from(this.supabaseAuth.signInWithOtp({ email }));
    }

    signInWithPassword(email: string, password: string): Observable<any> {
        return from(this.supabaseAuth.signInWithPassword({ email, password }));
    }

    signUp(email: string, password: string, data: any): Observable<any> {
        return from(this.supabaseAuth.signUp({
            email,
            password,
            options: {
                data: data // Contiene first_name, last_name, etc. que el trigger capturará
            }
        }));
    }

    signInWithOAuth(provider: 'google' | 'facebook' | 'apple'): Observable<any> {
        return from(this.supabaseAuth.signInWithOAuth({
            provider: provider,
            options: {
                redirectTo: window.location.origin
            }
        }));
    }

    resetPassword(email: string): Observable<any> {
        return from(this.supabaseAuth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/reset-password`,
        }));
    }

    updatePassword(password: string): Observable<any> {
        return from(this.supabaseAuth.updateUser({ password }));
    }

    signOut(): Observable<any> {
        return from(this.supabaseAuth.signOut());
    }

    getSession(): Observable<any> {
        return from(this.supabaseAuth.getSession());
    }

    onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): Observable<any> {
        const { data: subscription } = this.supabaseAuth.onAuthStateChange(callback);
        return of(subscription);
    }

    getCurrentUser(): Observable<any> {
        return from(this.supabaseAuth.getUser());
    }
}
