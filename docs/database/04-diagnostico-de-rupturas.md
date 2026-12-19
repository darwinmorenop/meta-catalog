# 04 — Diagnóstico Técnico: Por Qué Dejó de Funcionar

> **Objetivo:** Consolidar todas las causas raíz (tanto en PostgreSQL/Supabase como en el acoplamiento con Angular) que hicieron que el proyecto pasara de funcionar en Docker local (`c09ab3d`) a quedar inoperativo tras los commits `13af602` → `ab9a016` → `4fc713e`.

---

## 1. Resumen de las 7 causas raíz de la ruptura

| # | Severidad | Capa | Causa raíz | Introducida en |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Bloqueante** | Frontend ↔ RPC | `AuthUserService` llama a `app_login`, pero **nunca inicializa `currentUserNetwork`**, dejando `currentUser() === null` en 16 pantallas. | `4fc713e` (`HEAD`) |
| **2** | **Bloqueante** | Supabase / RLS | Paso de `sb_secret` a `sb_publishable` sobre **10 tablas con `ENABLE ROW LEVEL SECURITY` y 0 políticas `CREATE POLICY`**. | `13af602` / `4fc713e` |
| **3** | **Bloqueante** | PostgreSQL (`ltree`) | `user.id` pasó a `UUID`, pero el trigger `update_user_path()` hace `NEW.id::text::ltree`; los guiones `-` del UUID son **ilegales en `ltree`**. | `13af602` |
| **4** | **Bloqueante** | PostgreSQL (Vistas/RPCs) | **5 vistas renombradas**, **16 RPCs con firmas `bigint` → `uuid`** y **nuevo RPC `app_login`** sin migraciones SQL versionadas al saltar entre 3 entornos. | `13af602` / `ab9a016` / `4fc713e` |
| **5** | **Alta** | Multi-Schema (`ab9a016`) | División en 11 esquemas (`catalog`, `users`, `sales`, `inventory`, `scrap`, `free`, `<ProfileSlug>`) con cuerpos PL/pgSQL aún apuntando a `public.*`, `activeSchema = 'free'` inexistente y `inventory_stock_entry` en `catalog`. | `ab9a016` |
| **6** | **Alta** | Datos / Perfiles | Desalineación entre `ProfileSlug` (`client_free`, `client_basic`, ...) y los datos/SQL originales (`slug = 'cliente'` en `add_user_agenda_flow`, `slug = NULL` en Admin). | `711cef1` / `ec046f4` |
| **7** | **Media** | Simulación Admin | `AuthUserAdminService.simulateProfileSlug()` dejó comentada la actualización de estado (`//this.authUserService.currentUserProfile.set(...)`). | `4fc713e` (`HEAD`) |

---

## 2. Detalle técnico de cada ruptura

### Ruptura 1 — `AuthUserService.currentUser()` devuelve siempre `null` tras iniciar sesión (`4fc713e`)
En `src/app/core/services/auth/user/auth.user.service.ts`:
- Al autenticarse en Supabase Auth, el `effect()` ejecuta `this.userReadService.appLogin(authUser.id)` (RPC `app_login`) y guarda la respuesta únicamente en `this.currentUserData.set(loginRcpEntity)`.
- Sin embargo, las señales heredadas de `UserService`:
  ```ts
  currentUserNetwork = signal<UserNetworkDetail[] | null>(null); //TODO DELETE
  currentUser = computed(() => { ... }); // TODO DELETE
  ```
  **nunca se pueblan durante el login** (solo cambian si un administrador ejecuta manualmente `AuthUserAdminService.simulateUser(...)`).
- **Consecuencia directa:** Los **16 componentes de negocio** que leen `authUserService.currentUser()` o `currentUserNetwork()` (`StoreDashboardComponent`, `CartDashboardComponent`, `InventoryInboundDashboardComponent`, `InventoryInboundRegisterComponent`, `InventoryMovementDashboardComponent`, `ProductInventoryStockDashboardComponent`, `SaleDashboardComponent`, `SaleInventoryDashboardComponent`, `SaleRegisterComponent`, `AccountComponent`, `UserAgendaDashboardComponent`, `UserAgendaDialogComponent`, `UserListDashboardComponent`, `UserListEditComponent`, `UserListFavoritesComponent`, `UserListNotifierComponent`, `UserListTrackingComponent`) reciben `null`. En `/store`, por ejemplo, cualquier acción muestra *"Debe seleccionar un usuario activo"* y `/users/account` aparece vacío.

