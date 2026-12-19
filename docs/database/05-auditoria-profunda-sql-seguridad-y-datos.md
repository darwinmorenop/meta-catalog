# 05 — Auditoría Profunda de SQL, Seguridad, Índices y Datos Semilla

> **Alcance:** Revisión línea a línea de las 4.333 líneas de `20260217231833_esquema_inicial.sql`, las 400 líneas de `local_data.sql`, los 18 archivos de `supabase/snippets/*.sql` y el dataset `public/scrap.request.json`, para que ningún defecto oculto se arrastre al migrar módulos a **`/omni-commerce`**.

---

## 1. Bombas de relojería en Funciones PL/pgSQL y Triggers

Además de los problemas derivados de la migración a `UUID`/multi-esquema, el esquema funcional original contiene **7 defectos graves en su lógica SQL interna**:

### 1.1 `UPDATE` cartesiano en `complex_scrapUpdate` que corrompe `product_attributes` (Crítico)
En `20260217231833_esquema_inicial.sql` (líneas 1278–1285), cuando `p_config->>'syncDetails'` es `true`:
```sql
updated_products_attributes AS (
    UPDATE public.product_attributes pat
    SET details = rd.details
    FROM product_base pb
    JOIN raw_data rd ON pb.manufacturer_ref = rd.ref 
    WHERE v_sync_details = true
)
```
- **Qué ocurre:** Falta la condición de unión **`AND pat.product_id = pb.product_id`**.
- **Impacto:** Al activar `syncDetails`, PostgreSQL sobrescribe la columna `details` de **todos los productos existentes en `product_attributes`** con el JSON de un único producto del lote. *(En el snippet anterior `funtion_update_scraping.sql` ese CTE aún no existía; se añadió justo antes del backup sin cláusula de cruce).*

### 1.2 Triggers `BEFORE UPDATE` sobre tablas que NO tienen columna `updated_at` (Crítico)
Las tablas `public.scrap` (líneas 311–316) y `public.list_members` (líneas 141–146) **no poseen columna `updated_at`**, pero en las líneas 4287 y 4319 tienen asignados los triggers:
- `updated_at_lists_members BEFORE UPDATE ON public.list_members EXECUTE FUNCTION "updateColum_updatedAt"()`
- `updated_at_scrap BEFORE UPDATE ON public.scrap EXECUTE FUNCTION "updateColum_updatedAt"()`
- **Impacto:** Cualquier `UPDATE` sobre `scrap` o `list_members` aborta inmediatamente en PostgreSQL con `ERROR: record "new" has no field "updated_at"`.

### 1.3 `ON CONFLICT (code)` inválido en `complex_scrapArchive` y PK defectuosa en `product_source` (Crítico)
- `product_source` define su clave primaria compuesta como `PRIMARY KEY (id, campaign_id, code)` (línea 441). Al incluir `id` (autoincremental único por fila), esa PK **no impide duplicados** de `(campaign_id, code)` ni de `(code)`.
- En `complex_scrapArchive` (línea 891) se ejecuta `INSERT INTO public.product_source (...) ON CONFLICT (code) DO UPDATE ...`.
- **Impacto:** PostgreSQL lanza siempre `ERROR: there is no unique or exclusion constraint matching the ON CONFLICT specification` al archivar productos desde scrap.

### 1.4 Triggers contables de `inventory_movement` rotos e incompletos (Crítico)
La tabla `inventory_movement` define `user_owner_id bigint NOT NULL` (línea 104):
1. **`fn_handle_stock_movement()` (sobre `inventory_stock_entry`, líneas 1613–1650):**
   - La rama `DELETE` sí incluye `user_owner_id` (`OLD.user_owner_id`), pero las ramas **`INSERT` y `UPDATE` olvidan incluir `user_owner_id`** (`NEW.user_owner_id`). Cualquier alta o edición de lote viola la restricción `NOT NULL`.
2. **`insertRow_OUT_inventory_movement()` (sobre `sale_item`, líneas 2130–2139):**
   - Omite `user_owner_id` (debería ser `NEW.user_source_id` → falla por `NOT NULL`).
   - Omite `sale_item_id` (debería ser `NEW.id` → rompe la trazabilidad desde movimientos hacia la línea de venta).
   - Solo se dispara **`AFTER INSERT`**: cuando `upsert_sale_with_items` hace `DELETE` de líneas quitadas o `ON CONFLICT (id) DO UPDATE SET quantity = ...`, **no se registra ningún ajuste ni devolución en `inventory_movement`**.
   - Si se inserta una línea con cantidad negativa (devolución), calcula `-NEW.quantity` (positivo) pero graba `type = 'OUT'` en lugar de `'RETURN'`.

### 1.5 Columna inexistente `is_public` y listas privadas creadas como públicas
- `fn_toggle_favorite`, `fn_toggle_tracking` y `fn_toggle_stock_notifier` (líneas 1673, 1710 y 1759) ejecutan `INSERT INTO public.lists (owner_id, name, slug, is_public)` cuando el usuario no tiene creada la lista. La columna real es **`is_private`**, por lo que ese fallback falla siempre.
- El trigger `handle_new_user_setup` (líneas 2109–2127) evita ese fallo al crear usuario nuevo porque pre-crea las 3 listas, pero:
  - No especifica `is_private = true`, dejándolas con el `DEFAULT false` (**listas de favoritos, alertas y seguimiento públicas por defecto**).
  - Contiene la errata `'Aviso de stocl'`.

