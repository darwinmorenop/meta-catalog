# 04 — Backlog e inconsistencias funcionales

> **Estado:** Inicializado con tareas heredadas del README original; se ampliará durante el escaneo.

## 1. Tareas heredadas del README original

- [ ] Remove `scrap_at` in `product_source` table
- [ ] Link `scrap_client` with `client_table`
- [ ] Create scrap inconsistencies like: Product with no `product_source`
- [ ] Create multimedia inconsistencies like: Product with no images
- [ ] SKU `INT-` is an inconsistency. Product with category unknown
- [ ] Change sponsor when update
- [ ] Permission in app: directive, `button_disable`, etc. Application client and admin not download html or js (`guardAdmin`)

## 2. Inconsistencias y lagunas detectadas durante el escaneo

### Bloque A — Roles, permisos, acceso y dominio
- **Permisos agrupados en `Resource.users`:** Las rutas `/favorites`, `/tracking`, `/stock-notifier`, `/users/lists`, `/users/account`, `/users/agenda` y `/users` exigen todas `users:view`, impidiendo diferenciar el acceso por perfil según la matriz objetivo (`Free` solo Favoritos, `Basic` listas/tracking/stock-notifier, `Pro` Agenda, `Ultra` Manager).
- **Permisos agrupados en `Resource.products`:** Las rutas `/products`, `/products-media-dashboard` y `/products-price-dashboard` exigen todas `products:view`, aunque la matriz objetivo reserva `Prices` para `Pro+` y `General`/`Media` solo para `Admin`. El recurso `Resource.prices` existe en el enum pero no se usa en ninguna ruta.
- **Recursos sin uso:** `Resource.prices` y `Resource.settings` están definidos en `user.profile.entity.ts` pero no están asignados a ninguna ruta ni menú.
- **Ausencia de control de permisos en acciones internas:** `*appHasPermission` solo se usa en el menú principal (`root/app.html`). Ningún botón de crear/editar/eliminar dentro de las pantallas comprueba permisos.
- **Botón "Tienda" en layout público redirige a `/login`:** El header público (cuando no hay sesión) ofrece un botón hacia `/store`, pero `/store` está protegido por `authGuard`, forzando redirección a `/login`.
- **Cierre de sesión no visible en la barra superior:** `AppComponent.logout()` existe en código pero no hay opción "Cerrar sesión" en el menú desplegable del avatar superior.
- **Fallback legacy de `localStorage` (`activeUserId`):** `UserService` intenta cargar `activeUserId` desde `localStorage` cuando no hay sesión autenticada.
- **Typo en `UserRankEnum`:** `directora_regional_estella` (etiqueta *"Directora Regional Estella"*, posiblemente *"Estrella"*).
- **Cambio de sponsor al actualizar usuario:** `UserUpdateModel` omite explícitamente `sponsorId` (`Omit<UserCreateModel, 'sponsorId'>`), confirmando la tarea pendiente del backlog original.

### Bloque B — Store, Cart y Products
- **Store sin buscador ni filtros:** `/store` muestra todo el catálogo sin barra de búsqueda, filtro por categoría/marca ni ordenación.
- **Store sin control de permisos por botón:** Los usuarios `Free` ven los botones de seguimiento de precio, aviso de stock y añadir a lista personalizada.
- **Botón "Añadir a una lista" en Store sin implementar:** Solo muestra el toast *"Funcionalidad de añadir a lista personalizada en construcción"*.
- **Sin flujo de checkout desde Store/Cart:** No existe acción para convertir artículos del carrito en un documento de venta (`Sale`).
- **Bug menor en `toggleStockNotifier`:** Si la respuesta del servidor difiere del estado optimista, fuerza `true` en lugar de usar el valor booleano real devuelto.
- **Edición de producto sin persistencia:** `ProductGeneralEditComponent.onSave()`, `ProductAttributesEditComponent.onSave()` y `ProductDashboardComponent.onDelete()` solo escriben en `loggerService` (no guardan/eliminan en base de datos).
- **Componente huérfano `ProductStockEditComponent`:** Contiene formularios de compra y venta dentro de `features/products/stock/`, pero no está enlazado en ninguna ruta.
- **Stock Entry Detail depende de memoria y no soporta `userId = '0'`:** Si se recarga la página `/inventory/stock-entry/:productId/:userId` directamente, redirige al dashboard. Además, en ámbito `Todos` navega a `userId = 0`, pero la consulta se salta cuando `userId === '0'`.
- **Umbral de stock bajo inconsistente:** `ProductDashboardComponent` usa `< 10` fijo, mientras que `ProductStockDetailComponent` usa `min_stock_alert || 10`.
- **Desfase de unidad de atributo:** `ProductAttributes` (entidad) admite `'ml' | 'gr'`, mientras que el formulario de edición `ProductAttributesEditComponent` añade `'oz'`.

### Bloque C — Inventory, Inbound y Sales
- **Campo `description` omitido en alta de Inbound:** En `/inventory/inbound/register`, `description` es obligatorio en el formulario, pero no se envía en el payload de `registerInbound`.
- **Sin feedback visual si falta producto en alta de Inbound:** Si se pulsa guardar sin añadir productos, solo se hace `logger.error` (no se muestra toast ni alerta al usuario).
- **Ver detalle de línea de Inbound sin implementar:** En `/inventory/inbound/:id` y `/edit`, al pulsar ver línea solo muestra el toast *"En el futuro cruzar informacion de precios en el momento que se creó el stock"*.
- **Enlace desde Movimientos va al listado general:** En `/inventory/movements/:productId/:userId`, ver el documento origen navega a `/sales` o `/inventory/inbound` en lugar de al detalle concreto `:id`.
- **Redirección tras crear venta nueva usa `saleId = null`:** En `SaleRegisterComponent.save()`, tras guardar una venta nueva se navega a `['/sales', this.saleId]` siendo `this.saleId` nulo en modo creación.
- **Botones de escritura en Sales visibles para `Pro`:** En `/sales`, `/sales/:id` y `/sales/inventory/:productId/:userId`, los botones de crear/editar/anular no están ocultos por directiva de permisos.
- **Omitido `description` de cabecera al editar/vincular líneas desde `sale-inventory-detail`:** El payload reconstruido al guardar una línea individual no reenvía `description` de la venta.

### Bloque D — Users, Admin y Scraps
- **Creación de perfil sin campo `slug`:** En `UserProfileDialogComponent` solo se editan `name` y `description` (no hay campo para asignar `slug` al crear un perfil nuevo).
- **Prevención incompleta de ciclos en categorías:** `CategoryDialogComponent` impide que una categoría sea su propio padre, pero no excluye a sus subcategorías descendientes.
- **Borrado de scrap deshabilitado en UI:** `ScrapsDashboardComponent` implementa `deleteScrap`, pero `tableConfig.actions.delete` está en `false`.
- **Inconsistencias de scrap y multimedia pendientes:** Sin pantallas aún para detectar productos sin `product_source`, productos sin imágenes o productos con SKU `INT-` (categoría desconocida).

## 3. Decisiones funcionales abiertas
<!-- Dudas o discrepancias que requieran confirmación de negocio. -->
