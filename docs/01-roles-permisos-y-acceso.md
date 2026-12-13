# 01 — Roles, permisos y acceso

> **Estado:** Completado  
> **Fuentes analizadas:** `src/app/app.routes.ts`, `src/app/core/guards/*`, `src/app/core/services/permission.service.ts`, `src/app/core/services/auth/auth.service.ts`, `src/app/core/services/admin/supabase/supabase.auth.service.ts`, `src/app/core/services/admin/supabase/supabase.service.ts`, `src/app/core/services/users/user.service.ts`, `src/app/shared/entity/user.profile.entity.ts`, `src/app/shared/directives/has-permission.directive.ts`, `src/app/features/auth/*`, `src/app/features/unauthorized/*`, `src/app/features/root/*`.

---

## 1. Perfiles de usuario (Planes / Tiers)

El sistema clasifica a todos los usuarios en **5 perfiles jerárquicos** (de menor a mayor privilegio). Cada usuario tiene asignado exactamente **un** `UserProfile` mediante `user_profile_id`.

| Nivel / Peso | Nombre de negocio | Slug técnico (`ProfileSlug`) | Descripción funcional |
| :---: | :--- | :--- | :--- |
| `0` | **Free** | `client_free` | Cliente básico gratuito. Acceso a tienda, carrito y favoritos. |
| `1` | **Basic** | `client_basic` | Cliente avanzado. Añade listas personalizadas, seguimiento (tracking) y alertas de stock. |
| `2` | **Pro** | `manager_pro` | Gestor comercial. Añade precios, inventario de ventas, documentos de venta y agenda de clientes. |
| `3` | **Ultra** | `manager_ultra` | Gestor ERP completo. Añade entradas de stock, movimientos de inventario, módulo de compras/inbound, registro de ventas y gestor de usuarios. |
| `4` | **Admin** | `admin` | Administrador total del sistema. Añade gestión general de productos, multimedia, scraping, campañas, categorías, perfiles y simulación de otros perfiles. |

### Reglas de jerarquía y evaluación de permisos
El sistema utiliza **dos mecanismos complementarios** para decidir si un usuario tiene acceso:

1. **Permisos granulares por Recurso + Acción (`PermissionMap`):**
   - Cada perfil (`UserProfile`) almacena un mapa JSON `permissions` con claves de `Resource` y valores de tipo `Action[]`.
   - **Recursos definidos (`Resource`):**
     - `dashboard` (Dashboard)
     - `store` (Tienda)
     - `cart` (Carrito)
     - `inventory_inbound` (Entrada Inventario / Compras)
     - `categories` (Categorías)
     - `products` (Productos)
     - `campaigns` (Campañas)
     - `scraps` (Scraps)
     - `prices` (Precios — *definido pero sin uso actual en rutas ni menús*)
     - `users` (Usuarios)
     - `inventory_stock` (Stock Inventario)
     - `inventory_movements` (Movimientos Inventario)
     - `sales` (Ventas)
     - `settings` (Configuraciones — *definido pero sin uso actual en rutas ni menús*)
   - **Acciones definidas (`Action`):** `view` (Ver), `create` (Crear), `edit` (Editar), `delete` (Eliminar), `admin` (Administrar).
   - **Regla de comodín:** Si para un recurso el perfil tiene la acción `admin`, automáticamente se concede permiso para **cualquier** acción (`view`, `create`, `edit`, `delete`, `admin`) sobre ese recurso.
   - **Regla de denegación por defecto:** Si el usuario no tiene perfil cargado, no tiene mapa `permissions`, o el recurso no aparece en el mapa, el acceso se **deniega** (`false`).

2. **Jerarquía por peso de perfil (`hasProfile`):**
   - Si el perfil actual es `admin`, siempre devuelve `true` para cualquier perfil requerido.
   - En caso contrario, concede acceso si `peso(perfil_actual) >= peso(perfil_requerido)`.
   - En UI (directiva condicional), cuando se pasan múltiples condiciones (ej. `[[Resource.a, Action.view], [Resource.b, Action.view]]`), la evaluación es **OR** (basta con cumplir **al menos una** condición). Si la lista de condiciones está vacía o es `undefined`, el elemento se muestra por defecto.

