# Módulo 05 — Users

> **Estado:** Completado  
> **Carpetas analizadas:** `src/app/features/users/**` (account, dashboard, detail, agenda, lists, profiles, dialogs).

---

## 1. Propósito funcional

Agrupa toda la gestión de **personas, red comercial, CRM personal, listas de productos y perfiles de permisos**:
- **Cuenta (`/users/account`):** Vista del perfil propio del usuario autenticado, cambio de tema visual y cierre de sesión.
- **Manager de Usuarios (`/users`, `/users/:id`):** Administración de usuarios y clientes (incluyendo usuarios manuales sin cuenta), KPIs y visualización en árbol de la red de patrocinio (*sponsor*).
- **Agenda CRM (`/users/agenda`):** Libreta de contactos personal/grupal con alias, etiquetas, intereses/leads e historiales de seguimiento y último contacto.
- **Listas de Productos (`/users/lists`, `/favorites`, `/tracking`, `/stock-notifier`):** Gestión de listas personalizadas (con clonado/copia y compartición) y las 3 listas de sistema (*Favoritos*, *Seguimiento de precios* y *Aviso de stock*).
- **Perfiles y Permisos (`/users/profiles`):** CRUD de perfiles de sistema y configuración granular de la matriz `Resource × Action`.

---

## 2. Perfiles con acceso

| Funcionalidad | Ruta | Matriz objetivo | Estado actual en código |
| :--- | :--- | :--- | :--- |
| **Users — Account** | `/users/account` | Todos | `users:view` |
| **Products — Favorites** | `/favorites` | Todos (`Free` a `Admin`) | `users:view` |
| **Products — Custom lists** | `/users/lists`, `/create`, `/:id`, `/:id/edit` | `Basic+` | `users:view` / `create` / `edit` |
| **Products — Tracking** | `/tracking`, `/tracking/:id`, `/tracking/:id/edit` | `Basic+` | `users:view` / `edit` |
| **Products — Stock-notifier** | `/stock-notifier` | `Basic+` | `users:view` |
| **Users — Agenda** | `/users/agenda` | `Pro+` | `users:view` |
| **Users — Manager** | `/users`, `/users/:id` | `Ultra+` | `users:view` |
| **Users — Profiles** | `/users/profiles` | Solo `Admin` | `users:admin` |

> **Nota importante:** Salvo `/users/profiles` (`users:admin`), todas las demás rutas comparten `Resource.users`, por lo que en el estado actual no se distinguen los niveles `Free`, `Basic`, `Pro` y `Ultra` a nivel de ruta.

---

## 3. Pantallas, vistas y acciones del usuario

### 3.1 Mi Cuenta (`/users/account`)
- Muestra la información del usuario activo (`currentUser`), permite alternar el tema claro/oscuro (`ThemeService`) y ofrece el botón **"Cerrar sesión"** (`logout()` → redirige a `/login`).

### 3.2 Listado / Manager de Usuarios (`/users`)
- **KPIs calculados:**
  - `totalUsers`: total de usuarios en sistema.
  - `manualUsers`: total de usuarios con `isManual === true` (creados manualmente sin cuenta de autenticación).
- **Tabla (`SmartTable`):**
  - Columnas: `Foto` (`image`), `Nombre Completo`, `Email`, `Rango` (etiqueta traducida `UserRankLabel`, filtrable), `Responsable` (`Nombre (Rango)` del sponsor o `'N/A'`, filtrable).
  - Búsqueda: `fullName`, `Responsable`, `email`, `rankName`. Paginación: `[10, 20, 50]`.
  - Acciones: **Crear usuario**, **Ver red** (`/users/:id`), **Editar** (`UserDialogComponent`), **Eliminar** (confirmación nativa *"¿Estás seguro de eliminar al usuario ...?"*).
- **Regla heredada del backlog:** Al editar un usuario, el modelo `UserUpdateModel` omite `sponsorId`, por lo que actualmente **no se puede cambiar el sponsor** en actualización.

