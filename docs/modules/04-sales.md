# Módulo 04 — Sales

> **Estado:** Completado  
> **Carpetas analizadas:** `src/app/features/sales/**`, `src/app/core/services/sales/*`.

---

## 1. Propósito funcional

Gestiona el ciclo completo de **ventas comerciales y salida de stock**:
- **Documentos de venta (`/sales`, `/sales/:id`):** Consulta de ventas por ámbito (personal, red o todos), métodos de pago, importes totales y detalle de líneas.
- **Registro y edición de ventas (`/sales/register`, `/sales/:id/edit`):** Alta de nuevas ventas con vendedor/comprador y múltiples líneas, edición con lógica de anulación contable (negación de cantidades e importes) y cancelación/reembolso global.
- **Inventario / Estadísticas de ventas por producto (`/sales/inventory`, `/sales/inventory/:productId/:userId`):** Métricas agregadas de ventas por producto, desglose por vendedor, edición/anulación de líneas desde la vista de producto y vinculación rápida de un producto a una venta existente.

---

## 2. Perfiles con acceso

| Funcionalidad | Ruta | Matriz objetivo | Estado actual en código |
| :--- | :--- | :--- | :--- |
| **Sales — Documents** | `/sales`, `/sales/:id` | `Pro`, `Ultra`, `Admin` | `sales:view` |
| **Products — Inventory. Sales** | `/sales/inventory`, `/sales/inventory/:productId/:userId` | `Pro`, `Ultra`, `Admin` | `sales:view` |
| **Sales — Register** | `/sales/register` | `Ultra`, `Admin` | `sales:create` |
| **Sales — Edit** | `/sales/:id/edit` | `Ultra`, `Admin` | `sales:edit` |

> **Observación de UI:** En `/sales`, `/sales/:id`, `/sales/inventory` y `/sales/inventory/:productId/:userId`, los botones de **Nueva venta**, **Editar**, **Anular** y **Vincular a venta** no están ocultos con `*appHasPermission`, por lo que un usuario `Pro` puede verlos aunque la ruta de registro/edición esté bloqueada por `sales:create` / `sales:edit`.

---

## 3. Pantallas, vistas y acciones del usuario

### 3.1 Listado de Documentos de Venta (`/sales`)
- **Selector de Ámbito:**
  - `Personal` (por defecto): `[currentUser.id]`.
  - `Grupal`: IDs de `currentUserNetwork`.
  - `Todos`: sin filtro de usuario.
- **Tabla (`SmartTable`):**
  - Columnas: `Fecha` (`datetime`), `Vendedor` (filtrable), `Comprador` (filtrable), `Pago` (etiqueta traducida, filtrable), `Items` (`total_items_sold`), `Total` (moneda, `original_total_amount`), `Estado` (etiqueta traducida, filtrable).
  - Búsqueda: `seller_name`, `buyer_name`. Paginación: `[10, 20, 50]`.
  - Acciones por fila: **Ver** (`/sales/:id`), **Editar** (`/sales/:id/edit`). **Eliminar está deshabilitado** (`delete: false`) porque las ventas se cancelan/reembolsan, no se borran.
  - Botones superiores: **Añadir venta** (`/sales/register`) y **Ver estadísticas** (`/sales/inventory`).

### 3.2 Detalle de Venta (`/sales/:id`)
- **Cabecera:** Muestra información general de la venta con estado y método de pago traducidos (`SaleStatusLabels`, `SalePaymentMethodLabels`).
- **Tabla de líneas:**
  - Columnas: `SKU`, `Producto` (filtrable), `Cant.`, `Precio Unit.` (moneda), `Dcto.` (moneda), `Total Línea` (moneda).
  - Búsqueda: `product_name`, `product_sku`. Paginación: `[10, 20]`.
  - Acciones: **Ver detalle de línea** (`SaleItemViewDialogComponent`), **Editar venta** (`/sales/:id/edit`), **Volver** (`/sales`).