3. **Aislamiento de datos por Tier en base de datos (Esquemas dinámicos):**
   - Al cargar el perfil del usuario (o al simular otro perfil), el sistema cambia el **esquema activo de consultas** (`activeSchema`) al `slug` del perfil (valor inicial antes de cargar sesión: `'free'`).
   - Las vistas sensibles al plan se consultan desde el esquema correspondiente al tier activo (`fromTier`):
     - `v_products` (catálogo y precios según tier)
     - `v_cart` (carrito)
     - `v_sales` y `v_sale_items` (ventas y líneas de venta)
     - `v_agenda` (agenda de clientes)
   - Las tablas maestras de escritura/lectura directa viven en 5 esquemas de dominio fijos: `catalog`, `sales`, `users`, `inventory` y `scrap`.

### Simulación de perfil (exclusivo de Admin)
- Cuando el perfil real original del usuario (`originalProfileSlug`) es `admin`, aparece en el menú de usuario de la barra superior la opción **"Simular Perfil"**.
- Permite elegir cualquiera de los perfiles existentes en base de datos (`availableProfiles`).
- **Efecto inmediato:** Reemplaza el perfil activo en memoria (`currentUserProfile`) **y** cambia el esquema de base de datos (`activeSchema`) al slug elegido. La interfaz, los menús, las rutas protegidas y las vistas `fromTier` se comportan exactamente como ese perfil simulado, mientras el menú de simulación sigue visible porque comprueba `originalProfileSlug === admin`.

---

## 2. Flujos de autenticación y sesión

### 2.1 Inicialización de la aplicación
1. Al arrancar, la aplicación muestra una pantalla de carga global (*"Cargando aplicación..."*) hasta que `AuthService` finaliza la comprobación inicial de sesión.
2. Si existe sesión activa:
   - Se carga la red del usuario autenticado (`getUserDetailWithNetwork(authUser.id)`), donde el nodo con `relativeLevel === 0` es el usuario actual.
   - Se guarda su `id` en `localStorage` bajo la clave `activeUserId`.
   - Se aplica el tema visual configurado en `user.settings.theme`.
   - Se carga su `UserProfile` mediante `user.user_profile_id` y se fija el esquema activo al `slug` del perfil.
   - Se marca `UserService.isInitialized = true`, desbloqueando los guards de permisos y la renderización de menús.
3. Si **no** existe sesión activa:
   - Se renderiza el *layout público* (sin barra lateral ni menú principal).
   - **Nota de comportamiento legacy:** Si no hay sesión pero existe un `activeUserId` en `localStorage`, `UserService` intenta igualmente cargar la red de ese usuario en segundo plano, aunque `authGuard` bloquea el acceso a todas las rutas privadas.

### 2.2 Pantalla de Login (`/login`)
La pantalla `/login` es una tarjeta única con **3 modos** intercambiables: **Iniciar sesión**, **Registro** y **Recuperar contraseña**.

#### Modo A: Iniciar sesión (por defecto)
- **Login social (OAuth):** Botones para **Google**, **Facebook** y **Apple**. Redirigen de vuelta al origen raíz (`window.location.origin`).
- **Login con correo y contraseña:**
  - `email`: obligatorio, formato email válido.
  - `password`: obligatorio, mínimo 6 caracteres, con botón para mostrar/ocultar texto.
  - Enlace **"¿Olvidaste tu contraseña?"** → cambia al Modo C.
  - Botón **"ENTRAR"** (deshabilitado mientras carga).
- **Resultado:**
  - Éxito: toast *"¡Sesión iniciada!"* (3 s) y redirección a `/`.
  - Error de credenciales/Supabase: toast con el mensaje de error devuelto (5 s).
  - Error de red/servidor: toast *"Error al conectar con el servidor"* (5 s).

#### Modo B: Registro ("Crea tu cuenta")
- Se activa pulsando **"Regístrate"** en el pie de la tarjeta.
- **Login social (OAuth):** Mismos botones de Google, Facebook y Apple.
- **Campos del formulario:**
  - `firstName` (Nombre): obligatorio.
  - `lastName` (Apellido): obligatorio.
  - `email` (Correo electrónico): obligatorio, formato email válido.
  - `password` (Contraseña): obligatorio, mínimo 6 caracteres.
- **Regla de negocio previa al registro (verificación de duplicado):**
  1. Antes de crear la cuenta en autenticación, consulta si ya existe un usuario en base de datos con ese `email` (`findByPhoneOrEmail(undefined, email)`).
  2. **Si ya existe:** NO registra. Muestra toast *"Ya existe una cuenta con este email. Puedes restablecer tu contraseña."* (6 s) y cambia automáticamente al **Modo C (Recuperar contraseña)** manteniendo el email rellenado.
  3. **Si no existe** (o si falla la consulta de comprobación): ejecuta el alta enviando `{ first_name, last_name }` como metadatos para que el trigger de base de datos cree el registro de usuario.
