# Auditoría de Evolución de Base de Datos — Antes vs. Después

> **Propósito:** Documentación técnica y forense que reconstruye, a partir del historial de commits de `meta-catalog` y del volcado local de Docker en `meta-catalog-supabase`, **qué estructura de base de datos tenía el proyecto cuando funcionaba**, **qué estructuras adoptó después** al iniciar la refactorización y **por qué dejó de funcionar**.

---

## 1. Resumen ejecutivo

El proyecto **Meta-Catalog (Yanbal-ERP)** funcionó de forma estable hasta mediados de **febrero de 2026** (último commit funcional de código: `c09ab3d`, 12/02/2026; volcado de respaldo: `20260217231833_esquema_inicial.sql` y `local_data.sql`, 17/02/2026).

### ¿Cómo era la base de datos cuando funcionaba («Antes»)?
1. **Entorno:** Instancia local de Supabase en Docker (`http://localhost:54321`) conectada desde Angular con una clave `sb_secret_...` (equivalente a `service_role`, con *bypass* total de RLS).
2. **Esquema único:** Todo el modelo vivía en el esquema **`public`** (1 extensión `ltree`, 11 `ENUM`, 22 tablas de dominio + 1 tabla residual accidental, 19 vistas y 35 funciones PL/pgSQL entre RPCs y triggers).
3. **Identidad numérica sin Supabase Auth:** No se utilizaba `auth.users` ni pantalla de `/login`. `public."user".id` era **`bigint` autoincremental** (`1, 2, 3...`), todas las claves foráneas de usuario en 10 tablas eran `bigint`, la jerarquía multinivel usaba `ltree` numérico (`1.4.2.3`) y el usuario activo se elegía en desarrollo guardando `activeUserId` en `localStorage`.

### ¿Qué estructura pasó a tener después («Después»)?
A partir del **18 de febrero de 2026** se encadenaron **tres transformaciones estructurales** sin migraciones SQL versionadas en el repositorio:

1. **Etapa 1 — Paso a Cloud, `UUID` y Supabase Auth (`13af602` → `ec046f4`, 18–25 feb 2026):**
   - Cambio a Supabase Cloud (`lrnissqrookdgshbamzq.supabase.co`) con clave pública `sb_publishable_...` (sujeta a RLS).
   - Conversión de `user.id` y de todas las FKs/parámetros RPC de usuario de **`bigint` a `uuid` (`string`)** para enlazar con `auth.users`.
   - Tipado estricto de perfiles mediante `ProfileSlug` (`client_free`, `client_basic`, `manager_pro`, `manager_ultra`, `admin`).
2. **Etapa 2 — Fragmentación Multi-Esquema y Vistas por Tier (`ab9a016`, 2 mar 2026):**
   - División del esquema `public` en **5 esquemas de dominio** (`catalog`, `users`, `sales`, `inventory`, `scrap`) + **esquemas dinámicos de vistas según el perfil activo** (`fromTier`: `free` / `client_free` / `client_basic` / `manager_pro` / `manager_ultra` / `admin`) + `public` residual para RPCs y vistas administrativas.
   - Renombrado de 5 vistas clave (`v_product_complete` → `v_products`, `v_cart_items` → `v_cart`, `v_sales_summary_detailed` → `v_sales`, `v_sale_full_details` → `v_sale_items`, `v_user_agenda` → `v_agenda`).
3. **Etapa 3 — Nuevo proyecto Cloud, reversión de `.schema()` en cliente y RPC `app_login` (`4fc713e`, 18 dic 2026, `HEAD` actual):**
   - Cambio a un segundo proyecto Cloud (`pgbrthdebaygvbpqjsee.supabase.co`).
   - Eliminación en Angular de los selectores explícitos `.schema(...)` / `fromTier(...)`, volviendo a consultar tablas, vistas y RPCs sobre el esquema expuesto por defecto, **pero conservando los 5 nombres nuevos de vistas** (`v_products`, `v_cart`, `v_sales`, `v_sale_items`, `v_agenda`) y los IDs `uuid`.
   - Sustitución de `UserService` por `AuthUserService` + nuevo RPC **`app_login(p_auth_id)`**, dejando sin embargo `currentUserNetwork` sin inicializar (`//TODO DELETE`), lo que provoca que `currentUser()` sea `null` en 16 pantallas tras iniciar sesión.

