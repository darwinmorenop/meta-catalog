# 06 — Auditoría del Repositorio `meta-catalog`: Lógica Oculta, Desajustes TS ↔ SQL y Código Legado

> **Alcance:** Auditoría completa del código fuente Angular (`src/app/**`), primeros commits del repositorio (`bdd3bf0`..`c455d5e`), contratos con servicios externos y reglas de negocio implementadas en componentes UI que **no están en PostgreSQL** (y que deben rediseñarse bien al pasar a **`/omni-commerce`**).

---

## 1. Lógica de negocio crítica enterrada en Componentes UI (y sus fallos)

Gran parte de las reglas transaccionales del ERP se programaron dentro de componentes visuales de Angular en lugar de funciones SQL atómicas:

### 1.1 Doble fallo contable en cancelación y edición de Ventas
En `SaleRegisterComponent` (`src/app/features/sales/register/sale-register.component.ts`, líneas 187–290) y `SaleInventoryDetailComponent` (líneas 190–222):
- **Cómo se intentó hacer:** Para no borrar registros, al anular una línea o cancelar/reembolsar una venta completa, el componente **conserva el mismo `id: i.item_id`** de la línea existente y envía `quantity: -Math.abs(i.quantity)` y `discount_amount: -Math.abs(...)` al RPC `upsert_sale_with_items`.
- **Qué ocurre realmente en BD:**
  1. `upsert_sale_with_items` hace `ON CONFLICT (id) DO UPDATE SET quantity = EXCLUDED.quantity`: **sobrescribe la venta original positiva (`+3`) convirtiéndola en `-3`** en vez de dejar `+3` más un contra-asiento `-3` (el neto pasa a `-3` en lugar de `0`).
  2. Como es un `UPDATE` y el trigger `doFn_after_insertSaleItem` solo se ejecuta `AFTER INSERT`, **el stock jamás regresa a `inventory_movement`**.
- **Cómo llevarlo a `/omni-commerce`:** Resolver anulaciones y devoluciones exclusivamente mediante un RPC SQL transaccional (`cancel_or_refund_sale`) que mantenga inmutable la línea original, inserte la línea compensatoria o cambie estado y genere el asiento `RETURN` (`+quantity`) con `user_owner_id` y `sale_item_id`.

### 1.2 Reversión no atómica y doble inversión en Compras (`Inbound`)
En `InventoryInboundDashboardComponent.onDeleteInbound()` (líneas 123–164) e `InventoryInboundEditComponent.onDeleteDetail()` (líneas 247–265):
- Al borrar una línea individual se inserta desde Angular una nueva fila en `inventory_stock_entry` con `quantity * -1`.
- Si después se pulsa eliminar el documento `Inbound` completo en el dashboard, el componente descarga **todas** las líneas actuales del `Inbound` (incluidas las positivas y las negativas ya revertidas), multiplica cada una por `-1` (`-(-5) = +5`, **volviendo a sumar lo que ya estaba anulado**) y lanza `N` peticiones HTTP independientes con `forkJoin` sin transacción.

### 1.3 Fuga global de datos en el patrón `Scope` (`Personal` / `Grupal` / `Todos`)
En los **10 dashboards** que tienen selector de alcance (`Cart`, `Sales`, `SaleInventory`, `Inbound`, `StockEntry`, `Movements`, `Agenda`, `Lists`, `Favorites`, `Tracking`, `Notifier`):
```ts
if (!currentUser) return [];
switch (scope) {
  case 'Personal': return [currentUser.id];
  case 'Grupal':   return network.map(u => u.id);
  case 'Todos':    return []; // empty array means NO filter in the DAO
}
```
- **Problema grave:** Todos los DAOs interpretan `userIds.length === 0` como **«sin filtro `WHERE` (traer datos de todos los usuarios del sistema)»**. Cuando `currentUser()` es `null` (ya sea mientras carga la sesión o permanentemente en `HEAD` `4fc713e` por el bug de `AuthUserService`), `filteredUserIds()` devuelve `[]` y **la interfaz solicita automáticamente el ámbito `'Todos'` de toda la base de datos**.
- **Cómo llevarlo a `/omni-commerce`:** Un scope `'Todos'` debe representarse explícitamente (`scope: 'ALL'`), nunca con `userIds = []` (un array vacío debe devolver 0 filas), y el alcance máximo permitido por usuario debe validarse en servidor/RLS (`Basic`/`Pro` nunca pueden pedir `'ALL'`).

### 1.4 Imposibilidad de crear más de 1 lista personalizada y bloqueo para `Basic`/`Pro`
En `UserListEditComponent` (`src/app/features/users/lists/edit/user-list-edit.component.ts`):
1. **Colisión de `slug = 'custom'` (línea 71):** El formulario inicializa `slug: ['custom']` sin campo en pantalla para cambiarlo. Como la tabla `lists` tiene la restricción `UNIQUE (owner_id, slug)`, **el primer alta funciona y la segunda lista personalizada del mismo usuario falla siempre por clave duplicada** (`unique_owner_slug`). Para listas personalizadas `slug` debe ser `NULL` o autogenerado único.
2. **Formulario en blanco para `Basic` y `Pro` (líneas 126–130):** En modo edición espera `if (list && allUsers.length > 0 && items)`, leyendo `allUsers` de `AuthUserAdminService.users()`. Pero `AuthUserAdminService` solo carga `users()` si el perfil es `admin` o `manager_ultra`. Cualquier usuario `client_basic` o `manager_pro` (que según la matriz de negocio sí tienen acceso a *Custom lists*) ve el formulario de edición vacío.