- **Resultado:**
  - Éxito: toast *"¡Registro completado! Revisa tu email."* (3 s). No redirige automáticamente a `/`.
  - Error: toast con mensaje de error (5 s).

#### Modo C: Recuperar contraseña ("¿Olvidaste tu contraseña?")
- Oculta los botones de login social y el campo de contraseña.
- **Campo único:** `email` (obligatorio, formato email válido).
- **Acciones:** Botón **"ENVIAR EMAIL"** y botón **"Volver al login"**.
- **Resultado:**
  - Envía email de recuperación apuntando a `{origin}/reset-password`.
  - Éxito: toast *"Email de recuperación enviado. Revisa tu bandeja."* (5 s) y vuelve al modo Login.
  - Error: toast con mensaje de error (5 s).

### 2.3 Pantalla de Restablecimiento de Contraseña (`/reset-password`)
- Accesible sin autenticación (pensada para abrirse desde el enlace del correo de recuperación).
- **Campos:**
  - `password` (Contraseña nueva): obligatoria, mínimo 6 caracteres (muestra error *"Mínimo 6 caracteres"*).
  - `confirmPassword` (Confirmar contraseña): obligatoria; validación a nivel de formulario comprueba igualdad exacta con `password` (muestra error *"Las contraseñas no coinciden"*).
  - Botón mostrar/ocultar compartido para ambos campos.
- **Acciones:**
  - Botón **"ACTUALIZAR CONTRASEÑA"** (deshabilitado si el formulario es inválido o está cargando).
  - Botón **"Volver al login"** → navega a `/login`.
- **Resultado:**
  - Éxito: toast *"Contraseña actualizada con éxito. Ya puedes iniciar sesión."* (5 s) y redirección a `/login`.
  - Error: toast con mensaje de error o *"Error al actualizar la contraseña"* (5 s).

### 2.4 Cierre de sesión
- Al cerrarse la sesión (`SIGNED_OUT`), `AuthService` limpia `session` y `user` y redirige automáticamente a `/login`.
- **Nota de interfaz:** Existe el método `logout()` en el componente raíz, pero en el menú desplegable del avatar superior solo aparecen **"Cuenta"** y (si es admin) **"Simular Perfil"**; el cierre de sesión no está expuesto directamente en la barra superior.

### 2.5 Pantalla de Acceso Denegado (`/unauthorized`)
- Accesible cuando un usuario autenticado intenta entrar en una ruta para la que `PermissionGuard` devuelve `false`.
- Muestra únicamente el título **"Acceso Denegado"** y el texto *"No tienes permiso para acceder a esta página."* (sin botón de regreso explícito en el contenido, aunque mantiene la barra superior si el usuario está autenticado).

---

## 3. Matriz de permisos: Objetivo de negocio vs. Estado actual en código

### 3.1 Matriz objetivo de negocio (por Perfil)

| Módulo | Funcionalidad | Free | Basic | Pro | Ultra | Admin |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Store** | Store | Sí | Sí | Sí | Sí | Sí |
| **Store** | Cart | Sí | Sí | Sí | Sí | Sí |
| **Products** | Favorites | Sí | Sí | Sí | Sí | Sí |
| **Products** | Custom lists | No | Sí | Sí | Sí | Sí |
| **Products** | Tracking | No | Sí | Sí | Sí | Sí |
| **Products** | Stock-notifier | No | Sí | Sí | Sí | Sí |
| **Products** | Prices | No | No | Sí | Sí | Sí |
| **Products** | Inventory — Sales | No | No | Sí | Sí | Sí |
| **Products** | Inventory — Stock-entry | No | No | No | Sí | Sí |
| **Products** | Inventory — Movements | No | No | No | Sí | Sí |
| **Products** | General | No | No | No | No | Sí |
| **Products** | Media | No | No | No | No | Sí |
| **Products** | Scrap | No | No | No | No | Sí |
| **Inbound** | Documents | No | No | No | Sí | Sí |
| **Inbound** | Register | No | No | No | Sí | Sí |
| **Sales** | Documents | No | No | Sí | Sí | Sí |
| **Sales** | Register | No | No | No | Sí | Sí |
| **Users** | Agenda | No | No | Sí | Sí | Sí |
| **Users** | Manager | No | No | No | Sí | Sí |
| **Users** | Profiles | No | No | No | No | Sí |
| **Admin** | Campaigns | No | No | No | No | Sí |
| **Admin** | Categories | No | No | No | No | Sí |
| **Admin** | Scrap | No | No | No | No | Sí |

