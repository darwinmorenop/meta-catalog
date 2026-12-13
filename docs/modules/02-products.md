# Módulo 02 — Products

> **Estado:** Completado  
> **Carpetas analizadas:** `src/app/features/products/**`, `src/app/core/services/products/**`, `src/app/core/services/admin/products/**`.  
> **Nota de ubicación real en código:** Las funcionalidades de *Favoritos*, *Listas personalizadas*, *Tracking* y *Stock-notifier* pertenecen a la sección `Products` de la matriz de permisos, pero en el código viven dentro de `src/app/features/users/lists/` (documentadas en [Módulo 05 — Users](./05-users.md)). Del mismo modo, *Products > Scrap* vive en `src/app/features/scraps/products/` (documentado en [Módulo 06 — Admin y Scraps](./06-admin-y-scraps.md)), e *Inventory — Sales* vive en `src/app/features/sales/inventory/` (documentado en [Módulo 04 — Sales](./04-sales.md)).

---

## 1. Propósito funcional

Gestiona el **catálogo maestro de productos cosméticos** desde distintas perspectivas operativas:
- **General (`/products`, `/products/:id`, `/products/:id/edit`):** Consulta del catálogo completo, KPIs rápidos (activos, stock bajo), ficha técnica con pestañas y edición de datos generales/atributos cosméticos.
- **Precios (`/products-price-dashboard`, `/products-price/:productId`):** Consulta del precio original/oferta vigente por producto y CRUD completo del histórico de precios y vigencias de oferta.
- **Multimedia (`/products-media-dashboard`, `/products-media/:productId`):** Gestión de galería de imágenes/medios por producto, selección de imagen principal y reordenación mediante *drag & drop*.
- **Entradas de stock por producto (`/inventory/stock-entry`, `/inventory/stock-entry/:productId/:userId`):** Resumen de stock entrante por producto y usuario, con histórico de lotes, altas manuales y ajustes por compensación.

---

## 2. Perfiles con acceso

| Funcionalidad | Ruta | Matriz objetivo | Estado actual en código |
| :--- | :--- | :--- | :--- |
| **Products — General** | `/products`, `/products/:id` (+ pestañas) | Solo `Admin` | `products:view` *(en menú bajo `Admin`, pero ruta no exige `admin`)* |
| **Products — Edit** | `/products/:id/edit` (+ pestañas) | Solo `Admin` | `products:edit` |
| **Products — Media** | `/products-media-dashboard`, `/products-media/:productId` | Solo `Admin` | `products:view` *(en menú bajo `Admin`, pero ruta no exige `admin`)* |
| **Products — Prices** | `/products-price-dashboard`, `/products-price/:productId` | `Pro`, `Ultra`, `Admin` | `products:view` *(no usa `Resource.prices`)* |
| **Products — Inventory. Stock-entry** | `/inventory/stock-entry`, `/inventory/stock-entry/:productId/:userId` | `Ultra`, `Admin` | `inventory_stock:view` |

---

## 3. Pantallas, vistas y acciones del usuario

### 3.1 Listado General de Productos (`/products`)
- **Métricas calculadas (KPIs):**
  - `activeCount`: total de productos con `status === 'active'`.
  - `lowStockCount`: total de productos con `stock.internal_stock < 10` *(umbral fijo en código)*.
- **Tabla (`SmartTable`):**
  - Columnas: `Imagen` (usa `is_main` o la primera), `Producto` (filtrable), `SKU` (filtrable), `Categoría` (filtrable), `Precio` (formateado `es-ES` con moneda del producto), `Stock fabricante`, `Stock interno`, `Estado` (mayúsculas, filtrable).
  - Búsqueda: `name`, `sku`, `category_name`, `status_display`.
  - Paginación: `[5, 10, 20]`.
  - Acciones: **Ver** (`/products/:id`), **Editar** (`/products/:id/edit`), **Eliminar** (*solo hace log en consola, no elimina*), y **Recargar**.

### 3.2 Ficha de Detalle de Producto (`/products/:id`)
Contenedor con cabecera de producto (nombre, imagen principal, botón volver a `/products`) y **5 pestañas** (redirige por defecto a `general`):
1. **General (`general`):** Muestra información básica y ruta completa de categoría (`category.full_path`, fallback `'N/A'`).
2. **Precios (`pricing`):** Muestra precio base, precio de oferta, indicador `hasOffer` (`sale_price < price`) y porcentaje de descuento redondeado.
3. **Stock (`stock`):** Muestra `internal_stock`, `manufacturer_stock`, `totalStock` (suma de ambos) y estado calculado:
   - `'out'` si `internal_stock === 0`.
   - `'low'` si `internal_stock < (min_stock_alert || 10)`.
   - `'ok'` en caso contrario.