### 3.3 Detalle de Usuario y Árbol de Red (`/users/:id`)
- Muestra los datos del usuario raíz (`relativeLevel === 0`).
- Construye un **árbol jerárquico interactivo (`MatTree`)** de toda su red descendente conectando `sponsorId` con cada nodo hijo.
- Por defecto, el nodo raíz se expande automáticamente al cargar (con retardo de 100 ms).
- Permite pulsar sobre cualquier usuario del árbol para navegar a `/users/:id` de ese usuario.

### 3.4 Agenda de Contactos (`/users/agenda`)
- **Selector de Ámbito:** `Personal` (defecto), `Grupal` (mi red), `Todos`.
- **Tabla (`SmartTable`):**
  - Columnas: `Foto`, `Contacto` (`fullName`, filtrable), `Alias` (filtrable), `Teléfono` (filtrable), `Email` (filtrable), `Últ. Contacto` (`datetime`), `Desde` (`datetime`).
  - Búsqueda: `fullName`, `alias`, `email`, `phone`. Paginación: `[10, 20, 50]`.
  - Acciones: **Añadir contacto**, **Ver**, **Editar** (`UserAgendaDialogComponent` en modos `view` / `edit` / `create`), **Desvincular** (confirmación *"¿Estás seguro de desvincular a ... de tu agenda?"*, llama a `agendaService.unlink(owner_id, contact_id)`).
- **Diálogos auxiliares de agenda:**
  - `UserSearchExistingDialogComponent`: busca usuarios existentes en el sistema para vincularlos a la agenda sin duplicarlos.
  - `UserAgendaHistoryDialogComponent`: gestiona el historial de seguimientos (`follow_up_history`) y últimos contactos (`last_contact_history`).

### 3.5 Listas Personalizadas y Listas de Sistema
Todas las pantallas de listas comparten el **Selector de Ámbito** (`Personal`, `Grupal`, `Todos`) y deshabilitan el botón **Ver** cuando `items_count === 0` (`smart_table_view_disabled`).

1. **Dashboard de Listas (`/users/lists`):**
   - Columnas: `Nombre` (filtrable), `Descripción` (filtrable), `Privada` (booleano, filtrable), `Creada el` (`datetime`), `Actualizada el` (`datetime`).
   - Acciones: **Nueva lista** (`/users/lists/create`), **Ver** (`/users/lists/:id`), **Editar** (`/users/lists/:id/edit`), **Eliminar** (confirmación nativa), y **Copiar lista** (seleccionando una fila y usando `ListCopyDialogComponent`, que pide el nuevo nombre y clona la lista hacia `currentUser.id` con toast *"Lista copiada correctamente"* y acción **"Ver"**).
2. **Crear / Editar Lista (`/users/lists/create` y `/users/lists/:id/edit`):**
   - Campos: `name` (req.), `description`, `slug` (defecto `'custom'`), `is_private` (toggle, defecto `true`), y selector de propietario (`selectedOwner`, precargado con `currentUser`).
   - **Modo solo lectura de cabecera:** Si se entra con el query param `redirectTo` (usado desde *Favoritos* o *Stock-notifier*), deshabilita los campos de cabecera de la lista (`name`, `description`, `slug`, `is_private`) para permitir solo añadir/quitar productos.
   - **Gestión de productos:** Botón añadir abre `ProductSelectorDialogComponent` (soporta selección múltiple, añadiendo nuevos y quitando los desmarcados); al añadir un producto fija `target_price = product.pricing.sale_price || 0` y `tracking_type = 'none'`.
   - **Detección de cambios (`hasChanges`):** Compara formulario, propietario y lista de ítems (`product_id`, `target_price`, `tracking_type`) contra el estado inicial.
   - **Guardado:** Envía un `upsert` completo (`p_list_id`, `p_owner_id`, `p_name`, `p_description`, `p_slug`, `p_is_private`, `p_products`) y regresa a `redirectTo` o `/users/lists`.
3. **Favoritos (`/favorites`):**
   - Lista únicamente listas con slug `favorites`. Columnas: `Foto`, `Nombre`, `Nº de productos`. Acciones: **Ver** y **Editar** (sin eliminar). Navega a `/users/lists/:id` con `redirectTo=favorites`.