---

### Ruptura 2 — Bloqueo silencioso por RLS al cambiar `sb_secret` por `sb_publishable` (`13af602` y `4fc713e`)
En `20260217231833_esquema_inicial.sql`:
- **10 tablas fundamentales** tienen activado Row Level Security:
  `campaign`, `cart_items`, `category`, `product`, `product_campaign`, `product_source`, `sale`, `sale_item`, `scrap` y `"user"`.
- En las 4.333 líneas del volcado **no existe ni una sola sentencia `CREATE POLICY`**.
- **Por qué antes funcionaba:** En Docker local (`c09ab3d`), `environment.ts` usaba `sb_secret_...` (clave local de Supabase CLI), que otorga privilegios `service_role` (`BYPASSRLS`).
- **Por qué dejó de funcionar:** Al cambiar en `13af602` y `4fc713e` a `sb_publishable_...`, las peticiones se ejecutan como `anon` o `authenticated`. En PostgreSQL, una tabla con `ENABLE ROW LEVEL SECURITY` y sin políticas **deniega por defecto todas las filas** (`SELECT` devuelve `[]` vacío y `INSERT`/`UPDATE`/`DELETE` lanzan error `42501: new row violates row-level security policy`).

---

### Ruptura 3 — Incompatibilidad de `UUID` con `public.ltree` en triggers de `"user"` (`13af602`)
- En el esquema funcional, `"user".id` era `bigint` y el trigger `trg_01_update_path_before` ejecutaba `update_user_path()`:
  ```sql
  NEW.path := v_parent_path || NEW.id::text::ltree;
  ```
  Con enteros generaba rutas válidas como `'1.4.2.3'`.
- El tipo `ltree` de PostgreSQL **solo acepta letras, dígitos y guion bajo (`[A-Za-z0-9_]`)** en cada etiqueta.
- Al convertir `"user".id` a `uuid` (`550e8400-e29b-41d4-a716-446655440000`), cualquier `INSERT` o cambio de `sponsor_id` falla con **`syntax error at or near "-"`** al castear `NEW.id::text::ltree`, salvo que el trigger reemplace `-` por `_` (`replace(NEW.id::text, '-', '_')::ltree`).

---

### Ruptura 4 — Deriva entre 3 entornos sin migraciones SQL en `supabase/migrations/`
- El directorio `meta-catalog-supabase/supabase/migrations/` solo contiene `20260217231833_esquema_inicial.sql` (el esquema antiguo `public` con `bigint`).
- Posteriormente la app apuntó primero a `lrnissqrookdgshbamzq.supabase.co` (`13af602`..`ab9a016`) y después a `pgbrthdebaygvbpqjsee.supabase.co` (`4fc713e`).
- Para que el código actual (`HEAD` `4fc713e`) funcione contra cualquier instancia Supabase, esa base de datos necesita obligatoriamente cambios que **no están en el SQL de backup**:
  1. Las 5 vistas con sus **nuevos nombres**: `v_products`, `v_cart`, `v_sales`, `v_sale_items`, `v_agenda`.
  2. La nueva función RPC **`app_login(p_auth_id)`**.
  3. Las **10 tablas con columnas de usuario migradas a `uuid`** y las **16 funciones RPC** reescritas de `bigint` / `bigint[]` / `::bigint` a `uuid` / `uuid[]` / `::uuid`.
  4. Un trigger en `auth.users` (o flujo de alta) que sincronice cada cuenta autenticada con `public."user"`.

---