### 3.2 Mapa completo de rutas protegidas en código actual (`app.routes.ts`)

Todas las rutas excepto `/login`, `/reset-password` y `/unauthorized` ejecutan en secuencia:
1. `authGuard` → si no hay sesión, redirige a `/login`.
2. `PermissionGuard` → espera a que `UserService.isInitialized` sea `true`; si `hasPermission(resource, action)` es `false`, redirige a `/unauthorized`.

| Ruta | Pantalla / Propósito | Recurso exigido en código | Acción exigida | Coherencia con matriz objetivo |
| :--- | :--- | :--- | :--- | :--- |
| `/login` | Login / Registro / Recuperación | Pública | — | OK |
| `/reset-password` | Nueva contraseña | Pública | — | OK |
| `/unauthorized` | Acceso denegado | Pública | — | OK |
| `/` y `/**` | Home / Dashboard | `dashboard` | `view` | OK (ruta comodín) |
| `/store` | Tienda / Catálogo cliente | `store` | `view` | OK |
| `/cart/dashboard` | Carrito | `cart` | `view` | OK |
| `/favorites` | Productos favoritos | `users` | `view` | **Desfase:** Usa `users:view` (mismo permiso que Agenda y Manager). |
| `/tracking` | Lista de seguimiento | `users` | `view` | **Desfase:** Usa `users:view` (no distingue `Free` vs `Basic`). |
| `/tracking/:id` | Detalle de seguimiento | `users` | `view` | **Desfase:** Usa `users:view`. |
| `/tracking/:id/edit` | Editar seguimiento | `users` | `edit` | **Desfase:** Usa `users:edit`. |
| `/stock-notifier` | Alertas de stock | `users` | `view` | **Desfase:** Usa `users:view` (no distingue `Free` vs `Basic`). |
| `/users/lists` | Listas personalizadas | `users` | `view` | **Desfase:** Usa `users:view` (no distingue `Free` vs `Basic`). |
| `/users/lists/create` | Crear lista personalizada | `users` | `create` | **Desfase:** Usa `users:create`. |
| `/users/lists/:id` | Detalle de lista | `users` | `view` | **Desfase:** Usa `users:view`. |
| `/users/lists/:id/edit` | Editar lista | `users` | `edit` | **Desfase:** Usa `users:edit`. |
| `/users/account` | Mi cuenta | `users` | `view` | OK si todos los usuarios tienen acceso a su propia cuenta, pero acoplado a `users:view`. |
| `/users/agenda` | Agenda de clientes | `users` | `view` | **Desfase:** Debería restringirse a `Pro+`, pero comparte `users:view`. |
| `/users` | Listado/Manager de usuarios | `users` | `view` | **Desfase:** Debería restringirse a `Ultra+`, pero comparte `users:view`. |
| `/users/:id` | Detalle de usuario | `users` | `view` | **Desfase:** Comparte `users:view`. |
| `/users/profiles` | Gestión de perfiles y permisos | `users` | `admin` | OK (solo `Admin`). |
| `/products-price-dashboard` | Dashboard de precios | `products` | `view` | **Desfase:** Usa `products:view` en lugar de `prices:view` (que existe en enum pero no se usa). |
| `/products-price/:productId` | Histórico de precios | `products` | `view` | **Desfase:** Usa `products:view`. |
| `/products` | Listado general de productos | `products` | `view` | **Desfase:** Matriz dice solo `Admin`, pero la ruta acepta `products:view` (aunque en menú está bajo `Admin`). |
| `/products/:id` (+ hijos `general`, `pricing`, `stock`, `attributes`, `media`) | Detalle de producto | `products` | `view` | **Desfase:** Las pestañas hijas no tienen guards propios. |
| `/products/:id/edit` (+ hijos `general`, `attributes`) | Edición de producto | `products` | `edit` | OK si solo `Admin` tiene `products:edit`. |
| `/products-media-dashboard` | Dashboard multimedia | `products` | `view` | **Desfase:** Matriz dice solo `Admin`, pero la ruta acepta `products:view` (en menú está bajo `Admin`). |
| `/products-media/:productId` | Galería multimedia de producto | `products` | `view` | **Desfase:** Mismo caso. |
| `/inventory/stock-entry` | Dashboard entradas de stock | `inventory_stock` | `view` | OK (`Ultra+`). |
| `/inventory/stock-entry/:productId/:userId` | Detalle entradas de stock | `inventory_stock` | `view` | OK (`Ultra+`). |
| `/inventory/movements` | Dashboard movimientos | `inventory_movements` | `view` | OK (`Ultra+`). |
| `/inventory/movements/:productId/:userId` | Detalle movimientos | `inventory_movements` | `view` | OK (`Ultra+`). |
| `/inventory/inbound` | Documentos de compra/entrada | `inventory_inbound` | `view` | OK (`Ultra+`). |
| `/inventory/inbound/register` | Registrar entrada | `inventory_inbound` | `create` | OK (`Ultra+`). |
| `/inventory/inbound/:id` | Detalle de entrada | `inventory_inbound` | `view` | OK (`Ultra+`). |
| `/inventory/inbound/:id/edit` | Editar entrada | `inventory_inbound` | `edit` | OK (`Ultra+`). |
| `/sales` | Documentos de venta | `sales` | `view` | OK (`Pro+`). |
| `/sales/inventory` | Inventario de ventas | `sales` | `view` | OK (`Pro+`). |
| `/sales/inventory/:productId/:userId` | Detalle inventario de ventas | `sales` | `view` | OK (`Pro+`). |
| `/sales/:id` | Detalle de venta | `sales` | `view` | OK (`Pro+`). |
| `/sales/register` | Registrar nueva venta | `sales` | `create` | OK (`Ultra+` si solo `Ultra+` tiene `sales:create`, mientras `Pro` solo tiene `sales:view`). |
| `/sales/:id/edit` | Editar venta | `sales` | `edit` | OK (`Ultra+`). |
| `/campaigns` | Campañas | `campaigns` | `view` | OK (`Admin`). |
| `/categories` | Categorías | `categories` | `view` | OK (`Admin`). |
| `/scraps` | Dashboard de scraps | `scraps` | `view` | OK (`Admin`). |
| `/scraps/sync` | Propuesta de sincronización | `scraps` | `create` | OK (`Admin`). |
| `/scraps/:id` | Detalle de scrap | `scraps` | `view` | OK (`Admin`). |
| `/scraps/products` | Productos de scrap | `scraps` | `view` | OK (`Admin`). |
| `/scraps/products/:productId` | Detalle producto scrap | `scraps` | `view` | OK (`Admin`). |
| `/scraps/:scrapId/products/:productId` | Detalle producto en un scrap | `scraps` | `view` | OK (`Admin`). |

