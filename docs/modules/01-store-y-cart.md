# Módulo 01 — Store y Cart

> **Estado:** Completado  
> **Carpetas analizadas:** `src/app/features/store`, `src/app/features/cart`, `src/app/core/services/products/product.store.service.ts`, `src/app/core/services/products/dao/product.store.dao.supabase.service.ts`, `src/app/core/services/cart/*`.

---

## 1. Propósito funcional

Este módulo cubre la experiencia de **exploración comercial y carrito de compra**:
- **Store (`/store`):** Catálogo visual de productos orientado al cliente/gestor, con precios vigentes, descuentos, indicador de disponibilidad externa (fabricante), acciones rápidas de favoritos, seguimiento de precio, aviso de stock y gestión de cantidad en carrito.
- **Cart (`/cart/dashboard`):** Panel tabular para visualizar, filtrar por ámbito (personal, red o todos), editar y eliminar los artículos guardados en los carritos de compra.

---

## 2. Perfiles con acceso

| Funcionalidad | Ruta | Matriz objetivo (Free / Basic / Pro / Ultra / Admin) | Estado actual en código |
| :--- | :--- | :--- | :--- |
| **Store** | `/store` | Todos (`Free` a `Admin`) | Exige `authGuard` + `store:view`. *(No accesible sin login, aunque el header público muestra un botón "Tienda".)* |
| **Cart** | `/cart/dashboard` | Todos (`Free` a `Admin`) | Exige `authGuard` + `cart:view`. |

> **Observación de permisos internos en Store:** Dentro de las tarjetas de `/store` no se ocultan ni deshabilitan los botones de *Seguimiento de precio*, *Avísame (stock)* ni *Añadir a lista personalizada* para usuarios `Free`, aunque la matriz objetivo los reserva para `Basic+`.  
> **Observación de permisos internos en Cart:** El selector de ámbito permite elegir **"Mis Carritos" (`Personal`)**, **"Mi Red" (`Grupal`)** y **"Todo el Catálogo" (`Todos`)** sin validar el perfil del usuario en frontend (la visibilidad real depende de lo que devuelva la vista `v_cart` del esquema activo `fromTier`).

---

## 3. Pantallas, vistas y acciones del usuario

### 3.1 Tienda de Productos (`/store`)
- **Cabecera:** Título *"Tienda de Productos"*, subtítulo *"Descubre y gestiona tus productos favoritos"* y botón **"Refrescar"** que recarga el catálogo con el contexto del usuario activo.
- **Rejilla de tarjetas de producto (`ProductStore`):** Cada tarjeta muestra:
  1. **Imagen principal:** Primera imagen de `product.media[0].url` (fallback: `assets/images/placeholder.png`).
  2. **Botón superpuesto de Favorito** (icono corazón en la esquina de la imagen):
     - Tooltip: *"Quitar de favoritos"* / *"Añadir a favoritos"*.
     - Actualización optimista inmediata con rollback automático si falla el servidor.
  3. **Ruta de categoría** (`product.category.full_path`) con tooltip completo.
  4. **Nombre del producto** (`product.name`) con tooltip completo.
  5. **Bloque de precio:**
     - Muestra el precio principal en parte entera + decimal + símbolo `€`.
     - Si `sale_price > 0` y `sale_price !== price`:
       - Usa `sale_price` como precio principal.
       - Marca la sección como oferta (`on-sale`).
       - Muestra debajo el precio original tachado (`1.2-2 €`) y la etiqueta de descuento porcentual redondeado: `-((price - sale_price) / price * 100)%`.
     - Si no hay oferta, muestra `price`.
  6. **Estado de stock (fabricante/externo):**
     - Basado en `product.stock.manufacturer_stock`.
     - Etiqueta **"En stock"** si `manufacturer_stock > 0`.
     - Etiqueta **"Sin stock"** si `manufacturer_stock <= 0`.
     - Estilos visuales de alerta:
       - `low-stock`: `manufacturer_stock > 0` y `<= min_stock_alert`.
       - `out-of-stock`: `manufacturer_stock <= 0`.
  7. **Barra de acciones inferior:**
     - **Añadir a lista personalizada** (icono marcador, tooltip *"Añadir a una lista"*): *en construcción*. Al pulsar muestra toast *"Funcionalidad de añadir a lista personalizada en construcción"* (3 s).
     - **Seguimiento de precio** (icono `trending_down` / `check_circle`, tooltip *"Seguimiento de precio"* / *"Seguimiento activo"*): activa/desactiva el seguimiento con actualización optimista y rollback si falla.
     - **Control de carrito / Aviso de stock (derecha):**
       - Si `cart_quantity > 0`: muestra selector `[- / papelera] [cantidad] [+]`. Cuando la cantidad es `1`, el botón izquierdo muestra icono de papelera (*"Eliminar del carrito"*); si es `> 1`, muestra icono de restar (*"Reducir cantidad"*).
       - Si `cart_quantity === 0` y `manufacturer_stock > 0`: muestra botón **"Añadir"** (añade `+1`).
       - Si `cart_quantity === 0` y `manufacturer_stock <= 0`: muestra botón **"Avísame"** / **"Suscrito"** (activa/desactiva la notificación de stock). Muestra toast *"Te avisaremos cuando haya stock"* o *"Aviso cancelado"* (2 s).