### 3.3 Registrar / Editar Venta (`/sales/register` y `/sales/:id/edit`)
Mismo componente reutilizado en modo creación o edición según exista el parámetro `:id`.
- **Formulario de cabecera (todos los campos obligatorios):**
  - `user_seller_id` (Vendedor): precargado con `currentUser`; editable vía `UserSimpleSelectorDialogComponent`.
  - `user_buyer_id` (Comprador): obligatorio, editable vía `UserSimpleSelectorDialogComponent`.
  - `payment_method`: defecto `cash` (*Efectivo*). Opciones: `cash`, `card`, `bizum`, `transfer`, `exchange`.
  - `status`: defecto `started` (*Iniciado*). Opciones: `started`, `pending`, `completed`, `refunded`, `cancelled`.
  - `description`: obligatorio.
- **Tabla de líneas de producto (`itemsList`):**
  - Columnas: `Imagen`, `SKU` (filtrable), `Producto` (filtrable), `Cant.`, `Precio Unit.` (moneda), `Dcto.` (moneda), `Total` (`line_revenue`, moneda).
  - Botón **Añadir línea** → abre `SaleProductDialogComponent`.
  - **Total general (`grandTotal`):** suma en vivo de `line_revenue` de todas las líneas.
  - En modo edición, las líneas cuyo estado sea `cancelled` o `refunded` aparecen con los botones **Editar** y **Eliminar** deshabilitados.
- **Reglas de eliminación/anulación de línea (`onDeleteItem`):**
  - Si es una venta nueva o una línea recién añadida (sin `item_id` en BD): se elimina del listado en memoria.
  - Si la línea ya existe en BD (`item_id`): **no se borra**; se cambia su estado a `cancelled` y se aplica la **lógica de negación** (`quantity = -Math.abs(quantity)`, `line_revenue = -Math.abs(line_revenue)`, `discount_amount = -Math.abs(discount_amount)`), bloqueando su edición posterior.
- **Regla de cancelación / reembolso global al guardar (`save`):**
  - Si se está editando una venta (`isEdit`), el nuevo estado es `cancelled` o `refunded` (`isNowCancelled`), y anteriormente **no** lo estaba (`!wasAlreadyCancelled`):
    - Ignora cualquier cambio ad-hoc en las líneas.
    - Envía todas las **líneas originales** (`originalItems`) con `quantity` y `discount_amount` negados, estado igual al nuevo estado y descripción `"Borrada venta: {saleId}"`.
    - Recalcula `total_amount` como la suma de `(quantity * unit_price - discount_amount)` de los ítems revertidos.
- **Validaciones al guardar:**
  - El formulario debe ser válido y, en creación, debe haber al menos 1 producto (muestra toast *"Por favor completa los datos y añade al menos un producto"*).
  - Al guardar con éxito muestra toast *"Venta guardada correctamente"* y navega a `['/sales', this.saleId]` *(ver nota de bug en creación nueva: `this.saleId` es `null`)*.

### 3.4 Estadísticas / Inventario de Ventas por Producto (`/sales/inventory`)
- **Selector de Ámbito:** `Personal` (defecto), `Grupal`, `Todos`.
- **Tabla (`SmartTable`):**
  - Columnas: `Imagen`, `SKU` (filtrable), `Producto` (filtrable), `Ventas` (`total_sales_count`), `Unidades` (`total_units_sold`), `Precio Prom.` (moneda), `Ventas Totales` (`total_revenue`, moneda).
  - Búsqueda: `product_name`, `product_sku`. Paginación: `[10, 20, 50]`.
  - **Navegación al detalle (`onViewDetail`):**
    - Si `seller_metrics.length === 1`: navega a `/sales/inventory/:productId/:userId`.
    - Si `seller_metrics.length > 1` y ámbito es `Grupal`: abre `UserSimpleSelectorDialogComponent` filtrado por los vendedores de esa fila.
    - En cualquier otro caso (`Todos` o sin datos): navega a `/sales/inventory/:productId/0` (vista global de todos los vendedores).