4. **Stock-notifier (`/stock-notifier`):**
   - Lista únicamente listas con slug `stock_notifier`. Mismas columnas y acciones que Favoritos; navega con `redirectTo=stock-notifier`.
5. **Tracking / Seguimiento de Precios (`/tracking`, `/tracking/:id`, `/tracking/:id/edit`):**
   - Dashboard con las mismas columnas (`Foto`, `Nombre`, `Nº de productos`), pero navega a vistas dedicadas `/tracking/:id` y `/tracking/:id/edit`.
   - Incluye diálogos especializados por tipo de seguimiento: **Precio objetivo (`target`)** y **Descuento (`sale`)** tanto para vista como para edición.

### 3.6 Gestión de Perfiles y Permisos (`/users/profiles`)
- **Tabla (`SmartTable`):**
  - Columnas: `Nombre` (filtrable), `Descripción` (filtrable), `Creado` (`date`).
  - Acciones: **Crear perfil**, **Ver**, **Editar** (`UserProfileDialogComponent`), **Eliminar** (confirmación nativa *"¿Estás seguro de eliminar el perfil ...?"*).
- **Diálogo de Perfil (`UserProfileDialogComponent`):**
  - Campos de cabecera: `name` (req.), `description`. *(Nota: no expone campo `slug` en creación).*
  - Tabla de permisos (`Resource × Action`): permite añadir recursos aún no usados (`unusedResources`), eliminar recursos y editar sus acciones mediante `PermissionEditDialogComponent` (chips de `view`, `create`, `edit`, `delete`, `admin`).

### 3.7 Diálogos reutilizables exportados por `features/users`
- **`UserSimpleSelectorDialogComponent`:** Usado por *Products (Stock Entry)*, *Inventory (Inbound & Movements)* y *Sales* para elegir un usuario (opcionalmente restringido a una lista de `userIds`).
- **`UserActiveSelectorDialogComponent`:** Selector de usuario activo (referenciado en `AppComponent`).
- **`SponsorSelectorDialogComponent`:** Selector de patrocinador para alta de usuario.

---

## 4. Reglas de negocio y validaciones

1. **Separación entre Rango y Perfil:** El rango comercial (`UserRankEnum`, 13 niveles) es independiente del perfil de permisos (`ProfileSlug`, 5 niveles).
2. **Desvinculación vs. Borrado en Agenda:** Eliminar un contacto de la agenda solo lo desvincula (`unlink(owner_id, contact_id)`); no borra al usuario del sistema.
3. **Copia de listas:** Clonar una lista siempre asigna como propietario al usuario activo (`currentUser.id`).
4. **Protección de listas de sistema:** Favoritos, Seguimiento y Stock-notifier no permiten eliminar la lista entera (`delete: false`) y bloquean la edición de su cabecera cuando se abren desde sus rutas dedicadas.

---

## 5. Entidades y datos involucrados

- `UserEntity`, `UserDashboardModel`, `UserCreateModel`, `UserUpdateModel`, `UserRankEnum`, `UserNetworkDetail`.
- `UserProfile`, `Resource`, `Action`, `PermissionMap`, `ProfileSlug`.
- `UserAgendaEntity`, `UserAgendaDashboardEntity`, `UserAgendaHistory`.
- `ListEntity`, `ListItemEntity`, `ListMembersEntity`, `ListSlugEnum`, `ListItemTrackingTypeEnum`, `ListViewEntity`, `ListRcpCopyRequestEntity`, `ListRcpUpsertRequestEntity`.

---

## 6. Dependencias funcionales con otros módulos

- **Es el módulo proveedor transversal** de identidad, red (`currentUser`, `currentUserNetwork`) y selectores de usuario para **Store**, **Cart**, **Products**, **Inventory** y **Sales**.
- **Auth (Núcleo):** `/users/account` expone el cierre de sesión (`SupabaseAuthService.signOut()`).
- **Scraps (Módulo 06):** Pendiente vincular `scrap_client` con la tabla de clientes/usuarios.
