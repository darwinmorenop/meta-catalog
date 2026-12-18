import { PermissionMap, ProfileSlug } from "src/app/shared/entity/user.profile.entity";

export interface LoginRcpEntity {
    user_id: string;
    user_full_name: string;
    user_theme: string;
    user_image: string | null;
    profile_permissions: PermissionMap;    
    profile_slug: ProfileSlug;
}
