# 01 — Cronología Forense de Commits y Entornos de Base de Datos

> **Fuentes contrastadas:** Historial completo de Git (`bdd3bf0` → `4fc713e`), historial de `src/environments/environment.ts` y archivos de respaldo en `/home/dbmoreno/projects/personal/meta-catalog-supabase/` (`20260217231833_esquema_inicial.sql`, `local_data.sql`, `supabase/snippets/*`, `supabase/.temp/project-ref`).

---

## 1. Evolución de entornos Supabase en `environment.ts`

El archivo `src/environments/environment.ts` solo cambió en **tres commits** a lo largo de toda la vida del repositorio, y cada cambio marca exactamente una época distinta de la base de datos:

| Etapa | Rango de commits | URL de Supabase (`supabaseUrl`) | Tipo de clave (`supabaseKey`) | Efecto sobre PostgreSQL / RLS |
| :--- | :--- | :--- | :--- | :--- |
| **Funcional (Docker Local)** | `e5f33bc` (31/12/2025) → `c09ab3d` (12/02/2026) | `http://localhost:54321` | `sb_secret_...` (clave secreta local CLI) | **Bypass total de RLS** (`service_role`). Todas las tablas eran accesibles aunque no tuvieran políticas `CREATE POLICY`. |
| **Transición Cloud #1** | `13af602` (18/02/2026) → `5e7325f` (13/12/2026) | `https://lrnissqrookdgshbamzq.supabase.co` | `sb_publishable_...` (clave pública cliente) | **RLS activo** bajo roles `anon` y `authenticated`. Coincide con `supabase/.temp/project-ref` del backup. |
| **Transición Cloud #2 (`HEAD`)** | `4fc713e` (18/12/2026) | `https://pgbrthdebaygvbpqjsee.supabase.co` | `sb_publishable_...` (clave pública cliente) | **RLS activo** en una nueva instancia Cloud independiente. |

---

## 2. Fase A — Construcción incremental cuando el proyecto funcionaba

Durante esta etapa toda la base de datos se desarrolló contra **Supabase en Docker local** (`localhost:54321`) dentro del esquema único **`public`**, sin usar `auth.users` y con identificadores numéricos (`bigint`) para todas las entidades salvo `user_profile`, `lists` y `list_items` (que nacieron con `uuid`).

