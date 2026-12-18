import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';
import { UserEntity } from 'src/app/shared/entity/user.entity';
import { UserDashboardModel } from 'src/app/core/models/users/user.model';
import { UserNetworkDetail, UserSponsorEntity } from 'src/app/shared/entity/rcp/user.rcp.entity';
import { UserUtilsService } from 'src/app/core/services/admin/users/main/utils/user.utils.service';
import { TraceId } from 'src/app/shared/models/trace-id';
import { UserReadDaoSupabaseService } from './dao/user-read.dao.supabase.service';
import { LoginRcpEntity } from 'src/app/shared/entity/rcp/login.rcp.entity';

@Injectable({
  providedIn: 'root'
})
export class UserReadService {
  private userReadDaoSupabaseService = inject(UserReadDaoSupabaseService);
  private userUtilsService = inject(UserUtilsService);

  getAllDashboard(): Observable<UserDashboardModel[]> {
    return this.userReadDaoSupabaseService.getAll().pipe(
      map((users: UserEntity[]) => this.userUtilsService.mapToUserDashboardModel(users)))
  }

  getUserDetailWithNetwork(userId: string, traceId?: TraceId): Observable<UserNetworkDetail[]> {
    return this.userReadDaoSupabaseService.getUserDetailWithNetwork(userId, traceId);
  }

  getAvailableSponsors(editingUserId: string): Observable<UserSponsorEntity[]> {
    return this.userReadDaoSupabaseService.getAvailableSponsorsRpc(editingUserId);
  }

  findByPhoneOrEmail(phone?: string, email?: string): Observable<Partial<UserEntity> | null> {
    return this.userReadDaoSupabaseService.findByPhoneOrEmail(phone, email);
  }

  appLogin(authId: string): Observable<LoginRcpEntity | null> {
    return this.userReadDaoSupabaseService.appLogin(authId);
  }
}
