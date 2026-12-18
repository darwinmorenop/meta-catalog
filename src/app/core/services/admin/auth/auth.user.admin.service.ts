import { Injectable, inject, signal, effect, untracked } from '@angular/core';
import { UserDashboardModel } from 'src/app/core/models/users/user.model';
import { UserProfile, ProfileSlug } from 'src/app/shared/entity/user.profile.entity';
import { UserProfileService } from 'src/app/core/services/admin/users/profile/user.profile.service';
import { UserReadService } from 'src/app/core/services/admin/users/main/read/user-read.service';
import { LoggerService } from 'src/app/core/services/logger/logger.service';
import { AuthUserService } from 'src/app/core/services/auth/user/auth.user.service';
import { UserNetworkDetail } from 'src/app/shared/entity/rcp/user.rcp.entity';

@Injectable({
  providedIn: 'root'
})
export class AuthUserAdminService {
  private userReadService = inject(UserReadService);
  private userProfileService = inject(UserProfileService);
  private loggerService = inject(LoggerService);
  private authUserService = inject(AuthUserService);

  private readonly CLASS_NAME = AuthUserAdminService.name;

  // All users cached for selection in admin dashboard
  users = signal<UserDashboardModel[]>([]);

  // All available profiles for simulation
  availableProfiles = signal<UserProfile[]>([]);

  originalProfileSlug = signal<ProfileSlug | null>(null);

  constructor() {
    // Escuchar cambios en el perfil del usuario base para cargar datos de administración si es necesario
    effect(() => {
      const profile = this.authUserService.currentUserData();
      
      if (profile) {
        // Usamos untracked para evitar que el efecto se suscriba a originalProfileSlug y evitar la doble ejecución
        untracked(() => {
          if (!this.originalProfileSlug()) {
            this.originalProfileSlug.set(profile.profile_slug);
          }
        });

        if (profile.profile_slug === ProfileSlug.admin) {
          this.loadAdminGlobalData();
        }else if (profile.profile_slug === ProfileSlug.manager_ultra) {
          this.loadManagerUltraGlobalData(null);
        }
      }
    });
  }

  private loadAdminGlobalData() {
    this.loggerService.debug('Loading admin global data', this.CLASS_NAME);
    
    // Load all available profiles for simulation
    this.userProfileService.getAll().subscribe(profiles => {
      this.availableProfiles.set(profiles);
      this.loggerService.debug('Admin profiles loaded', this.CLASS_NAME);
    });

    // Load ALL users dashboard (high privilege operation)
    this.userReadService.getAllDashboard().subscribe(users => {
      this.users.set(users);
      this.loggerService.debug('Admin users loaded', this.CLASS_NAME);
    });
  }

  private loadManagerUltraGlobalData(network: UserNetworkDetail[] | null) {
    this.loggerService.debug('Loading manager ultra global data', this.CLASS_NAME);
    // Load ALL users dashboard (high privilege operation)
    this.userReadService.getAllDashboard().subscribe(users => {
      this.users.set(users);
    });
  }

  /**
   * Simulates a different user by loading their network into the AuthUserService
   */
  simulateUser(user: UserDashboardModel | null) {
    if (!user) {
      this.authUserService.currentUserNetwork.set(null);
      return;
    }
    this.loggerService.debug(`Simulating user: ${user.id}`, this.CLASS_NAME);
    this.userReadService.getUserDetailWithNetwork(user.id).subscribe(network => {
      this.authUserService.currentUserNetwork.set(network);
    });
  }

  /**
   * Simulates a different permission profile
   */
  simulateProfileSlug(slug: ProfileSlug) {
    const targetProfile = this.availableProfiles().find(p => p.slug === slug);

    if (!targetProfile) {
      this.loggerService.warn(`Profile with slug ${slug} not found`, this.CLASS_NAME);
      return;
    }

    this.loggerService.info(`Simulating profile: ${slug}`, this.CLASS_NAME);
    
    // Actualizamos el perfil en el servicio base para que los guards y vistas reaccionen
    //this.authUserService.currentUserProfile.set(targetProfile);
  }
}
