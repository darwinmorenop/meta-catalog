# 03 — Estructura de Base de Datos DESPUÉS y Comparativa Completa

> **Referencias analizadas:** Commits `13af602`..`ec046f4` (*Etapa 1: UUID + Auth*), `ab9a016` (*Etapa 2: Multi-Schema + Vistas por Tier*) y `4fc713e` (`HEAD`, *Etapa 3: Fachada sin `.schema()` + `app_login`*).

---

## 1. ¿Qué estructura pasó a tener la base de datos después?

A diferencia del estado funcional (respaldado íntegramente en `20260217231833_esquema_inicial.sql`), **los cambios posteriores de base de datos se aplicaron directamente sobre instancias remotas de Supabase Cloud (`lrnissqrookdgshbamzq` y luego `pgbrthdebaygvbpqjsee`) sin guardar nuevas migraciones SQL en `meta-catalog-supabase/supabase/migrations/`**.

Sin embargo, los DAOs, servicios de autenticación y entidades TypeScript del repositorio revelan con total exactitud las **dos arquitecturas de base de datos** que se construyeron sucesivamente tras abandonar el esquema original.

---

### 1.1 Primera arquitectura nueva: Modelo Multi-Esquema + Vistas por Tier (`ab9a016`, 02/03/2026)

En el commit `ab9a016` (*"starting using different schemas"*), la base de datos dejó de ser un único esquema `public` y se repartió en **hasta 11 esquemas PostgreSQL**:

```mermaid
flowchart TB
    subgraph AUTH["Esquema Supabase Auth"]
        AU["auth.users (id uuid)"]
    end

    subgraph DOMAINS["5 Esquemas de Dominio (Tablas Base)"]
        CAT["schema: catalog\nbrand, category, campaign,\nproduct, product_attributes,\nproduct_campaign, product_media,\nprice_history\n(+ inventory_stock_entry por error en DAO)"]
        USR["schema: users\nuser (id uuid), user_profile (ProfileSlug),\nuser_agenda, lists, list_items, list_members"]
        SAL["schema: sales\ncart_items, sale, sale_item"]
        INV["schema: inventory\ninventory_inbound, inventory_movement"]
        SCR["schema: scrap\nscrap, product_source"]
    end

    subgraph TIERS["Esquemas Dinámicos por Perfil — fromTier(view)"]
        T1["schemas: free | client_free | client_basic | manager_pro | manager_ultra | admin\nVistas renombradas:\nv_products, v_cart, v_sales, v_sale_items, v_agenda"]
    end

    subgraph PUB["Esquema public (Residual / Híbrido)"]
        P1["12 vistas antiguas aún consultadas en public:\nv_campaign_current, v_categories_hierarchy,\nv_product_media_dashboard, v_product_price_dashboard,\nv_product_scrap_report, v_scrap_summary,\nv_product_sources_aggregated, v_list, v_list_items,\nv_inventory_inbound_dashboard, v_inventory_inbound_entries_detailed,\nv_product_inventory_stock_entry_detailed\n+ Todos los RPCs (.rpc sin .schema)"]
    end

    AU --> USR
    DOMAINS --> TIERS
    DOMAINS --> PUB
```

---

### 1.2 Segunda arquitectura nueva (`HEAD` actual): Esquema expuesto único + Vistas renombradas + RPC `app_login` (`4fc713e`, 18/12/2026)

En el commit `4fc713e` (*"local backup"*, apuntando al nuevo proyecto `pgbrthdebaygvbpqjsee.supabase.co`), se **eliminó del frontend** `admin/supabase/supabase.service.ts` (`fromCatalog`, `fromUsers`, `fromSales`, `fromInventory`, `fromScrap`, `fromTier` y `setSchema`). Todos los DAOs volvieron a llamar `getSupabaseClient().from(...)` y `.rpc(...)` sobre el esquema expuesto por defecto (`public`, ya sea manteniendo las tablas directamente en `public` o exponiendo vistas/sinónimos en `public` sobre esquemas internos), **pero consolidando cuatro cambios estructurales permanentes respecto a la BD funcional original**:

1. **Todos los identificadores de usuario son `uuid` (`string`)** en tablas, vistas y funciones RPC.
2. **Integración obligatoria con `auth.users` mediante un nuevo RPC `app_login(p_auth_id)`:**
   - Recibe `p_auth_id` (el `id` UUID de `auth.users`) y devuelve una fila con la estructura `LoginRcpEntity`:
     - `user_id: uuid/text` (desacoplando potencialmente `auth.users.id` del `user.id` de negocio mediante `external_auth_id` o relación 1:1)
     - `user_full_name: text`
     - `user_theme: text`
     - `user_image: text | null`
     - `profile_permissions: jsonb` (`PermissionMap`)
     - `profile_slug: text` (`'client_free' | 'client_basic' | 'manager_pro' | 'manager_ultra' | 'admin'`)