4. **Atributos (`attributes`):** Muestra atributos cosméticos (género, formato, tamaño/unidad, familia olfativa, tipo de piel, INCI, PAO, notas) y chips solo para los *claims* activos: **Vegano**, **Cruelty Free**, **Recargable**.
5. **Multimedia (`media`):** Reutiliza la vista completa `MediaListDashboardComponent` (descrita en 3.5).

### 3.3 Edición de Producto (`/products/:id/edit`)
Contenedor con **2 pestañas** (redirige por defecto a `general`). *(Existe además un componente `ProductStockEditComponent` con formularios de compra y venta, pero **no está enlazado en las rutas**).*
1. **General (`general`):**
   - Campos: `name` (req.), `brand_id` (req., desplegable de marcas), `sku`, `ean`, `category_id` (req., desplegable de categorías ordenadas alfabéticamente por `full_path`), `status` (`active`/`archived`), `description`, `summary`.
   - **Estado de guardado:** `onSave()` **solo registra los datos en logger**, no persiste en base de datos.
2. **Atributos (`attributes`):**
   - Opciones predefinidas:
     - Género: `male`, `female`, `unisex` (defecto: `unisex`).
     - Formato: `spray`, `roll-on`, `gel`, `crema`, `solid` (defecto: `spray`).
     - Unidad: `ml`, `gr`, `oz` (defecto: `ml`).
   - Otros campos: `size`, `pao`, checkboxes de `claims` (`is_vegan`, `is_cruelty_free`, `is_refillable`).
   - Listas de chips (separadas por `Enter` o `,`): `inci` (ingredientes), `notes.top` (salida), `notes.heart` (corazón), `notes.base` (fondo).
   - **Estado de guardado:** `onSave()` **solo registra los datos en logger**, no persiste en base de datos.

### 3.4 Precios e Histórico (`/products-price-dashboard` y `/products-price/:productId`)
- **Dashboard de Precios (`/products-price-dashboard`):**
  - Columnas: `Imagen`, `SKU` (filtrable), `Producto` (filtrable), `Categoría` (filtrable), `P. Original` (moneda), `P. Oferta` (moneda), `Histórico` (contador total de registros).
  - Búsqueda: `product_name`, `product_sku`, `category_name`. Paginación: `[10, 20, 50]`.
  - Acción: **Ver histórico** (icono `history`) → navega a `/products-price/:productId`.
  - El precio mostrado como actual se obtiene buscando la entrada con `is_active === true` dentro de `price_list`.
- **Histórico de Precios (`/products-price/:productId`):**
  - Columnas: `Fecha Actualización`, `P. Original`, `P. Oferta`, `Estado` (`is_active` booleano, filtrable), `Motivo / Nota` (filtrable).
  - Búsqueda: `reason`. Paginación: `[10, 20, 50]`.
  - Acciones:
    - **Crear nuevo registro** (`PriceHistoryEditDialogComponent`): campos `original_price` (req.), `sale_price` (req.), rango `offer_start` / `offer_end`, `reason`, `is_active` (defecto `true`).
    - **Ver** (`PriceHistoryViewDialogComponent`): solo lectura.
    - **Editar** (`PriceHistoryEditDialogComponent`): modifica el registro y recarga.
    - **Eliminar**: pide confirmación nativa (*"¿Estás seguro de que deseas eliminar este registro histórico de precio?"*) y borra el registro.

### 3.5 Multimedia (`/products-media-dashboard` y `/products-media/:productId`)
- **Dashboard de Multimedia (`/products-media-dashboard`):**
  - Columnas: `Imagen` (principal o primera), `Producto` (filtrable), `SKU` (filtrable), `Categoría` (filtrable), `Total Media`.
  - Búsqueda: `product_name`, `product_sku`, `category_name`. Paginación: `[10, 20, 50]`.
  - Acción: **Ver galería** (icono `collections`) → navega a `/products-media/:productId`.
- **Galería de Producto (`/products-media/:productId` o pestaña `media` de `/products/:id`):**
  - Columnas: `Imagen`, `Orden` (`display_order`), `Título` (filtrable), `Tipo` (filtrable), `Principal` (`is_main` booleano, filtrable).
  - Búsqueda: `title`. Paginación: `[5, 10, 20]`.
  - Acciones:
    - **Añadir / Editar media** (`ProductMediaDialogComponent`): `url` (req.), `type` (req., defecto `IMAGE`), `is_main`, `display_order` (defecto `0`), `alt_text`, `title`, `description`.
    - **Ver**: abre la URL en una nueva pestaña del navegador (`window.open(media.url, '_blank')`).
    - **Eliminar**: confirmación nativa (*"¿Estás seguro de eliminar esta media ...?"*) y borrado en base de datos.
    - **Reordenar galería** (`MediaReorderDialogComponent`): lista ordenable con *drag & drop* que recalcula `display_order = index` y permite marcar un único elemento como `is_main` (`markAsMain`). Al guardar llama a `updateOrderMedia(...)` y recarga la tabla *(aunque en `MediaListDashboardComponent` quedó un comentario antiguo diciendo que el método del backend se implementaría después)*.