### 3.2 Gestión de Carritos (`/cart/dashboard`)
- **Cabecera:** Título *"Gestión de Carritos"*, subtítulo *"Administra los productos en los carritos de compra"*.
- **Controles superiores:**
  - **Selector de Ámbito:**
    - `Personal` (*"Mis Carritos"*, por defecto): filtra por `[currentUser.id]`.
    - `Grupal` (*"Mi Red"*): filtra por los IDs de todos los usuarios en `currentUserNetwork`.
    - `Todos` (*"Todo el Catálogo"*): envía array vacío (consulta sin filtro de `user_id`).
  - **Botón "Actualizar"**: recarga la tabla.
- **Tabla de datos (`SmartTable`):**
  - Columnas: `Usuario` (avatar), `Nombre Usuario` (filtrable), `Producto` (imagen), `Nombre Producto` (filtrable), `Cantidad`, `Seleccionado` (booleano), `Más tarde` (booleano), `Actualizado` (fecha y hora).
  - Búsqueda por texto: `product_name`, `owner_full_name`.
  - Paginación: `[10, 20, 50]`.
  - Acciones por fila: **Ver**, **Editar**, **Eliminar**.
- **Diálogo Ver artículo (`CartItemDetailDialogComponent`):** Muestra en solo lectura los datos del artículo del carrito.
- **Diálogo Editar artículo (`CartItemEditDialogComponent`):**
  - `quantity`: obligatorio, entero `>= 1`.
  - `is_selected`: checkbox booleano.
  - `is_saved_for_later`: checkbox booleano.
  - Al guardar: toast *"Item actualizado correctamente"* (3 s) y recarga de tabla. Error: *"Error al actualizar item"*.
- **Acción Eliminar artículo:**
  - Confirmación nativa del navegador: *"¿Estás seguro de que deseas eliminar este producto del carrito?"*.
  - Al confirmar: elimina en `sales.cart_items` por `(user_id, product_id)`, muestra toast *"Producto eliminado del carrito"* (3 s) y recarga.

---

## 4. Reglas de negocio y validaciones

1. **Carga contextual del catálogo en Store:**
   - La tienda se recarga automáticamente cada vez que cambia el usuario activo (`currentUser`).
   - El servidor (RPC `fn_get_products_with_user_context`) devuelve cada producto ya enriquecido con 5 flags/datos personales del usuario: `is_favorite`, `is_price_tracked`, `is_in_custom_list`, `cart_quantity`, `is_stock_notified`.