3. **5 vistas principales renombradas de forma definitiva:**
   - `v_product_complete` → **`v_products`**
   - `v_cart_items` → **`v_cart`**
   - `v_sales_summary_detailed` → **`v_sales`**
   - `v_sale_full_details` → **`v_sale_items`**
   - `v_user_agenda` → **`v_agenda`**
4. **Perfiles estandarizados con `ProfileSlug`:** `user_profile.slug` pasa de ser opcional (`NULL` / `'cliente'`) a exigir los 5 slugs de planes del ERP (`client_free`, `client_basic`, `manager_pro`, `manager_ultra`, `admin`).

---

## 2. Matriz comparativa maestra: ANTES vs. DESPUÉS

### 2.1 Comparativa global de arquitectura

| Dimensión | ANTES (Funcional — hasta `c09ab3d` / Backup Docker) | DESPUÉS — Etapa Multi-Schema (`ab9a016`) | DESPUÉS — Estado Actual `HEAD` (`4fc713e`) |
| :--- | :--- | :--- | :--- |
| **Instancia Supabase** | Docker local (`http://localhost:54321`) | Cloud #1 (`lrnissqrookdgshbamzq.supabase.co`) | Cloud #2 (`pgbrthdebaygvbpqjsee.supabase.co`) |
| **Clave en cliente** | `sb_secret_...` (**ignora RLS**) | `sb_publishable_...` (**aplica RLS**) | `sb_publishable_...` (**aplica RLS**) |
| **Esquemas usados por Angular** | Solo `public` | `catalog`, `users`, `sales`, `inventory`, `scrap`, `<tier>` (`free`/`client_free`/...) y `public` | Esquema por defecto (`public`) sin `.schema()` en cliente |
| **Autenticación** | Ninguna (`localStorage.activeUserId`) | `supabase.auth` (`auth.users.id === user.id`) | `supabase.auth` + RPC `app_login(p_auth_id)` |
| **Tipo de `"user".id` y FKs** | **`bigint`** (`number`: `1, 2, 3...`) | **`uuid`** (`string`) | **`uuid`** (`string`) |
| **Ruta jerárquica `user.path`** | `ltree` de enteros (`1.4.2.3`) | `ltree` sobre usuarios `uuid` *(conflicto con `-`)* | `ltree` sobre usuarios `uuid` *(conflicto con `-`)* |
| **Slugs en `user_profile`** | Texto libre (`NULL`, `'cliente'`) | `ProfileSlug` (usado además como nombre de esquema PostgreSQL en `setSchema`) | `ProfileSlug` (`client_free`, `client_basic`, `manager_pro`, `manager_ultra`, `admin`) |

---

### 2.2 Comparativa tabla por tabla (22 tablas de dominio)