### Ruptura 5 — Lo que falló durante el experimento Multi-Schema (`ab9a016`)
Cuando en `ab9a016` se intentó separar la BD en `catalog`, `users`, `sales`, `inventory`, `scrap` y esquemas por tier (`fromTier`):
1. **Exposición en PostgREST:** Por defecto Supabase solo expone `public` y `graphql_public` en la API REST; cualquier llamada `.schema('catalog')` o `.schema('client_free')` falla con `The schema must be one of the following: public, graphql_public` si no se añaden los 11 esquemas a `pgrst.db_schemas` y se otorgan `GRANT USAGE ON SCHEMA`.
2. **Esquema inicial `'free'` inexistente:** `SupabaseService` arrancaba con `activeSchema = 'free'`, que no coincide con ningún `ProfileSlug` (`client_free`). Toda consulta previa a terminar de cargar el perfil apuntaba a `free.v_products`.
3. **DAO apuntando al esquema equivocado:** `ProductInventoryStockEntryDaoSupabaseService` hacía `fromCatalog('inventory_stock_entry')` buscando la tabla de lotes en `catalog` en lugar de `inventory`.
4. **35 funciones PL/pgSQL acopladas a `public.*`:** Todos los RPCs y triggers tenían referencias explícitas a `public.product`, `public."user"`, `public.lists`, `public.cart_items`, etc.; al mover las tablas de esquema, las vistas y RPCs que seguían en `public` perdían sus tablas origen.

---

### Ruptura 6 — Choque de `ProfileSlug` con datos semilla y funciones SQL (`711cef1`..`4fc713e`)
- En `local_data.sql`, los perfiles tenían `slug = NULL` (*Administrador total*) y `slug = 'cliente'` (*Cliente*).
- El código actual exige en `PermissionService.hasProfile()` y `AuthUserAdminService` que `profile_slug` sea uno de: `'client_free'`, `'client_basic'`, `'manager_pro'`, `'manager_ultra'`, `'admin'`.
- Además, la función SQL `add_user_agenda_flow` busca `SELECT id FROM user_profile WHERE slug = 'cliente' LIMIT 1`; si los slugs se actualizaron a `client_free`/`client_basic`, el alta de contactos en Agenda devuelve error *"No existe el perfil con slug cliente"*.

---

### Ruptura 7 — Simulación de perfil desactivada en `HEAD` (`4fc713e`)
- En `src/app/core/services/admin/auth/auth.user.admin.service.ts` (línea 103), `simulateProfileSlug(slug)` tiene comentada la mutación de estado (`//this.authUserService.currentUserProfile.set(targetProfile);`), por lo que el selector de simulación de perfil en la barra superior registra un log pero no cambia los permisos en la interfaz.

---

## 3. Caminos recomendados para recuperar el proyecto

Dependiendo de qué objetivo prefieras priorizar, existen dos rutas limpias apoyadas en el backup de `meta-catalog-supabase`:

### Opción A — Restauración rápida al estado 100% funcional en Docker
1. Levantar Supabase local con `20260217231833_esquema_inicial.sql` + `local_data.sql`.
2. Volver o crear una rama desde el commit **`c09ab3d`** (12/02/2026), corrigiendo únicamente los 3 pequeños bugs latentes en triggers/funciones SQL documentados en `02-esquema-antes-funcional.md`.

### Opción B — Consolidar la arquitectura actual (`HEAD` `4fc713e`) con migraciones SQL versionadas
1. **Mantener un único esquema expuesto (`public`)** (tal como ya asumen los DAOs de `4fc713e`) en lugar de fragmentar en 11 esquemas PostgREST, gobernando la seguridad con **políticas RLS reales** + vistas.
2. **Crear en `supabase/migrations/` una migración versionada** a partir de `20260217231833_esquema_inicial.sql` que:
   - Convierta `"user".id` y las 10 tablas relacionadas de `bigint` a `uuid`.
   - Adapte `update_user_path()` usando `replace(NEW.id::text, '-', '_')::ltree`.
   - Renombre o cree alias de las 5 vistas (`v_products`, `v_cart`, `v_sales`, `v_sale_items`, `v_agenda`).
   - Actualice las 16 firmas RPC a `uuid` / `uuid[]` y añada `app_login(p_auth_id uuid)`.
   - Defina políticas `CREATE POLICY` para las 10 tablas con RLS activo y actualice `user_profile.slug` a los 5 valores de `ProfileSlug` (ajustando `add_user_agenda_flow` a `'client_free'`).
3. **Completar `AuthUserService` en Angular:** Tras recibir `loginRcpEntity` desde `app_login`, cargar `getUserDetailWithNetwork(loginRcpEntity.user_id)` (o poblar `currentUser` directamente desde `currentUserData`) para que las 16 pantallas dispongan de usuario activo y red comercial.
