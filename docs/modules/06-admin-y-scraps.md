# Módulo 06 — Admin y Scraps

> **Estado:** Completado  
> **Carpetas analizadas:** `src/app/features/campaigns/**`, `src/app/features/categories/**`, `src/app/features/scraps/**`.

---

## 1. Propósito funcional

Agrupa las herramientas de **administración del catálogo y sincronización externa**:
- **Campañas (`/campaigns`):** Gestión de periodos comerciales con detección automática de la campaña activa vigente según la fecha actual.
- **Categorías (`/categories`):** Gestión de la taxonomía jerárquica de productos en árbol (`parent_id`, `slug`, `full_path`, `level`).
- **Scraps (`/scraps`, `/scraps/:id`, `/scraps/sync`, `/scraps/products`):** Histórico de ejecuciones de scraping externo, propuesta y aplicación selectiva o masiva de cambios (`CREATE`, `UPDATE`, `ARCHIVE`) desde un origen remoto, y trazabilidad de fuentes (`product_source`) por producto.

---

## 2. Perfiles con acceso

| Funcionalidad | Ruta | Matriz objetivo | Estado actual en código |
| :--- | :--- | :--- | :--- |
| **Admin — Campaigns** | `/campaigns` | Solo `Admin` | `campaigns:view` *(en menú bajo `Admin`)* |
| **Admin — Categories** | `/categories` | Solo `Admin` | `categories:view` *(en menú bajo `Admin`)* |
| **Admin — Scrap** | `/scraps`, `/scraps/:id`, `/scraps/:scrapId/products/:productId` | Solo `Admin` | `scraps:view` |
| **Admin — Scrap Sync** | `/scraps/sync` | Solo `Admin` | `scraps:create` |
| **Products — Scrap** | `/scraps/products`, `/scraps/products/:productId` | Solo `Admin` | `scraps:view` |

---

## 3. Pantallas, vistas y acciones del usuario

### 3.1 Campañas (`/campaigns`)
- **Indicador de campaña activa (`activeCampaign`):** Busca la primera campaña donde `started_at <= ahora <= finished_at`.
- **Tabla (`SmartTable`):**
  - Columnas: `Nombre` (filtrable), `Inicio` (fecha/hora corta), `Fin` (fecha/hora corta), `Descripción` (filtrable).
  - Búsqueda: `name`, `description`. Paginación: `[5, 10, 20]`.
  - Acciones: **Crear campaña**, **Editar** (`CampaignDialogComponent`), **Eliminar** (confirmación nativa *"¿Estás seguro de eliminar la campaña ...?"*).
- **Formulario de Campaña (`CampaignDialogComponent`):**
  - `name` (req.), `description`, `started_at` (req.), `finished_at` (req.) usando selector `DateTimeRangeComponent`.
  - Al guardar, convierte las fechas de vuelta a objetos `Date`.

### 3.2 Categorías (`/categories`)
- **Tabla (`SmartTable`):**
  - Columnas: `ID` (filtrable), `Nombre` (filtrable), `Ruta Completa` (`full_path`, filtrable), `Slug` (filtrable), `Nivel` (`level`, filtrable).
  - Búsqueda: `name`, `full_path`, `slug`. Paginación: `[10, 20, 50]`.
  - Acciones: **Crear categoría**, **Editar** (`CategoryDialogComponent`), **Eliminar** (confirmación nativa *"¿Estás seguro de eliminar la categoría ...?"*).
- **Formulario de Categoría (`CategoryDialogComponent`):**
  - `name` (req.), `slug`, `description`, `parent_id` (desplegable de categorías existentes).
  - **Regla anti-ciclos:** Excluye únicamente la propia categoría del selector de padre (`c.id !== data.category.id`). *(No excluye aún sus subcategorías descendientes).*

### 3.3 Histórico de Scraps (`/scraps`)
- **Tabla (`SmartTable`):**
  - Columnas: `Creación` (`date`, filtrable), `Campaña` (filtrable), `Total`, `Actualizados`, `Creados`, `Archivados`, `Config` (iconos con tooltip mostrando qué opciones se usaron en esa ejecución: *Sincronizar Estado*, *Sincronizar Precios*, *Sincronizar Stock*, *Sincronizar Propiedades*).
  - Búsqueda: `campaign_description`. Paginación: `[10, 20, 50]`.
  - Acciones: **Ver detalle** (`/scraps/:id`), botón **Nueva sincronización** (`/scraps/sync`). *(El borrado de scrap existe como método `deleteScrap`, pero está deshabilitado en `tableConfig.actions.delete: false`).*