### 1.5 Bloqueo de registro (`Sign Up`) para clientes manuales y redirección a `/unauthorized`
En `LoginComponent` (`src/app/features/auth/login/login.component.ts`):
1. **Conflicto con contactos manuales de Agenda (líneas 114–120):** Antes de llamar a `supabase.auth.signUp`, ejecuta sin sesión `findByPhoneOrEmail(undefined, email)` sobre `"user"`. Si una consultora había dado de alta a esa clienta manualmente en su Agenda (`is_manual = true`, sin cuenta en `auth.users`), el registro la bloquea diciendo *"Ya existe una cuenta con este email. Puedes restablecer tu contraseña"*, enviándola a un *Reset Password* que nunca llegará porque no existe en `auth.users` (y además expone enumeración anónima de emails si RLS lo permite).
2. **Redirección post-login a ruta restringida (línea 151):** Tras iniciar sesión redirige fijo a `router.navigate(['/'])`. En `app.routes.ts`, tanto `path: ''` como `path: '**'` exigen `Resource.dashboard` (`Action.view`), un permiso que los perfiles de cliente (`{"store": ["view"]}`) no tienen, enviándolos directamente a `/unauthorized` en vez de `/store`.

### 1.6 Pérdida silenciosa de campos y condición de carrera en Agenda CRM
- En `UserAgendaDialogComponent.updateContact()` (líneas 321–347): al editar un contacto existente, solo hace `.from('user_agenda').update(...)` (`alias`, `tags`, `lead`, `notes`, historiales) y **descarta silenciosamente** cualquier cambio hecho en el formulario sobre `first_name`, `last_name`, `email`, `phone`, `birthday` o preferencias `olfative`/`skin` (que viven en `"user"`).
- En `UserAgendaDaoSupabaseService.addHistoryEntry()`: lee el array JSONB completo al navegador, concatena en memoria y sobrescribe la columna entera (*read-modify-write* sin bloqueo).

---

## 2. Matriz completa de desajustes TypeScript ↔ PostgreSQL

| Archivo en Angular | Qué espera o envía TypeScript | Qué existe realmente en PostgreSQL | Efecto real |
| :--- | :--- | :--- | :--- |
| `user.list.dao.supabase.service.ts` (líneas 60, 85, 110) | `.from('v_list_items').eq('slug', ...)` en `getTrackingByUser`, `getFavoritesByUser`, `getNotifierByUser` | En `v_list_items` la columna se llama **`list_slug`**, no `slug` | PostgREST devuelve error `column v_list_items.slug does not exist` y los 3 métodos devuelven `[]` silenciosamente. |
| `list.entity.ts` vs `fn_toggle_*` / `list_items` | `ListItemTrackingTypeEnum = 'target' \| 'sale' \| 'none'` | `fn_toggle_stock_notifier` graba `'stock'`; `list_items.tracking_type` es `NOT NULL DEFAULT 'target'` | Falta `'stock'` en el enum TS; los favoritos graban `'target'` por defecto en BD. |
| `cart-dashboard.component.ts` (línea 91) | Columna de tabla `{ key: 'product_image' }` | `v_cart_items` proyecta **`product_main_image`** | La miniatura del producto nunca se muestra en el dashboard de carritos. |
| `product.utils.service.ts` (líneas 66–86) | `getAttributes()` construye `ProductAttributes` | `v_product_complete` devuelve `attribute_olfactory_family` y `attribute_skin_type` | **`olfactory_family` y `skin_type` jamás se mapean** (quedan siempre `undefined` en frontend). |
| `product.utils.service.ts` (líneas 88–110) | `getDetails(product.attribute_details)` accede a `details.description` sin comprobar `if (!details)` | `attribute_details` es `NULL` en productos manuales y no se proyecta en `fn_get_products_with_user_context` | Lanza `TypeError` capturado en `catch` y escribe un error de log **por cada producto** al abrir `/store`. |
| `product.complete.entity.ts` vs `v_product_complete` | Declara `price_currency: string` y `product_min_stock_alert: number` | Ninguna de las dos columnas existe en `product`, `price_history` ni `v_product_complete` (`v_product_complete` sí devuelve `price_average_cost`, no declarada en la interfaz TS) | `min_stock_alert` es siempre `undefined` (forzando fallback `10`) y `currency` se hardcodea a `'EUR'`. |
| `shared/entity/product.attributes.entity.ts` vs `core/models/.../product.attributes.model.ts` | Dos interfaces `ProductAttributes` distintas (`skin_type: string[]` vs `string`; `unit: 'ml'\|'gr'` vs `'ml'\|'gr'\|'oz'`; `inci: string` vs `string[]`) | En BD: `skin_type` es `ENUM` simple, `unit` incluye `'oz'`, `inci` es `text[]` | Tipos duplicados e incompatibles dentro del propio frontend. |
| Columnas extra en `public.product_attributes` (líneas 215–219 SQL) | No existen en ninguna entidad, modelo ni formulario de Angular | `security jsonb`, `texture_finish jsonb`, `spf_level smallint`, `key_ingredients text[]`, `skin_concerns text[]` | 5 columnas de cosmética creadas en BD que nunca se expusieron en vistas ni en UI. |
| `.agent/rules/view-permissions.md` vs `app.routes.ts` | Matriz de **23 funcionalidades × 5 planes** (`Free`, `Basic`, `Pro`, `Ultra`, `Admin`) | `app.routes.ts` agrupa 7 rutas dispares bajo `users:view` y 5 rutas bajo `products:view` (sin usar `Resource.prices`) | Imposible aplicar con `PermissionGuard` la matriz real por plan sin granularizar recursos/permisos. |

