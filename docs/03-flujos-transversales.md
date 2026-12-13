# 03 — Flujos transversales

> **Estado:** Completado  
> **Fuentes analizadas:** `src/app/features/root/*`, `src/app/features/home/*`, `src/app/shared/components/*`, `src/app/shared/models/table-config.ts`, `src/app/core/services/excel-manager.service.ts`, `src/app/core/services/google-sheets.service.ts`.

---

## 1. Navegación global y shell de la aplicación

### 1.1 Layout autenticado vs. público
- **Pantalla de carga inicial:** Spinner global con texto *"Cargando aplicación..."* hasta que finaliza la verificación de sesión (`authService.isInitialized`).
- **Layout autenticado:**
  - Barra superior (`Yanbal-ERP`) con navegación desplegable en escritorio (`flattenForToolbar` aplana subgrupos de hasta 1 nivel extra con divisores y cabeceras) y menú lateral deslizable (`sidenav`) recursivo en móvil.
  - Menú de usuario en la esquina derecha (avatar + nombre) con acceso a **"Cuenta"** (`/users/account`) y, solo si el perfil real es `admin`, **"Simular Perfil"**.
- **Layout público (no autenticado):**
  - En `/login` se muestra la tarjeta centrada sin barra superior.
  - En otras rutas públicas (`/reset-password`, `/unauthorized`) se muestra una barra superior simplificada con botones **"Tienda"** (`/store`) e **"Iniciar Sesión"** (`/login`).

### 1.2 Árbol completo de navegación principal (`navItems`)

| Entrada principal | Permiso en menú | Subsecciones y rutas |
| :--- | :--- | :--- |
| **Tienda** | `store:view` | `/store` |
| **Productos** | `products:view` | `Precios` (`/products-price-dashboard`) · Grupo `Flujo` (`inventory_movements:view` OR `sales:view` OR `inventory_stock:view`): `Movimientos` (`/inventory/movements`), `Compras` (`/inventory/stock-entry`), `Ventas` (`/sales/inventory`) |
| **Compras** | `inventory_inbound:view` | `Documentos` (`/inventory/inbound`), `Registrar` (`/inventory/inbound/register`) |
| **Ventas** | `sales:view` | `Documentos` (`/sales`), `Registrar` (`/sales/register`) |
| **Usuarios** | `users:view` | `Cuenta` (`/users/account`), `Listado` (`/users`), `Agenda` (`/users/agenda`) · Grupo `Listas`: `General` (`/users/lists`), `Favoritos` (`/favorites`), `Seguimiento` (`/tracking`), `Stock` (`/stock-notifier`) |
| **Admin** | `ProfileSlug.admin` | Grupo `Productos`: `Scrap` (`/scraps/products`), `General` (`/products`), `Media` (`/products-media-dashboard`) · `Scrap` (`/scraps`) · `Categorías` (`/categories`) · `Campañas` (`/campaigns`) · Grupo `Usuarios`: `Perfiles` (`/users/profiles`) |
| **Carrito** | `cart:view` | `/cart/dashboard` |

### 1.3 Pantalla de inicio (`/` y `/**`)
- Actualmente es una pantalla estática de bienvenida: título *"Bienvenido al Gestor de Catálogo"* y texto *"Utiliza el menú superior para navegar por las diferentes secciones."* (sin widgets ni KPIs aún).

---

## 2. Importación y exportación de datos (Excel y Google Sheets)

### 2.1 Importación / Exportación Excel (`ExcelManagerService`)
- **Importación (`importExcel(file)`):**
  - Lee la **primera hoja** de un archivo `.xlsx`.
  - Omite la primera fila (`range: 1`) y parsea los datos usando la segunda fila como cabeceras.
  - Sanea cada fila mediante `sanitizeMetaProduct`.
- **Exportación (`exportExcel(data, filename)`):**
  - Genera un libro `.xlsx` con una hoja llamada `'Productos'` y nombre por defecto `'updated_products.xlsx'`.
  - **Fila 1:** etiqueta `#mandatory` o `#optional` por cada columna según `MANDATORY_FIELDS`.
  - **Fila 2:** nombres de cabecera (`META_PRODUCT_HEADERS`).
  - **Fila 3 en adelante:** registros de `MetaProduct`.
  - Dispara la descarga automática en navegador mediante Blob URL.

### 2.2 Lectura de Google Sheets públicos (`GoogleSheetsService`)
- **`getCatalog()`:** Descarga un Google Sheet público como `.xlsx` (`export?format=xlsx`), lee la primera hoja saltando la fila 0 (`range: 1`) y sanea los registros como `MetaProduct[]`.
- **`getCatalogCampaignCodes()`:** Descarga una segunda hoja pública de códigos de campaña (`range: 0`) y construye un diccionario `catalog_ID -> campaing_code`. Si falla la petición, devuelve un mapa vacío sin romper el flujo.

---

## 3. Notificaciones, alertas y feedback al usuario

- **Toasts (`MatSnackBar`):** Feedback breve (2–6 s) para confirmaciones de guardado, errores de red, avisos de funcionalidades en construcción y cambios de estado de alertas de stock.
- **Confirmaciones destructivas:** Se realizan mediante `window.confirm(...)` nativo en prácticamente todos los módulos (eliminar usuario, lista, perfil, campaña, categoría, media, precio, desvincular contacto, anular línea/venta, aplicar cambios de scrap, etc.).
- **Alertas de dominio:**
  - `stock_notifier`: suscripción a productos sin stock del fabricante.
  - `price_tracking`: seguimiento de productos por precio objetivo (`target`) o descuento (`sale`).
- **Estados de carga y error:** Spinners globales/locales e indicadores `isLoading`. No existe un manejador global de errores HTTP/Supabase en UI; cada componente captura errores y los envía a `LoggerService` (y en algunos casos muestra un `MatSnackBar`).

---

## 4. Componentes y patrones reutilizables

### 4.1 Tabla inteligente (`SmartTableComponent`)
Componente central presente en casi todos los dashboards y detalles. Configurado por `TableConfig`:
- **Tipos de columna soportados (`type`):** `text`, `currency`, `badge`, `date`, `datetime`, `config` (iconos con tooltip), `image`, `boolean`, `chips`.
- **Capacidades:** Búsqueda global (`searchableFields`), filtros individuales por columna (`filterable: true`), paginación configurable (`pageSizeOptions`) y columna de acciones (`view`, `edit`, `delete` con iconos personalizables y flags por fila `smart_table_view_disabled`, `smart_table_edit_disabled`, `smart_table_delete_disabled`).

### 4.2 Otros componentes compartidos
- **`DateTimeRangeComponent`:** Selector de fecha/hora inicio y fin enlazado a un `FormGroup` (usado en Campañas e Histórico de Precios).
- **`FileImportDialogComponent`:** Modal con zona *drag & drop* o clic para seleccionar archivos (por defecto `.xlsx`).
- **Selector de Ámbito (`Personal` / `Grupal` / `Todos`):** Patrón funcional repetido en *Cart*, *Stock Entry*, *Inbound*, *Movements*, *Sales*, *Sales Inventory*, *Agenda* y *Lists*. Por defecto siempre arranca en `Personal` (`[currentUser.id]`); `Grupal` usa los IDs de `currentUserNetwork` y `Todos` envía un array vacío (sin filtro de usuario).
- **Tema visual (`ThemeService`):** Soporte de tema `light` / `dark` sincronizado desde `user.settings.theme` y editable en `/users/account`.