### 3.6 Stock Entry — Entradas por Producto (`/inventory/stock-entry`)
- **Dashboard (`/inventory/stock-entry`):**
  - **Selector de Ámbito:** `Personal` (`[currentUser.id]`, por defecto), `Grupal` (IDs de `currentUserNetwork`), `Todos` (sin filtro de usuario).
  - Columnas: `Imagen`, `SKU`, `Producto`, `Número de usuarios`, `Cantidad Total`, `Cantidad Promedio`, `Costo Promedio por unidad` (moneda), `Compras totales`.
  - Búsqueda: `product_name`, `product_sku`, `manufacturer_ref`. Paginación: `[10, 20, 50]`.
  - **Regla de navegación al ver detalle (`onViewDetail`):**
    - Si `users_details.length === 1`: navega directamente a `/inventory/stock-entry/:productId/:userId`.
    - Si `users_details.length > 1` y ámbito es `Grupal`: abre `UserSimpleSelectorDialogComponent` mostrando **solo los usuarios que tienen stock en esa fila**; al elegir uno, navega a su detalle.
    - Si `users_details.length > 1` y ámbito es `Todos`: navega a `/inventory/stock-entry/:productId/0` (vista global, **aunque el detalle no carga datos si `userId === '0'`**).
- **Detalle de Entradas de Stock (`/inventory/stock-entry/:productId/:userId`):**
  - **Dependencia de caché:** Si se entra directamente por URL o se recarga la página sin pasar por el dashboard (`stockService.getCurrentDashboardRow()` vacío o de otro producto), **redirige automáticamente atrás** a `/inventory/stock-entry`.
  - Columnas: `Fecha`, `Cantidad`, `Costo Unit.` (moneda), `Lote` (filtrable), `Vencimiento`, `Documento/Origen` (filtrable), `Descripción` (filtrable).
  - Búsqueda: `batch_number`, `inbound_reference_number`. Paginación: `[10, 20, 50]`.
  - Acciones:
    - **Añadir stock manual** (`StockEntryCreateDialogComponent`): precarga `quantity = 1` y `unit_cost = global_avg_unit_cost ?? 0`.
    - **Ver** (`StockEntryViewDialogComponent`).
    - **Editar** (`StockEntryEditDialogComponent`): permite cambiar `quantity`, `unit_cost`, `batch_number`, `expiry_date`, `description`.
    - **Eliminar (Asiento de compensación):** NO borra la fila física. Pide confirmación y **crea una nueva entrada de stock con `quantity * -1`** y descripción `"Entrada de stock eliminada id:{entry.id}"` para conservar trazabilidad.

---

## 4. Reglas de negocio y validaciones

1. **Eliminación contable en Stock Entry:** Las entradas de stock se anulan mediante contra-asiento negativo (`quantity * -1`), nunca por borrado físico.
2. **Descuento de producto:** Solo se considera oferta activa cuando `sale_price > 0` y `sale_price < price` (en Store: `sale_price !== price`).
3. **Imagen principal:** En todas las vistas de listado se prioriza el medio con `is_main === true`; si no existe ninguno, se usa `media[0]`.
4. **Caché de navegación entre dashboard y detalle:** Tanto *Product Detail/Edit*, *Price History*, *Media List* como *Stock Entry Detail* reutilizan el objeto pasado en memoria desde su dashboard. En *Stock Entry Detail* es obligatorio (si falta, redirige al listado).
5. **Reordenación de galería:** Mantiene siempre un único `is_main = true` y asigna `display_order` correlativo desde `0`.

---

## 5. Entidades y datos involucrados

- **Catálogo:** `Product`, `ProductAttributes`, `ProductMedia`, `PriceHistory`, `Category` (jerarquía), `Brand`.
- **Inventario:** `ProductInventoryStockEntry` (lotes), `ProductInventoryStockEntryDashboardEntity`, `ProductInventoryStockEntryDetailedEntity`.
- **Vistas / Servicios:** `ProductService`, `ProductPriceService`, `ProductMediaService`, `ProductInventoryStockEntryService`, `CategoryService`, `BrandService`.

---

## 6. Dependencias funcionales con otros módulos

- **Store y Cart:** Consumen los datos de producto, categoría, multimedia, stock fabricante y precio activo.
- **Categories y Brands (Admin):** Proveen los desplegables de clasificación en edición de producto.
- **Inventory Inbound (Módulo 03):** Genera las entradas de stock (`inbound_id` / `inbound_reference_number`) visibles en `/inventory/stock-entry`.
- **Users (Módulo 05):** Provee `currentUser`, `currentUserNetwork` y `UserSimpleSelectorDialogComponent` para el filtrado por ámbito en stock entry; además aloja las vistas de favoritos, listas, tracking y stock-notifier.
- **Scraps (Módulo 06):** Provee la vista de productos de scrap (`/scraps/products`).