### 3.5 Detalle de Ventas de un Producto (`/sales/inventory/:productId/:userId`)
- Soporta `userId === '0'` (muestra todas las ventas de ese producto sin filtrar por vendedor).
- **Tabla (`SmartTable`):**
  - Columnas: `Fecha` (`datetime`), `Venta ID` (filtrable), `Vendedor` (filtrable), `Comprador` (filtrable), `Cant.`, `Precio` (moneda), `Dcto.` (moneda), `Total` (moneda), `Estado` (filtrable).
  - Búsqueda: `source_user_name`, `target_user_name`, `sale_id`. Paginación: `[10, 20, 50]`.
  - Las líneas con `quantity < 0` o estado `cancelled`/`refunded` tienen los botones **Editar** y **Eliminar** deshabilitados.
- **Acciones:**
  - **Ver venta:** navega a `/sales/:sale_id`.
  - **Editar línea (`onEditItem`):** abre `SaleProductDialogComponent`, luego **carga la venta completa** (`getSaleByIdDetailedData`), reemplaza únicamente esa línea, recalcula `total_amount` y llama a `saveSale`.
  - **Anular línea (`onDeleteItem`):** pide confirmación (*"¿Estás seguro de que deseas anular este ítem de la venta?"*), carga la venta completa, niega `quantity` y `discount_amount` de esa línea con estado `cancelled` y descripción `"Anulado desde vista de producto"`, recalcula el total y guarda con `saveSale`.
  - **Vincular producto a una venta existente (`onLinkToSale`):** flujo en 2 pasos:
    1. Abre `SaleSimpleSelectorDialogComponent` (filtrado por `userId` si no es `'0'`) para elegir una venta existente.
    2. Abre `SaleProductDialogComponent` con el producto fijado (`isEdit: true`) para introducir cantidad, precio y descuento.
    3. Carga la venta elegida, añade la nueva línea, recalcula `total_amount` y guarda con `saveSale`.

---

## 4. Reglas de negocio y validaciones

1. **Contabilidad por negación (sin borrado físico):** Ninguna venta ni línea existente se borra; tanto las anulaciones individuales como la cancelación/reembolso global generan valores negativos (`-Math.abs(...)`) para preservar el balance y bloquear ediciones futuras.
2. **Actualizaciones de línea siempre vía documento completo:** Editar, anular o vincular una línea desde `/sales/inventory/:productId/:userId` siempre recarga la venta entera, actualiza el array `items`, recalcula `total_amount` y reenvía el documento completo a `saveSale`.
3. **Bug en navegación tras crear venta nueva:** En `SaleRegisterComponent.save()`, tras guardar una venta nueva se navega a `['/sales', this.saleId]`, pero en modo creación `this.saleId` es `null` (no se toma el ID devuelto por el servidor).
4. **Inconsistencia menor en edición de venta por línea:** En `saveModification` y `saveNewItemToSale`, no se incluye el campo `description` de la cabecera en el `payload` de `saveSale`.

---

## 5. Entidades y datos involucrados

- `SaleEntity`, `SaleProductEntity`, `SaleStatus`, `SalePaymentMethod`.
- `SaleDashboardEntity`, `SaleDetailedEntity`, `SaleInsertRcpEntity`, `ProductSalesStats`.
- Vistas por tier: `fromTier('v_sales')`, `fromTier('v_sale_items')`.

---

## 6. Dependencias funcionales con otros módulos

- **Users (Módulo 05):** Provee `currentUser`, `currentUserNetwork` y `UserSimpleSelectorDialogComponent` para vendedor/comprador y filtros de ámbito.
- **Products (Módulo 02):** Referencia los productos vendidos en `SaleProductDialogComponent` y `sales/inventory`.
- **Inventory / Movements (Módulo 03):** Las ventas/anulaciones generan movimientos de stock (`OUT` / `RETURN`) asociados a `sale_item_id`.
- **Cart (Módulo 01):** Pendiente de conectar (no hay flujo directo para convertir un carrito en venta).