---

## 4. Restricciones y controles de acceso detectados (UI vs. Rutas)

1. **Bloqueo por ruta (`authGuard` + `PermissionGuard`):** Aplicado a todas las rutas privadas de primer nivel.
2. **Ocultación en menús de navegación (`*appHasPermission`):**
   - Actualmente **solo se utiliza en el menú principal** (barra superior en escritorio y menú lateral en móvil dentro de `root/app.html`).
   - El menú **Admin** completo se oculta mediante comprobación de perfil (`ProfileSlug.admin`), protegiendo visualmente el acceso a `Productos > Scrap/General/Media`, `Scrap`, `Categorías`, `Campañas` y `Usuarios > Perfiles`.
   - El subgrupo **Productos > Flujo** se muestra si el usuario tiene al menos uno de `inventory_movements:view`, `sales:view` o `inventory_stock:view`, y luego cada hijo filtra individualmente.
   - Los subítems de **Compras** (`Documentos`, `Registrar`), **Ventas** (`Documentos`, `Registrar`) y **Usuarios** (`Cuenta`, `Listado`, `Agenda`, `Listas > General/Favoritos/Seguimiento/Stock`) **no tienen permisos individuales en el menú**: si el padre es visible, todos sus hijos aparecen en el menú (aunque al hacer clic en `Registrar`, la ruta sí comprueba `Action.create`).
3. **Ausencia de control dentro de las pantallas (botones/acciones):**
   - **Ninguna pantalla ni componente interno** de los módulos usa `*appHasPermission`, `hasPermission()` ni `hasProfile()`.
   - Esto significa que si un usuario tiene `view` sobre un recurso (ej. `Pro` en `/sales`), verá botones de edición/creación/eliminación dentro de la interfaz a menos que se controlen por vista o que la acción redirija a una ruta protegida por `create`/`edit`.
4. **Inconsistencia en el layout público:**
   - Cuando el usuario no está autenticado y no está en `/login` (por ejemplo en `/reset-password` o `/unauthorized`), la barra superior pública muestra un botón **"Tienda"** que navega a `/store`. Sin embargo, `/store` exige `authGuard`, por lo que redirige inmediatamente a `/login`.
5. **Gestión CRUD de perfiles (`/users/profiles`):**
   - Permite al administrador crear, ver, editar y eliminar perfiles (`UserProfile`) y configurar su mapa de permisos `Resource × Action`.