| Fecha | Commit | Mensaje | Impacto en estructura de Base de Datos (`public`) |
| :--- | :--- | :--- | :--- |
| 31/12/2025 | `e5f33bc` | *Implement core product models, services, and Supabase integration* | Creación de `SupabaseService` apuntando a `http://localhost:54321`. Primeras tablas de catálogo (`product`, `category`, `brand`). |
| 03/01/2026 | `c455d5e` | *Implement initial catalog online management, category, product, and campaign features* | Incorporación de `campaign`, `product_campaign`, vista recursiva `v_categories_hierarchy` y `v_campaign_current`. |
| 06–11/01/2026 | `678fe0f`, `5ae5589`, `527395e` | *scrap*, *scrap v2*, *scrap v3* | Tablas `scrap` y `product_source`; vistas `v_scrap_summary`, `v_product_scrap_report`, `v_product_sources_aggregated`; RPCs masivos `complex_scrapInsert`, `complex_scrapUpdate`, `complex_scrapArchive`; triggers `unique_IsActive_product_source`, `fn_generate_internal_ean`, `fn_generate_product_slug`. |
| 13/01/2026 | `fef0088` | *media, edit* | Tablas `product_media` y `price_history`; vistas `v_product_media_dashboard`, `v_product_price_dashboard`, `v_product_complete`; RPC `complex_mediaOrder`; triggers `unique_IsMain_product_media` y `unique_isActive_priceHistory`. |
| 15–16/01/2026 | `a19034d`, `434ceb1` | *users, inventary-stock-entry* / *inventary-stock-entry_finish* | Tabla `"user"` (`id bigint`) con jerarquía multinivel `ltree` (`path`, triggers `update_user_path` y `propagate_path_change`), RPCs `get_user_network_details` y `get_available_sponsors`. Tabla `inventory_stock_entry`, vista `v_product_inventory_stock_entry_detailed` y RPC `get_product_stock_entry_dashboard_by_users`. |
| 17/01/2026 | `a5ead41` | *inbound finished* | Tabla `inventory_inbound`, vistas `v_inventory_inbound_dashboard` y `v_inventory_inbound_entries_detailed`, RPC transaccional `create_inbound_with_stock`. |
| 18/01/2026 | `2d525e5` | *sales finished* | Tablas `sale` y `sale_item`, vistas `v_sales_summary_detailed` y `v_sale_full_details`, RPCs `upsert_sale_with_items` y `get_product_sales_stats`, trigger `insertRow_OUT_inventory_movement`. |
| 19/01/2026 | `abe0ac5` | *inventory_movement finished* | Tabla `inventory_movement`, trigger `fn_handle_stock_movement` y RPC `get_movements_by_user_and_product`. |
| 19/01/2026 | `82c35a9` | *profile finished* | Tabla `user_profile` (`id uuid`, `permissions jsonb`, `slug text`) y FK `user.user_profile_id`. |
| 20/01/2026 | `445f678` | *agenda finished* | Tabla `user_agenda`, vista `v_user_agenda` y RPCs `add_user_agenda_flow` y `link_existing_user_agenda`. |
| 20–21/01/2026 | `00aa835`, `f94dcb4`, `c56b015` | *list + favorites*, *tacking*, *notifier-stock* | Tablas `lists`, `list_items`, `list_members`; vistas `v_list` y `v_list_items`; trigger `handle_new_user_setup` (crea listas de sistema al insertar usuario); RPCs `upsert_full_list`, `copy_list`, `upsert_single_list_item`, `fn_toggle_favorite`, `fn_toggle_tracking`, `fn_toggle_stock_notifier`. |
| 21/01/2026 | `d1a5423` | *cart finished* | Tabla `cart_items`, vista `v_cart_items`, trigger `delete_item_cart_if_zero` y RPC `fn_change_cart_quantity`. |
| 22/01/2026 | `fd72da7`, `f2b1412`, `e04ecd4` | *store finished* / *access permissions* | RPC `fn_get_products_with_user_context(p_user_id bigint)` que une `v_product_complete` con favoritos, tracking, avisos de stock, listas y carrito del usuario activo. |
| 02/02/2026 | `1864e70` | *scrap-using api (python)* | Angular delega la aplicación de cambios de scraping a un microservicio Python (`http://localhost:8000/api/scrap`), manteniendo en BD las tablas/vistas de scrap. |
| **12/02/2026** | **`c09ab3d`** | ***"refactor"*** | **Último commit funcional sobre el esquema original.** Añade columnas estructuradas a `product_attributes` (`details jsonb`, `security`, `texture_finish`, `spf_level`, `key_ingredients`, `skin_concerns`) y expone `attribute_details` en `v_product_complete`. |

---

## 3. El Punto de Corte — El Backup de Docker (`17/02/2026 23:18:33`)

Cinco días después de `c09ab3d` y **menos de dos horas antes** del primer commit de cambio de estructura (`13af602`, 18/02/2026 01:12:00), se generó el backup conservado en `/home/dbmoreno/projects/personal/meta-catalog-supabase/`:

- **`20260217231833_esquema_inicial.sql` (4.333 líneas):** Migración inicial generada por Supabase CLI (`2026-02-17 23:18:33`) con **todo el DDL exacto** de la base de datos Docker funcional.
- **`local_data.sql` (400 líneas):** Volcado `pg_dump` (PostgreSQL 17.6) con los datos reales de prueba que hacían funcionar la app local (8 usuarios con `id` `1..10`, 2 perfiles en `user_profile`, 25 listas, 4 contactos de agenda, 2 marcas, 4 categorías, 2 campañas, 5 productos cosméticos completos con precios, atributos enriquecidos, imágenes y fuentes de scrap).
- **`supabase/snippets/*.sql` (18 archivos):** Consultas y borradores guardados en el SQL Editor del Supabase Studio local durante enero y febrero de 2026.
- **`supabase/.temp/project-ref` y `pooler-url`:** Muestran que esa misma noche se vinculó el proyecto CLI local con el proyecto Cloud `lrnissqrookdgshbamzq` (`aws-1-eu-west-2.pooler.supabase.com`) para empezar a migrar.

> **Conclusión clave:** `20260217231833_esquema_inicial.sql` + `local_data.sql` representan **al 100% la fotografía exacta de la base de datos cuando la aplicación funcionaba**, sin ninguna modificación posterior aplicada todavía. En `supabase/migrations/` no se volvió a guardar ninguna migración posterior.

---

## 4. Fase B — Los commits que cambiaron la estructura de BD y rompieron el sistema