2. **Actualizaciones optimistas con rollback:**
   - **Favoritos (`fn_toggle_favorite`)**, **Seguimiento de precio (`fn_toggle_tracking`)**, **Notificación de stock (`fn_toggle_stock_notifier`)** y **Cantidad en carrito (`fn_change_cart_quantity`)** actualizan el estado visual inmediatamente antes de recibir respuesta del servidor.
   - Si el servidor devuelve error o `null`, se revierte al estado anterior.
   - Para cantidad en carrito, el mínimo local permitido es `0` (`Math.max(0, previousQty + delta)`). Si el servidor devuelve una cantidad final distinta (por ejemplo, por límite de stock), prevalece el valor del servidor.
3. **Validación de usuario activo en Store:**
   - `addToCart` y `toggleStockNotifier` comprueban que exista `currentUser`; si no, muestran toast *"Debe seleccionar un usuario activo"* (3 s).
   - `toggleFavorite`, `toggleTracking` y `removeFromCart` retornan silenciosamente si no hay usuario.
4. **Ausencia de flujo de Checkout / Conversión a Venta:**
   - Ni `/store` ni `/cart/dashboard` tienen botón para confirmar pedido o convertir el carrito en una venta (`Sale`). El carrito funciona actualmente como lista de intención de compra administrable.
5. **Ausencia de filtros y buscador en `/store`:**
   - La pantalla `/store` tiene un comentario en código para añadir búsqueda/filtros, pero actualmente muestra todo el catálogo sin buscador, filtro por categoría, filtro por marca ni ordenación.
6. **Bug menor en rollback/sync de `toggleStockNotifier`:**
   - Si el servidor devuelve un valor distinto al esperado en `toggleStockNotifier`, el código fuerza `syncTrackState(productId, true)` en lugar de usar el booleano real retornado.

---

## 5. Entidades y datos involucrados

| Operación | Origen en backend | Tipo | Propósito |
| :--- | :--- | :--- | :--- |
| Cargar tienda con contexto de usuario | RPC `fn_get_products_with_user_context` | Lectura | Catálogo completo + flags personales (`is_favorite`, `is_price_tracked`, `is_in_custom_list`, `cart_quantity`, `is_stock_notified`). |
| Alternar favorito | RPC `fn_toggle_favorite` | Escritura | Añade/quita producto en la lista `favorites` del usuario. |
| Alternar seguimiento de precio | RPC `fn_toggle_tracking` | Escritura | Añade/quita producto en la lista `price_tracking` del usuario. |
| Alternar aviso de stock | RPC `fn_toggle_stock_notifier` | Escritura | Añade/quita producto en la lista `stock_notifier` del usuario. |
| Cambiar cantidad en carrito | RPC `fn_change_cart_quantity` | Escritura | Suma/resta `delta` (`+1` / `-1`) en carrito y devuelve cantidad final real. |
| Listar carritos | Vista `fromTier('v_cart')` | Lectura | Lee líneas de carrito filtradas por `user_id` y según el esquema del perfil activo. |
| Actualizar / eliminar línea de carrito | Tabla `sales.cart_items` | Escritura | Modifica `quantity`, `is_selected`, `is_saved_for_later` o elimina por `(user_id, product_id)`. |

---

## 6. Dependencias funcionales con otros módulos

- **Users (`currentUser` y `currentUserNetwork`):** Necesario para contextualizar el catálogo de la tienda, ejecutar acciones de carrito/favoritos/alertas y filtrar el ámbito *"Mi Red"* en `/cart/dashboard`.
- **Products / Lists:** Las acciones de favorito, seguimiento de precio y aviso de stock modifican listas de sistema (`favorites`, `price_tracking`, `stock_notifier`) que se consultan y gestionan desde el módulo de listas de usuario.
- **Categories y Media:** La tienda muestra `category.full_path` y `media[0].url` de cada producto.
- **Sales (pendiente / desacoplado):** Aunque el carrito reside en el esquema `sales`, todavía no existe acción para transformar un carrito en un documento `Sale`.
