# Módulo 03 — Inventory e Inbound

> **Estado:** Completado  
> **Carpetas analizadas:** `src/app/features/inventory/inbound/**`, `src/app/features/inventory/movements/**` *(Nota: las entradas de stock por producto `/inventory/stock-entry` están documentadas en [Módulo 02 — Products](./02-products.md#36-stock-entry--entradas-por-producto-inventorystock-entry) y el inventario de ventas `/sales/inventory` en [Módulo 04 — Sales](./04-sales.md)).*

---

## 1. Propósito funcional

Gestiona la **entrada de mercancía (Compras / Inbound)** y la **trazabilidad histórica de movimientos de inventario**:
- **Inbound (`/inventory/inbound`):** Registro, consulta, edición y anulación de documentos de compra/recepción de stock con sus líneas de lote (`StockEntry`).
- **Movements (`/inventory/movements`):** Visión consolidada de stock por producto/propietario y auditoría cronológica de todos los movimientos (`IN`, `OUT`, `RETURN`, `ADJUSTMENT`).

---

## 2. Perfiles con acceso

| Funcionalidad | Ruta | Matriz objetivo | Estado actual en código |
| :--- | :--- | :--- | :--- |
| **Inbound — Documents** | `/inventory/inbound`, `/inventory/inbound/:id` | `Ultra`, `Admin` | `inventory_inbound:view` |
| **Inbound — Register** | `/inventory/inbound/register` | `Ultra`, `Admin` | `inventory_inbound:create` |
| **Inbound — Edit** | `/inventory/inbound/:id/edit` | `Ultra`, `Admin` | `inventory_inbound:edit` |
| **Inventory — Movements** | `/inventory/movements`, `/inventory/movements/:productId/:userId` | `Ultra`, `Admin` | `inventory_movements:view` |

---

## 3. Pantallas, vistas y acciones del usuario

### 3.1 Documentos de Compra / Entrada (`/inventory/inbound`)
- **Selector de Ámbito:**
  - `Personal` (por defecto): `[currentUser.id]`.
  - `Grupal`: IDs de `currentUserNetwork`.
  - `Todos`: sin filtro de usuario.
- **Tabla (`SmartTable`):**
  - Columnas: `Referencia`, `Destinatario` (filtrable), `Remitente` (filtrable), `Productos` (únicos), `Cantidad Total`, `Valor Total` (moneda), `Fecha Recepción` (`datetime`), `Estado` (filtrable), `Descripción`.
  - Búsqueda: `reference_number`, `target_user_full_name`, `source_user_full_name`. Paginación: `[10, 20, 50]`.
  - Acciones: **Ver** (`/inventory/inbound/:id`), **Editar** (`/inventory/inbound/:id/edit`), **Eliminar** (deshabilitado cuando el estado ya es `deleted`), y botón **Añadir** (`/inventory/inbound/register`).
- **Regla de eliminación de Inbound (`onDeleteInbound`):**
  1. Obtiene todas las líneas detalladas del documento.
  2. Por cada línea, **inserta un contra-asiento de stock negativo (`quantity * -1`)** para el `target_user_id` manteniendo `unit_cost`, `batch_number`, `expiry_date` e `inbound_id`.
  3. Si todas las reversiones tienen éxito, actualiza el estado del documento a `deleted` (borrado lógico).
  4. Feedback: *"Inbound y stock revertidos correctamente"* o *"Error al revertir el stock de los productos"*.

### 3.2 Detalle de Inbound (`/inventory/inbound/:id`)
- **Cabecera:** Muestra los metadatos generales del documento (referencia, estado traducido con `InventoryInboundStatusLabels`, remitente, destinatario, fecha de recepción).
- **Tabla de líneas:**
  - Columnas: `SKU`, `Producto` (filtrable), `Cant.`, `Costo Unit.` (moneda), `Monto Total` (moneda), `Lote`, `Vence` (fecha), `Descripción`.
  - Búsqueda: `product_name`, `product_sku`. Paginación: `[10, 20]`.
  - Acción **Ver detalle de línea:** Muestra actualmente un toast informativo: *"En el futuro cruzar informacion de precios en el momento que se creó el stock"*.

### 3.3 Registrar Nuevo Inbound (`/inventory/inbound/register`)
- **Formulario de cabecera (todos los campos obligatorios):**
  - `user_source_id` (Remitente): se elige con `UserSimpleSelectorDialogComponent`.
  - `user_target_id` (Destinatario): precargado con el usuario activo (`currentUser`); editable con el selector de usuarios.
  - `received_at`: fecha de recepción (defecto: fecha actual).
  - `reference_number`: referencia/albarán.
  - `status`: estado inicial (defecto: `pending`). Excluye el estado `deleted`.
  - `description`: descripción obligatoria *(ver nota en reglas de negocio)*.
- **Lista de productos / lotes:**
  - Botón **Añadir producto** → abre `StockEntryCreateEditWithoutProductDialogComponent` (permite seleccionar producto y definir cantidad, coste unitario, lote y caducidad).
  - Columnas: `Imagen`, `SKU`, `Producto`, `Cantidad`, `Costo Unit.`, `Lote`, `Vence`.
  - Permite editar o quitar líneas antes de guardar.
- **Validaciones al guardar (`save`):**
  - Comprueba que el formulario sea válido.
  - Comprueba que haya al menos 1 producto en `productsList` *(si está vacío, solo registra error en logger y no muestra aviso visual al usuario)*.
  - Envía el payload al servicio `registerInbound` y navega de vuelta a `/inventory/inbound`.

### 3.4 Editar Inbound (`/inventory/inbound/:id/edit`)
- **Edición de cabecera:** Mismos campos que en registro (`reference_number`, `status`, `received_at`, `user_source_id`, `description`, `user_target_id`).
  - La opción `deleted` solo aparece en el selector de estado si el documento ya está en estado `deleted`.
  - Botón Guardar actualiza la cabecera y muestra toast *"Cabecera del Inbound actualizada correctamente"*.
- **Edición de líneas (lotes):**
  - Si el inbound está `deleted`, las acciones **Editar** y **Eliminar** quedan deshabilitadas en la tabla (`smart_table_edit_disabled` / `smart_table_delete_disabled`).
  - **Editar línea:** Abre `StockEntryEditDialogComponent` (cantidad, coste unitario, lote, caducidad, descripción) y actualiza el registro.
  - **Eliminar línea:** Pide confirmación y **crea un contra-asiento negativo (`quantity * -1`)** con descripción `"Eliminación de stock físico: {entry_id}"`.

### 3.5 Movimientos de Inventario (`/inventory/movements`)
- **Dashboard (`/inventory/movements`):**
  - **Selector de Ámbito:** `Personal` (defecto), `Grupal`, `Todos`.
  - Columnas: `Imagen`, `SKU` (filtrable), `Producto` (filtrable), `Propietarios` (número de usuarios con movimientos/stock), `Stock Total` (suma de `owner_current_stock`).
  - Búsqueda: `product_name`, `product_sku`. Paginación: `[10, 20, 50]`.
  - **Navegación al detalle (`onViewDetail`):**
    - Si `owners.length === 1`: navega a `/inventory/movements/:productId/:userId`.
    - Si `owners.length > 1` y ámbito es `Grupal`: abre `UserSimpleSelectorDialogComponent` limitado a los propietarios de esa fila.
    - Si `owners.length > 1` (otros ámbitos) o `owners.length === 0`: navega a `/inventory/movements/:productId/0` (vista global de todos los propietarios).
- **Detalle de Movimientos (`/inventory/movements/:productId/:userId`):**
  - A diferencia de *Stock Entry Detail*, **sí soporta `userId === '0'`** (agrupa y concatena los movimientos de todos los propietarios ordenados por fecha descendente).
  - Columnas: `Fecha` (`datetime`, filtrable), `Propietario` (filtrable), `Tipo` (`badge` de color, filtrable), `Cantidad`, `Razón` (filtrable).
  - **Código de colores por tipo de movimiento:**
    - `OUT` (Salida): rojo `#ef4444`
    - `IN` (Entrada): verde `#10b981`
    - `RETURN` (Devolución): azul `#3b82f6`
    - `ADJUSTMENT` (Ajuste): gris `#6b7280`
  - **Acción Ver documento origen (`onViewDocument`):**
    - Si tiene `sale_item_id` → navega al listado general `/sales`.
    - Si tiene `stock_entry_id` → navega al listado general `/inventory/inbound`.

---

## 4. Reglas de negocio y validaciones

1. **Integridad contable en reversiones:** Eliminar un documento `Inbound` o una de sus líneas nunca borra registros de stock; siempre genera contra-asientos negativos (`quantity * -1`) y marca la cabecera como `deleted`.
2. **Omisión de `description` en el alta de Inbound:** En `/inventory/inbound/register`, el campo `description` es `Validators.required` en el formulario, pero **no se incluye en el payload enviado a `registerInbound`** (`InventoryInboundInsertRcpEntity` no lo recoge).
3. **Bloqueo de edición en documentos eliminados:** Las líneas de un `Inbound` con estado `deleted` no se pueden editar ni volver a anular.
4. **Sin navegación directa al documento exacto desde Movimientos:** Al pulsar en ver documento de un movimiento, redirige a `/sales` o `/inventory/inbound` (listados generales), no al detalle concreto `:id`.

---

## 5. Entidades y datos involucrados

- `InventoryInboundEntity`, `InventoryInboundStatusEnum` (`started`, `pending`, `completed`, `returned`, `cancelled`, `deleted`).
- `InventoryInboundDashboardEntity`, `InventoryInboundDashboardDetailedEntity`, `InventoryInboundInsertRcpEntity`.
- `ProductInventoryStockEntryEntity`.
- `InventoryMovement`, `InventoryMovementType` (`IN`, `OUT`, `RETURN`, `ADJUSTMENT`), `ProductMovementReport`.

---

## 6. Dependencias funcionales con otros módulos

- **Products (Módulo 02):** Comparte `ProductInventoryStockEntryService` y los diálogos de edición de lotes (`StockEntryEditDialogComponent`).
- **Sales (Módulo 04):** Los movimientos de tipo `OUT`/`RETURN` referencian líneas de venta (`sale_item_id`) y enlazan a `/sales`.
- **Users (Módulo 05):** Provee `currentUser`, `currentUserNetwork` y `UserSimpleSelectorDialogComponent`.