### Etapa 1: Paso a Cloud, `user.id` como `UUID` y Supabase Auth (18–25 feb 2026)

| Fecha | Commit | Mensaje | Cambios introducidos hacia la Base de Datos |
| :--- | :--- | :--- | :--- |
| **18/02/2026 01:12** | **`13af602`** | ***user Id as string*** | 1) Cambia `environment.ts` de `localhost:54321` (`sb_secret`) a `lrnissqrookdgshbamzq.supabase.co` (`sb_publishable`).<br>2) Cambia en **54 archivos** todos los IDs de usuario (`user.id`, `sponsor_id`, `user_owner_id`, `user_id`, `owner_id`, `contact_id`, `user_source_id`, `user_target_id`) de `number` (`bigint`) a `string` (`uuid`). |
| **18/02/2026 01:57** | **`37b2831`** | ***login start to dev*** | Introduce `AuthService` sobre `supabase.auth` (`auth.users`), pantalla `/login` y `authGuard`. `UserService` pasa a llamar `getUserDetailWithNetwork(authUser.id)` asumiendo que `public."user".id` coincide con el `uuid` de `auth.users` creado por un trigger tras `signUp`. |
| **24/02/2026 01:24** | **`a8885fe`** | ***auth improve*** | Añade flujo `/reset-password` (`updateUser`), permite `userId: string \| null` en `ProductStoreDaoSupabaseService` (`fn_get_products_with_user_context`) y persiste `settings` en `UserDaoSupabaseService.mapToDb`. |
| **25/02/2026 06:58** | **`711cef1`**, **`ec046f4`** | ***mejoras en el header (v1 y v2)*** | Introduce el enum `ProfileSlug` (`client_free`, `client_basic`, `manager_pro`, `manager_ultra`, `admin`) exigiendo que `user_profile.slug` tenga esos 5 identificadores exactos para calcular pesos jerárquicos y simular perfiles. |

### Etapa 2: División en múltiples esquemas PostgreSQL (2 mar 2026)

| Fecha | Commit | Mensaje | Cambios introducidos hacia la Base de Datos |
| :--- | :--- | :--- | :--- |
| **02/03/2026 01:23** | **`ab9a016`** | ***starting using different schemas*** | Refactoriza **65 archivos**. Reemplaza `SupabaseService` por `admin/supabase/supabase.service.ts` con métodos por esquema:<br>- **5 esquemas de tablas:** `catalog`, `sales`, `users`, `inventory`, `scrap`.<br>- **Esquemas dinámicos de vistas por tier (`fromTier`):** `activeSchema` arranca en `'free'` y cambia con `setSchema(profile.slug)` al perfil del usuario.<br>- **Renombra 5 vistas:** `v_products`, `v_cart`, `v_sales`, `v_sale_items`, `v_agenda`.<br>- Deja 12 vistas y los 18 RPCs apuntando aún a `public`. |

*(Nota: Entre `cf87bf0` y `5e7325f`, el 13/12/2026, únicamente se añadieron documentos funcionales en `/docs` describiendo el código tal como había quedado en `ab9a016`, sin tocar código ni base de datos).*

### Etapa 3: Segundo proyecto Cloud, reversión de `.schema()` y nuevo RPC `app_login` (18 dic 2026 — `HEAD`)

| Fecha | Commit | Mensaje | Cambios introducidos hacia la Base de Datos |
| :--- | :--- | :--- | :--- |
| **18/12/2026 22:18** | **`4fc713e`** | ***local backup*** (`HEAD`) | Refactoriza **83 archivos**:<br>1) Cambia `environment.ts` al proyecto Cloud `pgbrthdebaygvbpqjsee.supabase.co` (`sb_publishable`).<br>2) Elimina `admin/supabase/supabase.service.ts` (`fromCatalog`, `fromUsers`, `fromSales`, `fromInventory`, `fromScrap`, `fromTier`) y vuelve a usar `.from(...)` y `.rpc(...)` sin `.schema()` explícito en todos los DAOs.<br>3) **Mantiene** sin embargo los 5 nombres nuevos de vistas (`v_products`, `v_cart`, `v_sales`, `v_sale_items`, `v_agenda`) y los IDs de usuario como `string` (`uuid`).<br>4) Añade el nuevo RPC **`app_login({ p_auth_id })`** (`LoginRcpEntity`).<br>5) Elimina `UserService` y crea `AuthUserService` + `AuthUserAdminService`, dejando `currentUserNetwork` sin cargar tras `app_login` (`//TODO DELETE`). |