| Tabla | Esquema ANTES (`c09ab3d`) | Esquema en `ab9a016` | Esquema en `HEAD` (`4fc713e`) | Cambios en columnas PK / FK entre ANTES y DESPUÉS |
| :--- | :--- | :--- | :--- | :--- |
| `brand` | `public.brand` | `catalog.brand` | `public.brand` | Sin cambios (`id bigint`) |
| `category` | `public.category` | `catalog.category` | `public.category` | Sin cambios (`id bigint`, `parent_id bigint`) |
| `campaign` | `public.campaign` | `catalog.campaign` | `public.campaign` | Sin cambios (`id bigint`) |
| `product` | `public.product` | `catalog.product` | `public.product` | Sin cambios (`id bigint`) |
| `product_attributes` | `public.product_attributes` | *(implícito `catalog`)* | `public.product_attributes` | Sin cambios (`product_id bigint`) |
| `product_campaign` | `public.product_campaign` | *(implícito `catalog`)* | `public.product_campaign` | Sin cambios (`id bigint`) |
| `product_media` | `public.product_media` | `catalog.product_media` | `public.product_media` | Sin cambios (`id bigint`, `product_id bigint`) |
| `price_history` | `public.price_history` | `catalog.price_history` | `public.price_history` | Sin cambios (`id bigint`, `product_id bigint`) |
| `scrap` | `public.scrap` | `scrap.scrap` | `public.scrap` | Sin cambios (`id bigint`, `campaign_id bigint`) |
| `product_source` | `public.product_source` | *(implícito `scrap`)* | `public.product_source` | Sin cambios (`id bigint`, `product_id bigint`) |
| `"user"` | `public."user"` | `users."user"` | `public."user"` | **`id`: `bigint` → `uuid`**<br>**`sponsor_id`: `bigint` → `uuid`**<br>**`user_owner_id`: `bigint` → `uuid`** |
| `user_profile` | `public.user_profile` | `users.user_profile` | `public.user_profile` | `id uuid` igual; **`slug` pasa a requerir `ProfileSlug`** |
| `user_agenda` | `public.user_agenda` | `users.user_agenda` | `public.user_agenda` | **`owner_id`: `bigint` → `uuid`**<br>**`contact_id`: `bigint` → `uuid`** |
| `lists` | `public.lists` | `users.lists` | `public.lists` | `id uuid` igual; **`owner_id`: `bigint` → `uuid`** |
| `list_items` | `public.list_items` | `users.list_items` | `public.list_items` | Sin cambios (`id uuid`, `list_id uuid`, `product_id bigint`) |
| `list_members` | `public.list_members` | *(implícito `users`)* | `public.list_members` | **`user_id`: `bigint` → `uuid`** |
| `cart_items` | `public.cart_items` | `sales.cart_items` | `public.cart_items` | **`user_id`: `bigint` → `uuid`** |
| `inventory_inbound` | `public.inventory_inbound` | `inventory.inventory_inbound` | `public.inventory_inbound` | **`user_source_id`: `bigint` → `uuid`**<br>**`user_target_id`: `bigint` → `uuid`** |
| `inventory_stock_entry` | `public.inventory_stock_entry` | `catalog.inventory_stock_entry` *(bug DAO)* | `public.inventory_stock_entry` | **`user_owner_id`: `bigint` → `uuid`** |
| `inventory_movement` | `public.inventory_movement` | *(implícito `inventory`)* | `public.inventory_movement` | **`user_owner_id`: `bigint` → `uuid`** |
| `sale` | `public.sale` | *(implícito `sales`)* | `public.sale` | **`user_source_id`: `bigint` → `uuid`**<br>**`user_target_id`: `bigint` → `uuid`** |
| `sale_item` | `public.sale_item` | *(implícito `sales`)* | `public.sale_item` | **`user_source_id`: `bigint` → `uuid`** |

---

### 2.3 Comparativa vista por vista (cambios de nombre y de esquema)

| Vista ANTES (`c09ab3d`) | Vista en `ab9a016` | Vista en `HEAD` (`4fc713e`) | ¿Cambió de nombre o tipos? |
| :--- | :--- | :--- | :--- |
| `public.v_product_complete` | **`<tier>.v_products`** | **`public.v_products`** | **RENOMBRADA** (`v_product_complete` → `v_products`) |
| `public.v_cart_items` | **`<tier>.v_cart`** | **`public.v_cart`** | **RENOMBRADA** (`v_cart_items` → `v_cart`) + `user_id uuid` |
| `public.v_sales_summary_detailed` | **`<tier>.v_sales`** | **`public.v_sales`** | **RENOMBRADA** (`v_sales_summary_detailed` → `v_sales`) + IDs usuario `uuid` |
| `public.v_sale_full_details` | **`<tier>.v_sale_items`** | **`public.v_sale_items`** | **RENOMBRADA** (`v_sale_full_details` → `v_sale_items`) + IDs usuario `uuid` |
| `public.v_user_agenda` | **`<tier>.v_agenda`** | **`public.v_agenda`** | **RENOMBRADA** (`v_user_agenda` → `v_agenda`) + `owner_id`/`contact_id`/`user_owner_id uuid` |
| `public.v_list` | `public.v_list` | `public.v_list` | Mismo nombre · `owner_id uuid` |
| `public.v_list_items` | `public.v_list_items` | `public.v_list_items` | Mismo nombre · `owner_id uuid` |
| `public.v_inventory_inbound_dashboard` | `public.v_inventory_inbound_dashboard` | `public.v_inventory_inbound_dashboard` | Mismo nombre · `source_user_id`/`target_user_id uuid` |
| `public.v_inventory_inbound_entries_detailed` | `public.v_inventory_inbound_entries_detailed` | `public.v_inventory_inbound_entries_detailed` | Mismo nombre · `source_user_id`/`target_user_id uuid` |
| `public.v_product_inventory_stock_entry_detailed` | `public.v_product_inventory_stock_entry_detailed` | `public.v_product_inventory_stock_entry_detailed` | Mismo nombre · `user_owner_id uuid` |
| `public.v_campaign_current` | `public.v_campaign_current` | `public.v_campaign_current` | Sin cambios |
| `public.v_categories_hierarchy` | `public.v_categories_hierarchy` | `public.v_categories_hierarchy` | Sin cambios |
| `public.v_product_media_dashboard` | `public.v_product_media_dashboard` | `public.v_product_media_dashboard` | Sin cambios |
| `public.v_product_price_dashboard` | `public.v_product_price_dashboard` | `public.v_product_price_dashboard` | Sin cambios |
| `public.v_product_scrap_report` | `public.v_product_scrap_report` | `public.v_product_scrap_report` | Sin cambios |
| `public.v_product_sources_aggregated` | `public.v_product_sources_aggregated` | `public.v_product_sources_aggregated` | Sin cambios |
| `public.v_scrap_summary` | `public.v_scrap_summary` | `public.v_scrap_summary` | Sin cambios |