### 3.4 Detalle de un Scrap (`/scraps/:id`)
- Muestra resumen de la ejecución (`scrapSummary`).
- **Tabla de productos capturados:**
  - Columnas: `Imagen`, `Producto` (filtrable), `Ref. Fabr.` (filtrable), `Estado Fuente` (`badge`, filtrable), `Stock` (filtrable), `Precio Venta` (moneda, filtrable).
  - Búsqueda: `product_name`, `product_manufacturer_ref`. Paginación: `[10, 20, 50, 100]`.
  - Acción: **Ver detalle del producto en el scrap** (`/scraps/:scrapId/products/:productId`).

### 3.5 Propuesta y Sincronización de Scrap (`/scraps/sync`)
Pantalla de ejecución asistida en dos pasos:
1. **Configuración de opciones (`syncOptions`):**
   - Checkboxes de alcance:
     - `syncStatus` (defecto: `true`)
     - `syncPrices` (defecto: `false`)
     - `syncStock` (defecto: `false`)
     - `syncDetails` (defecto: `false`)
     - `syncProperties` (defecto: `false`)
   - Filtro por categorías remotas (`ScrapCategory`).
   - Botón **Cargar propuesta** → si ya hay cambios locales cargados pide confirmación (*"¿Estás seguro de cargar datos remotos? Se pueden perder cambios locales."*) y consulta `scrapRemoteService.getChanges(syncOptions)`.
2. **Revisión y aplicación de cambios (3 pestañas):**
   - **`CREATE`** (Productos nuevos), **`UPDATE`** (Modificaciones) y **`ARCHIVE`** (Productos a archivar).
   - Cada pestaña muestra contador de pendientes (`!saved`) y una tabla con columnas: `Referencia` (filtrable), `Nombre` (filtrable), `Aplicado` (`saved`, filtrable).
   - **Acciones:**
     - **Ver detalle de cambio** (`ScrapChangeDetailDialogComponent`).
     - **Aplicar individualmente** (`applySingle`, icono `save`): aplica un único cambio pendiente tras confirmación.
     - **Aplicar por tipo** (`applyAll('CREATE' | 'UPDATE' | 'ARCHIVE')`): aplica todos los pendientes de esa pestaña.
     - **Aplicar todo** (`applyAll('ALL')`): aplica todos los pendientes de las 3 pestañas mediante `scrapService.applyChangesAll(...)`.
   - Tras cada aplicación exitosa, guarda el `scrap_id` generado/actualizado, marca los cambios como `saved = true` y recarga la info del scrap.

### 3.6 Productos de Scrap y Fuentes (`/scraps/products` y `/scraps/products/:productId`)
- **Dashboard (`/scraps/products`):**
  - Columnas: `Imagen`, `SKU` (filtrable), `Producto` (filtrable), `Ref. Fabricante` (filtrable), `Estado` (filtrable).
  - Búsqueda: `product_sku`, `product_name`, `product_manufacturer_ref`. Paginación: `[10, 20, 50]`.
  - Acción: **Ver fuentes** → navega a `/scraps/products/:productId`.
- **Detalle de fuentes por producto (`/scraps/products/:productId`):**
  - Columnas: `Fecha Captura` (`datetime`), `Campaña`, `Código Origen`, `Precio Orig.` (moneda), `Precio Oferta` (moneda), `Estado`.
  - Búsqueda: `campaign_name`, `code`, `status`. Paginación: `[10, 20, 50]`.
  - Acción: **Ver fuente** (`ScrapSourceViewDialogComponent`, solo lectura).

---

## 4. Reglas de negocio y validaciones

1. **Vigencia de campaña:** Una campaña se considera activa cuando la fecha/hora actual cae dentro de `[started_at, finished_at]`.
2. **Prevención parcial de ciclos en categorías:** Al editar una categoría, se impide seleccionarse a sí misma como padre, pero no se filtran sus descendientes.
3. **Aplicación idempotente en UI de sincronización:** Un cambio marcado como `saved = true` ya no se vuelve a enviar ni en `applySingle` ni en `applyAll`.
4. **Pendientes de consistencia heredados del backlog:**
   - Eliminar `scrap_at` de `product_source`.
   - Vincular `scrap_client` con la tabla de clientes/usuarios.
   - Crear reportes de inconsistencias: productos sin `product_source`, productos sin imágenes y productos con SKU `INT-` (categoría desconocida).

---

## 5. Entidades y datos involucrados

- `CampaignEntity`.
- `CategoryEntity`, `CategoryHierarchyEntity`.
- `ScrapEntity`, `ScrapSummaryEntry`, `ProductScrapEntity`, `ProductWithSourcesEntity`, `ProductSourceDetail`.
- `ProductScrapSyncPendingChange`, `ProductScrapSyncOptions`, `ScrapCategory`, `ScrapRcpResponseEntity`.

---

## 6. Dependencias funcionales con otros módulos

- **Products (Módulo 02):** Las categorías y campañas alimentan el catálogo maestro y el histórico de precios; el scrap crea, actualiza y archiva productos.
- **Users (Módulo 05):** Pendiente la vinculación de `scrap_client` con la entidad de clientes/usuarios.
