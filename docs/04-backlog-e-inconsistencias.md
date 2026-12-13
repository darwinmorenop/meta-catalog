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

## 3. Decisiones funcionales abiertas
<!-- Dudas o discrepancias que requieran confirmación de negocio. -->