---

### 2.4 Comparativa de funciones RPC

| Función RPC | Firma ANTES (`c09ab3d`) | Firma requerida DESPUÉS (`HEAD` `4fc713e`) | Estado |
| :--- | :--- | :--- | :--- |
| **`app_login`** | *(No existía)* | **`(p_auth_id uuid/text) → TABLE(user_id, user_full_name, user_theme, user_image, profile_permissions, profile_slug)`** | **NUEVA en `4fc713e`** |
| `fn_get_products_with_user_context` | `(p_user_id bigint)` | `(p_user_id uuid DEFAULT NULL)` *(admite `null` desde `a8885fe`)* | Cambia tipo + soporte `NULL` + referencia a `v_products` |
| `fn_toggle_favorite` | `(p_user_id bigint, p_product_id bigint)` | `(p_user_id uuid, p_product_id bigint)` | Cambia `p_user_id` a `uuid` |
| `fn_toggle_tracking` | `(p_user_id bigint, p_product_id bigint)` | `(p_user_id uuid, p_product_id bigint)` | Cambia `p_user_id` a `uuid` |
| `fn_toggle_stock_notifier` | `(p_user_id bigint, p_product_id bigint)` | `(p_user_id uuid, p_product_id bigint)` | Cambia `p_user_id` a `uuid` |
| `fn_change_cart_quantity` | `(p_user_id bigint, p_product_id bigint, p_qty int)` | `(p_user_id uuid, p_product_id bigint, p_qty int)` | Cambia `p_user_id` a `uuid` |
| `get_user_network_details` | `(p_user_id bigint)` | `(p_user_id uuid)` | Cambia `p_user_id`, `id` y `sponsor_id` a `uuid` |
| `get_available_sponsors` | `(p_edit_user_id bigint)` | `(p_edit_user_id uuid)` | Cambia `p_edit_user_id` e `id` a `uuid` |
| `add_user_agenda_flow` | `(p_owner_id bigint, ...)` | `(p_owner_id uuid, ...)` | Cambia `p_owner_id`/`new_contact_id` a `uuid` y `slug` perfil |
| `link_existing_user_agenda` | `(p_owner_id bigint, p_contact_id bigint, ...)` | `(p_owner_id uuid, p_contact_id uuid, ...)` | Cambia ambos IDs a `uuid` |
| `upsert_full_list` | `(p_list_id uuid, p_owner_id bigint, ...)` | `(p_list_id uuid, p_owner_id uuid, ...)` | Cambia `p_owner_id` a `uuid` |
| `copy_list` | `(p_source_list_id uuid, p_new_owner_id bigint, ...)` | `(p_source_list_id uuid, p_new_owner_id uuid, ...)` | Cambia `p_new_owner_id` a `uuid` |
| `upsert_single_list_item` | `(p_list_id uuid, p_product_id bigint, ...)` | Igual | Sin cambios de firma |
| `create_inbound_with_stock` | `(p_data jsonb)` *(casts internos `::bigint`)* | `(p_data jsonb)` *(casts internos `user_source_id`/`user_target_id` a `::uuid`)* | Cambia casts internos en PL/pgSQL |
| `upsert_sale_with_items` | `(p_sale_data jsonb)` *(casts internos `::bigint`)* | `(p_sale_data jsonb)` *(casts internos `user_source_id`/`user_target_id` a `::uuid`)* | Cambia casts internos en PL/pgSQL |
| `get_product_stock_entry_dashboard_by_users` | `(p_user_ids bigint[])` | `(p_user_ids uuid[])` | Cambia array a `uuid[]` |
| `get_movements_by_user_and_product` | `(p_user_ids bigint[], p_product_ids bigint[])` | `(p_user_ids uuid[], p_product_ids bigint[])` | Cambia `p_user_ids` a `uuid[]` |
| `get_product_sales_stats` | `(p_user_ids bigint[])` | `(p_user_ids uuid[])` | Cambia array a `uuid[]` |
| `complex_mediaOrder` | `(p_product_id bigint, p_media_items jsonb)` | Igual | Sin cambios de firma |
| `complex_scrapInsert` / `Update` / `Archive` | `(p_scrap_id bigint, ...)` | Igual *(invocadas desde microservicio Python)* | Sin cambios de firma |
