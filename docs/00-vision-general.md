# 00 — Visión general y mapa de módulos

> **Estado:** Completado

---

## 1. Propósito del sistema

**Meta-Catalog (Yanbal-ERP)** es un ERP web orientado a la **gestión y venta de productos de cosmética** bajo un modelo de **red comercial multinivel (venta directa)**. Permite administrar todo el ciclo de vida del negocio desde una única aplicación:
- Explorar el catálogo con precios/ofertas y disponibilidad externa.
- Gestionar carritos, favoritos, listas personalizadas y alertas de precio/stock.
- Controlar inventario propio por lotes (`batch_number`, `expiry_date`), compras/entradas (`Inbound`) y movimientos trazables (`IN`, `OUT`, `RETURN`, `ADJUSTMENT`).
- Registrar ventas y devoluciones/cancelaciones con contabilidad por contra-asientos negativos.
- Administrar una red de usuarios/consultoras con relación de patrocinio (*sponsor*), una agenda CRM y perfiles de permisos por plan (`Free`, `Basic`, `Pro`, `Ultra`, `Admin`).
- Sincronizar el catálogo maestro con fuentes externas mediante procesos de *scraping* y administrar campañas y categorías.

---

## 2. Mapa general de módulos funcionales

| Módulo / Documento | Alcance funcional principal |
| :--- | :--- |
| [01 — Roles, permisos y acceso](./01-roles-permisos-y-acceso.md) | Perfiles jerárquicos (`Free` → `Admin`), matriz `Resource × Action`, vistas por tier (`fromTier`), autenticación, recuperación de contraseña y simulación de perfil. |
| [02 — Modelo de dominio funcional](./02-modelo-de-dominio-funcional.md) | Glosario de negocio, entidades de catálogo/inventario/ventas/usuarios/scrap, diagrama ER y ciclos de vida/estados. |
| [03 — Flujos transversales](./03-flujos-transversales.md) | Navegación global, layouts público/privado, importación/exportación Excel y Google Sheets, notificaciones y patrones reutilizables (`SmartTable`, selector de ámbito). |
| [Módulo 01 — Store y Cart](./modules/01-store-y-cart.md) | Catálogo comercial (`/store`) con acciones optimistas y panel de carritos (`/cart/dashboard`). |
| [Módulo 02 — Products](./modules/02-products.md) | Catálogo maestro (`/products`), ficha técnica y edición, histórico de precios, galería multimedia (con drag & drop) y entradas de stock por producto (`/inventory/stock-entry`). |
| [Módulo 03 — Inventory e Inbound](./modules/03-inventory-e-inbound.md) | Documentos de compra/recepción (`/inventory/inbound`) con reversión por contra-asiento y auditoría de movimientos (`/inventory/movements`). |
| [Módulo 04 — Sales](./modules/04-sales.md) | Documentos de venta (`/sales`), registro/edición con cancelación global por negación y estadísticas de ventas por producto (`/sales/inventory`). |
| [Módulo 05 — Users](./modules/05-users.md) | Mi cuenta, manager de usuarios, árbol de red, agenda CRM, listas personalizadas y de sistema (*Favoritos*, *Tracking*, *Stock-notifier*) y gestión de perfiles/permisos. |
| [Módulo 06 — Admin y Scraps](./modules/06-admin-y-scraps.md) | Campañas, categorías jerárquicas, histórico de scraps, propuesta/aplicación de sincronización y fuentes por producto (`product_source`). |
| [04 — Backlog e inconsistencias](./04-backlog-e-inconsistencias.md) | Tareas heredadas del README original + consolidado de inconsistencias y lagunas funcionales detectadas durante el escaneo. |

---

## 3. Flujo principal de extremo a extremo

```mermaid
flowchart LR
    Scrap["Admin: Scrap / Google Sheets / Excel"] --> Catalog["Catálogo: Productos, Precios, Media, Categorías"]
    Catalog --> Store["Store: Exploración, Favoritos, Alertas"]
    Store --> Cart["Cart: Intención de compra"]
    Inbound["Inbound / Compras (Lotes)"] --> Stock["Stock Entry & Movimientos (IN)"]
    Stock --> Sales["Sales: Registro de ventas"]
    Sales --> Out["Movimientos (OUT / RETURN)"]
    Users["Users: Red, Agenda, Perfiles"] --> Store
    Users --> Inbound
    Users --> Sales
```

1. **Aprovisionamiento de catálogo:** Se importan o sincronizan productos, precios, categorías y multimedia desde scrap externo o fuentes tabulares.
2. **Entrada de mercancía:** Los gestores registran compras (`Inbound`) con lotes y caducidades, generando entradas de stock (`IN`).
3. **Descubrimiento e intención:** Los clientes/consultoras navegan en `Store`, marcan favoritos, activan alertas de precio/stock y gestionan su `Cart`.
4. **Venta y trazabilidad:** Los gestores registran documentos `Sale` entre vendedor y comprador (generando movimientos `OUT`). Las anulaciones/devoluciones nunca borran registros: crean contra-asientos negativos (`RETURN` / `quantity * -1`).
5. **Relación y control:** La red de patrocinio, la agenda CRM y el selector de ámbito (`Personal` / `Grupal` / `Todos`) gobiernan qué información consulta cada perfil.

---

## 4. Fuentes de datos y dependencias externas

- **Supabase (Base de datos y Autenticación):**
  - Autenticación con email/contraseña, magic link/OTP (en servicio) y OAuth (Google, Facebook, Apple).
  - 5 esquemas de dominio: `catalog`, `inventory`, `sales`, `users`, `scrap`.
  - Esquemas dinámicos por perfil (`fromTier`) para vistas filtradas por tier (`v_products`, `v_cart`, `v_sales`, `v_sale_items`, `v_agenda`).
  - RPCs de servidor para operaciones compuestas y atómicas (tienda contextual, carrito, favoritos, alertas, upsert/copia de listas, registro de inbound/ventas, sincronización de scrap, red de usuario).
- **Google Sheets públicos:** Descarga directa en formato `.xlsx` para catálogo y códigos de campaña (`GoogleSheetsService`).
- **Archivos locales `.xlsx`:** Importación y exportación tabular de productos (`ExcelManagerService` + `FileImportDialogComponent`).
- **Servicio remoto de scraping (`ScrapRemoteService`):** Proveedor de propuestas de cambios (`CREATE`, `UPDATE`, `ARCHIVE`) del catálogo externo.