### 1.6 Fragilidad operativa en `complex_scrapInsert` y `complex_scrapUpdate`
- **Dependencia de campaña activa en `now()`:** Si en la fecha actual no hay ninguna fila en `campaign` donde `now() BETWEEN started_at AND finished_at` (en `local_data.sql` la campaña `C2` expiró el `2026-02-27`), `v_campaign_id` queda `NULL` y `INSERT INTO scrap (campaign_id, ...)` falla por `NOT NULL`.
- **Dependencia de filas mágicas `'UNKNOWN'`:** Si no existen previamente una marca y una categoría con `name = 'UNKNOWN'`, `complex_scrapInsert` falla al insertar en `product.category_id` (`NOT NULL`).
- **Asimetría del contrato JSON:** `complex_scrapInsert` lee `val->>'url_base'` (línea 986) e inserta imágenes adicionales desde `val->'details'->'images'`, mientras que `complex_scrapUpdate` lee `val->>'url'` (línea 1247) y **nunca sincroniza `product_media`**.

### 1.7 Pérdida de datos y cruce de costes entre consultoras en RPCs de compras y ventas
- **`create_inbound_with_stock(p_data)` (líneas 1365–1425):** No lee ni inserta `description` ni en la cabecera `inventory_inbound` ni en `jsonb_to_recordset(p_data->'products')` para `inventory_stock_entry`.
- **`upsert_sale_with_items(p_sale_data)` (líneas 2419–2424):** Si una línea no trae `unit_cost_at_sale`, busca el último `unit_cost` en `inventory_stock_entry` filtrando solo por `product_id`, **sin filtrar `AND user_owner_id = (p_sale_data->>'user_source_id')`**, mezclando el coste de compra de otra usuaria.

---

## 2. Defectos de lógica y rendimiento en Vistas SQL

| Vista / Función | Problema detectado en el SQL | Corrección para `/omni-commerce` |
| :--- | :--- | :--- |
| `v_product_complete` y `fn_get_products_with_user_context` | 1) `stock_available` suma `inventory_movement.quantity` **de todos los usuarios globalmente**, no del usuario/vendedor.<br>2) Calcula y expone `price_average_cost` (**coste interno de compra**) a cualquier cliente en `/store`.<br>3) `fn_get_products_with_user_context` proyecta 35 columnas fijas de `v_product_complete` y **olvida `attribute_details`**. | Separar vista pública de catálogo comercial (sin costes internos) de la vista ERP de stock/coste filtrada por `user_owner_id`; incluir `attribute_details`. |
| `v_inventory_status` y `v_sales_performance` | Divisiones sin `NULLIF(..., 0)`: `/ sum(se.quantity)` falla con **`division by zero`** cuando un lote se revierte a neto `0`, y `/ si.unit_price` falla cuando una línea tiene precio `0` (regalo/canje). | Usar siempre `/ NULLIF(sum(se.quantity), 0)` y `/ NULLIF(si.unit_price, 0)`. |
| `v_cart_items` y `v_list_items` | Hacen `LEFT JOIN price_history ph ON p.id = ph.product_id AND ph.is_active = true` y `LEFT JOIN product_media pm ... AND pm.is_main = true` directamente. Si por carga masiva quedan 2 filas activas, **duplican filas de carrito/lista** (*fan-out*). | Usar subconsulta lateral / CTE con `DISTINCT ON (product_id) ... ORDER BY updated_at DESC` igual que en `v_product_complete`. |
| `v_product_inventory_stock_entry_detailed` | Toma el propietario desde `ib.user_target_id AS user_owner_id` en vez de `se.user_owner_id`. | Proyectar directamente `se.user_owner_id` y unir `"user"` contra `se.user_owner_id`. |
| `v_user_agenda` | Extrae el último contacto con `((ua.last_contact_history -> -1) ->> 'created_at')::timestamp`. Si un elemento JSON tiene `created_at: ""` o formato inválido, rompe toda la vista. | Normalizar historiales en tabla hija `user_agenda_events` o proteger el cast con `NULLIF(..., '')`. |
| Snippet `view_product_inventory_stock_entry_dashboard.sql` | Unía `product` en paralelo con `inventory_stock_entry` (1:N) y `user_metrics` (1:M), multiplicando conteos y duplicando el array JSON. *(Fue sustituida acertadamente por el RPC `get_product_stock_entry_dashboard_by_users`)*. | No rescatar ese snippet como vista; mantener agregaciones previas en CTEs independientes antes del `SELECT` final. |

---

## 3. Auditoría de Seguridad PostgreSQL (`GRANT`, RLS y `SECURITY DEFINER`)

El esquema inicial presenta una **asimetría crítica de seguridad** cuando se expone con clave `sb_publishable` / `anon`:

1. **10 tablas bloqueadas por exceso (RLS activo + 0 políticas):**
   `campaign`, `cart_items`, `category`, `product`, `product_campaign`, `product_source`, `sale`, `sale_item`, `scrap`, `"user"`. Nadie con rol `anon` o `authenticated` puede leer ni escribir directamente.
2. **12 tablas totalmente abiertas al público anónimo (RLS desactivado + `GRANT ALL TO anon`):**
   En las líneas 3007–4266 se otorgan permisos `SELECT, INSERT, UPDATE, DELETE, TRUNCATE` al rol **`anon`** sobre **todas** las tablas. Como estas 12 tablas **no tienen RLS habilitado**:
   - `user_profile`, `user_agenda`, `lists`, `list_items`, `list_members`
   - `inventory_inbound`, `inventory_stock_entry`, `inventory_movement`
   - `brand`, `product_attributes`, `product_media`, `price_history`
   cualquier petición HTTP sin sesión usando la `anon key` puede leer la agenda privada, costes de compra o incluso ejecutar `DELETE` sobre perfiles, precios o entradas de stock.
3. **5 funciones `SECURITY DEFINER` sin validación de identidad ni `search_path`:**
   `copy_list`, `upsert_full_list`, `upsert_single_list_item`, `handle_new_user_setup` y `propagate_path_change` se ejecutan con privilegios del propietario de la función, sin `SET search_path = public` y sin comprobar que `auth.uid()` tenga permiso sobre `p_owner_id` / `p_list_id`.

---

## 4. Higiene de DDL, Índices Faltantes y Objetos Huérfanos en BD

- **Inconsistencia de zonas horarias:** Se mezclan columnas `timestamp without time zone` (mayoría de tablas) con `timestamp with time zone` (`product_media`, `user_profile` y `cart_items.created_at`, donde incluso `created_at` tiene zona y `updated_at` no), mientras `updateColum_updatedAt` asigna `timezone('utc', now())`. **En `/omni-commerce` todas las columnas temporales deben ser `timestamptz` (`DEFAULT now()`).**
- **14 claves foráneas sin índice B-tree (cuellos de botella al crecer el catálogo/ventas):**
  Faltan índices en `product(category_id)`, `product(brand_id)`, `price_history(product_id)`, `product_media(product_id)`, `inventory_stock_entry(product_id)`, `inventory_stock_entry(inbound_id)`, `inventory_stock_entry(user_owner_id)`, `inventory_movement(user_owner_id)`, `inventory_inbound(user_source_id)`, `inventory_inbound(user_target_id)`, `sale(user_source_id)`, `sale(user_target_id)`, `sale_item(sale_id)` y `"user"(sponsor_id)`.
- **Objetos SQL muertos o duplicados que NO deben migrarse:**
  - `public.v_current_price`: tabla residual de 1 columna `"coalesce"` creada por accidente.
  - `public.product_campaign`: tabla con 0 filas y 0 referencias en vistas, RPCs o Angular (su función la absorbió `product_source.campaign_id` + `code`).
  - `public.list_members`: tabla con 2 filas de prueba en `local_data.sql`, pero **ignorada por `v_list`, `v_list_items`, todos los RPCs y todos los DAOs de Angular** (compartir listas nunca se conectó).
  - Funciones duplicadas idénticas: `unique_isActive_price_history()` (duplicada de `unique_isActive_priceHistory()`) y `update_descendants_path()` (duplicada de `propagate_path_change()`).

---

## 5. Radiografía de los Datasets Conservados (`local_data.sql` y `public/scrap.request.json`)

En el proyecto existen **dos conjuntos de datos reales de productos Yanbal** que sirven como referencia perfecta de estructura para `/omni-commerce`:

1. **`local_data.sql` (5 productos de Tratamiento Facial, `id 54..58`):**
   - Contienen ejemplos reales completos del esquema enriquecido `product_attributes.details` (bloques anidados `description`, `benefits`, `usage`, `ingredients_commercial`, array `ingredients_modal`, `images` de alta resolución y `videos` de YouTube).
   - Sus URLs en `product_source.url` ya están normalizadas como rutas relativas (`/p/20013423/limpiador-accion-antimanchas-3-en-1-pigment-control`).
   - En `"user".profile` se observa falta de normalización en los valores JSON de preferencias cosméticas: coexisten `{"skin": ["dry", "sensible"], "olfative": ["dulce", "vainilla"]}` con `{"skin": ["seca"], "olfative": ["dulces"]}` (mezcla de idiomas y typo `olfative`).
2. **`public/scrap.request.json` (842 líneas, ~56 productos de Perfumería Yanbal):**
   - Dataset estático en la carpeta `public/` del repo Angular procedente de las primeras versiones del scraper (`678fe0f`..`527395e`).
   - Revela el significado exacto del ítem pendiente del backlog *"Link scrap_client with client_table"*: las URLs venían con el marcador `"https://www.yanbal.com/es/_CLIENT_/p/20012790/solo-parfum"`, donde **`_CLIENT_` es el código/identificador de tienda replicada de cada consultora Yanbal** (`"user".identifier`, p. ej. `1000793218`).