---

## 3. Contratos externos y arqueología del repositorio (Qué migrar y qué descartar)

### 3.1 Contrato del microservicio Python de Scraping (`ScrapRemoteService` — SÍ conservar/evolucionar)
Introducido en `1864e70` (*02/02/2026*) y refinado en `c09ab3d` (*12/02/2026*), Angular se comunica con un backend local Python en **`http://localhost:8000/api/scrap`**:
- **`POST /api/scrap/changes`**
  - Request: `{ options: { syncStatus, syncPrices, syncStock, syncProperties, syncDetails, categories?: ('perfumes' | 'tratamiento-facial' | 'joyeria')[] }, limit: 5, include_raw: false }`
  - Response: `{ changes: ProductScrapSyncPendingChange[], scrapSize: number }`
- **`POST /api/scrap/apply`** y **`POST /api/scrap/apply-all`**
  - Request: `{ options, limit: 5, scrap_id: number, changes: ProductScrapSyncPendingChange[] }`
  - Response: `{ changes, scrapSize, summary, executionTime, success, scrap_id, total_processed }`
- **Estructura recursiva de bloques de contenido (`ProductDetailsContentBlock` en `product_attributes.details`):**
  Cada sección (`description`, `benefits`, `ingredients_commercial`, `usage`) es un árbol de bloques `{ type: 'paragraph' | 'question' | 'section' | 'feature' | 'step' | 'key_value' | 'ingredient' | 'info', text: string, title?: string, items?: ProductDetailsContentBlock[] }`, acompañado de `ingredients_modal: string[]`, `images: string[]` y `videos: string[]`. Este modelo de bloques funcionó muy bien para renderizar fichas ricas de Yanbal y merece conservarse tal cual en `/omni-commerce`.

### 3.2 Código legado / huérfano que NO debe migrarse a `/omni-commerce`
El análisis de los primeros commits (`f42c5f8` → `6d87715`, 7–9 dic 2025) demuestra que el repositorio nació originalmente como un **generador de catálogos Excel para Meta (Facebook/Instagram) Commerce Manager** sincronizado contra dos Google Sheets públicos (`14j3x4aCuZ0VW2qPEY8z_0kWIVwwVY-KC` y `1pNZBJkbqaSLNw0QM-Xn0NvP-FtuEuYv0FU0ETsOhf-s`). Al pasar a Supabase + Scraper de Yanbal en enero de 2026 (`678fe0f`), quedaron abandonados en el árbol de código **sin ningún consumidor activo en `HEAD`**:
- `src/app/core/services/google-sheets.service.ts` *(0 importaciones en toda la app)*
- `src/app/core/services/excel-manager.service.ts` *(0 importaciones en toda la app)*
- `src/app/core/models/products/meta/meta-model.ts` (`MetaProduct`, cabeceras `#mandatory`/`#optional` de Facebook) *(solo usado por los dos servicios huérfanos anteriores)*
- `src/app/shared/components/file-import-dialog/file-import-dialog.component.ts` *(0 importaciones)*
- `public/example.xlsx` y `debug-sheet.js` *(residuos del prototipo de diciembre de 2025)*
- `src/app/features/products/stock/product-stock-edit.component.*` *(componente huérfano no enlazado en rutas)*
- Formularios sin persistencia real: `ProductGeneralEditComponent.onSave()`, `ProductAttributesEditComponent.onSave()` y `ProductDashboardComponent.onDelete()` solo escriben en `LoggerService` sin llamar a Supabase.

### 3.3 Cobertura de pruebas automatizadas
- Aunque `package.json` incluye `vitest` (`^4.0.8`) y `jsdom`, existen **`0` archivos `*.spec.ts`** en todo `src/`. Al migrar módulo a módulo hacia `/omni-commerce`, cada migración SQL y RPC debería ir acompañada desde el primer día de tests de integración sobre base de datos local.