---

## 2. Mapa visual de la transición

```mermaid
flowchart LR
    subgraph ANTES["ANTES (Funcional — Docker Local)"]
        A0["Commits e5f33bc .. c09ab3d\n+ Backup 17/02/2026\nlocalhost:54321 (sb_secret)\n1 esquema: public\nuser.id = bigint | Sin auth.users"]
    end

    subgraph DESPUES["DESPUÉS (Refactorización y Ruptura)"]
        D1["Etapa 1 (18-25/02/2026)\nCommits 13af602 .. ec046f4\nCloud #1 (lrnissqrookdgshbamzq)\nuser.id = uuid (string)\nSupabase Auth + ProfileSlug\nsb_publishable (activa RLS)"]
        D2["Etapa 2 (02/03/2026)\nCommit ab9a016\n5 esquemas dominio:\ncatalog, users, sales, inventory, scrap\n+ esquemas por tier (fromTier)\n+ 5 vistas renombradas"]
        D3["Etapa 3 / HEAD (18/12/2026)\nCommit 4fc713e\nCloud #2 (pgbrthdebaygvbpqjsee)\nCliente sin .schema() explícito\nMantiene 5 vistas renombradas\nNuevo RPC app_login(p_auth_id)\ncurrentUser() = null en UI"]
    end

    A0 --> D1 --> D2 --> D3
```

---

## 3. Índice de documentos de esta carpeta

| Documento | Contenido detallado |
| :--- | :--- |
| [01 — Cronología de commits y entornos](./01-cronologia-commits-y-entornos.md) | Trazabilidad forense commit a commit desde el inicio del proyecto hasta `HEAD`, correlacionada con los archivos de backup de `meta-catalog-supabase` y los cambios en `environment.ts`. |
| [02 — Esquema ANTES (Funcional)](./02-esquema-antes-funcional.md) | Especificación completa de la base de datos funcional en Docker: diagrama ER, las 22 tablas (+1 residual), 11 enums, 19 vistas, 21 RPCs, 33 triggers, datos semilla y defectos latentes ya existentes. |
| [03 — Esquema DESPUÉS y comparativa](./03-esquema-despues-y-comparativa.md) | Estructura detallada de las arquitecturas posteriores (`ab9a016` multi-esquema y `4fc713e` `HEAD`) con tablas comparativas maestras **Antes vs. Después** (tablas, vistas, RPCs, tipos e identidad). |
| [04 — Diagnóstico de rupturas y recuperación](./04-diagnostico-de-rupturas.md) | Catálogo técnico de las **7 causas raíz** que dejaron inoperativo el sistema (bloqueo de `AuthUserService`, RLS sin políticas con `sb_publishable`, `UUID` vs `ltree`, firmas RPC, deriva de vistas/esquemas) y opciones de recuperación. |
| [05 — Auditoría profunda de SQL, seguridad y datos](./05-auditoria-profunda-sql-seguridad-y-datos.md) | Revisión microscópica del SQL y datasets: **7 bombas de relojería en PL/pgSQL/triggers** (`UPDATE` cartesiano en `complex_scrapUpdate`, triggers `updated_at` en tablas sin esa columna, `GRANT ALL TO anon` en 12 tablas sin RLS), bugs en vistas, 14 índices FK faltantes, objetos muertos y análisis de `local_data.sql` + `public/scrap.request.json` (`_CLIENT_`). |
| [06 — Auditoría del repo: lógica oculta, desajustes TS ↔ SQL y código legado](./06-auditoria-repo-logica-oculta-y-desajustes.md) | Todo lo que vive fuera de la BD: fallos contables en componentes UI (ventas/compras), fuga global de datos en el patrón `Scope` (`[]` = `'Todos'`), límite de 1 lista personalizada (`slug = 'custom'`), bloqueo de registro a clientes manuales, matriz completa de desajustes TypeScript ↔ SQL, contrato del scraper Python y código huérfano del prototipo Meta/Google Sheets. |
