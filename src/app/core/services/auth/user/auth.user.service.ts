import { Injectable, inject, signal, effect, computed } from '@angular/core';
import { UserNetworkDetail } from 'src/app/shared/entity/rcp/user.rcp.entity';
import { AuthService } from 'src/app/core/services/auth/auth.service';
import { UserReadService } from 'src/app/core/services/admin/users/main/read/user-read.service';
import { LoggerService } from 'src/app/core/services/logger/logger.service';
import { LoginRcpEntity } from 'src/app/shared/entity/rcp/login.rcp.entity';

@Injectable({
  providedIn: 'root'
})
export class AuthUserService {
  private userReadService = inject(UserReadService);
  private loggerService = inject(LoggerService);
  private authService = inject(AuthService);

  private readonly CLASS_NAME = AuthUserService.name;

  // The full network of the currently active user
  currentUserNetwork = signal<UserNetworkDetail[] | null>(null); //TODO DELETE

  // The root user of the current network (the active user itself)
  currentUser = computed(() => {
    const network = this.currentUserNetwork();
    if (!network || network.length === 0) return null;
    return network.find(u => u.relativeLevel === 0) || network[0];
  }); // TODO DELETE

  // The permissions profile of the current user
  currentUserData = signal<LoginRcpEntity | null>(null);

  // Loading state
  isInitialized = signal(false);

  private lastProcessedUserId: string | null = null;

  constructor() {
    // Sincronizar con Supabase Auth
    effect(() => {
      const isAuthInitialized = this.authService.isInitialized();
      if (!isAuthInitialized){
        this.loggerService.debug('Auth is not initialized, waiting for it to be initialized', this.CLASS_NAME);
        return;
      }

      const authUser = this.authService.user();
      
      if (authUser) {
        if (authUser.id === this.lastProcessedUserId) {
          this.loggerService.info('User is same as last processed user', this.CLASS_NAME);
          return;
        }
        this.lastProcessedUserId = authUser.id;

        this.userReadService.appLogin(authUser.id).subscribe({
          next: (loginRcpEntity) => {
            this.currentUserData.set(loginRcpEntity);
            this.isInitialized.set(true);
          },
          error: (err) => {
            this.loggerService.error('Error loading user detail with network', err);
            this.isInitialized.set(true);
            this.lastProcessedUserId = null;
          }
        });
      } else {
        this.loggerService.warn('User has no auth user', this.CLASS_NAME);
        this.lastProcessedUserId = null;
        this.isInitialized.set(true);
      }
    });
  }
}
