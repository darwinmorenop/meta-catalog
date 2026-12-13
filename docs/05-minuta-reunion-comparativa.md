# 05 — Minuta previa: Reunión comparativa de Mini-Apps y Monorepo Next.js

> **Propósito:** Documento previo para enviar antes de la reunión y alinear la agenda, lo que incluye actualmente **Meta-Catalog (Yanbal-ERP)** y los puntos a decidir juntos.

---

## Objetivo de la reunión

Enseñar lo que tenemos construido cada uno, comparar mini-app por mini-app **qué coincide** y **qué se complementa**, y acordar la base para trabajar juntos en **un único repositorio Git con un Monorepo en Next.js** (una aplicación principal con múltiples mini-apps anidadas).

---

## 1. Orden del día propuesto (75 min)

1. **Recorrido por mi aplicación y sus mini-apps** (20 min)
2. **Recorrido por tu aplicación y sus mini-apps** (20 min)
3. **Comparativa punto por punto: qué coincide y qué suma cada uno** (20 min)
4. **Estructura del Monorepo Next.js y primeros pasos en Git** (15 min)

---

## 2. Qué te voy a enseñar de mi proyecto (`Meta-Catalog`)

Tengo todo el proyecto auditado y documentado funcionalmente. Ahora mismo se divide en **un núcleo común (Shell)** y **6 mini-apps**:

### Núcleo común (Shell)
- **Acceso y cuentas:** Login con correo/contraseña, recuperación por email y acceso con Google, Facebook y Apple.
- **5 niveles de usuario (`Free`, `Basic`, `Pro`, `Ultra`, `Admin`):** Permisos por recurso y acción, vistas de base de datos adaptadas a cada plan y un **simulador de perfil en vivo** para probar la app como cualquier rol.
- **Selector de alcance en pantallas:** Cambio rápido entre **Personal** (mis datos), **Mi Red** (mi equipo) o **Todos**.
- **Utilidades comunes:** Modo claro/oscuro e importación/exportación con **Excel (`.xlsx`)** y **Google Sheets**.

### Mini-App 1 — Tienda y Carrito (`Store & Cart`)
- Catálogo visual con precio base, oferta, porcentaje de descuento y stock del fabricante.
- Acciones directas desde cada tarjeta: añadir al carrito, marcar favorito, activar alerta de bajada de precio o pedir aviso cuando vuelva el stock.
- Panel para revisar y editar carritos propios o de la red, incluyendo *"guardar para más tarde"*.

### Mini-App 2 — Listas y Alertas de Producto
- **Favoritos** y **listas personalizadas** (privadas o compartidas, con opción de copiar/clonar una lista entera en un clic).
- **Seguimiento de precios (`Tracking`):** avisos por *precio objetivo* o cuando un producto *entra en oferta*.
- **Avisador de stock (`Stock Notifier`):** listado de productos sin stock a los que el usuario está suscrito.

### Mini-App 3 — Ventas (`Sales`)
- Registro y edición de ventas indicando vendedor, comprador, método de pago (efectivo, tarjeta, Bizum, transferencia, cambio) y descuentos por línea.
- **Contabilidad sin borrado:** las cancelaciones o devoluciones generan apuntes en negativo para no perder nunca la trazabilidad.
- Estadísticas de ventas por producto y vendedor, con opción de vincular un producto a una venta ya creada.

### Mini-App 4 — Inventario y Compras (`Inventory & Inbound`)
- Registro de compras/entradas de mercancía con **número de lote, fecha de caducidad y coste unitario**.
- Stock separado por propietario dentro de la red.
- Historial completo de movimientos (`Entrada`, `Salida`, `Devolución`, `Ajuste`) con código de colores.

### Mini-App 5 — Red Comercial, Usuarios y Agenda CRM (`Users`)
- Gestión de usuarios con cuenta y **clientes creados a mano** (sin obligarles a registrarse).
- **Árbol interactivo de red:** jerarquía visual de patrocinadores (*sponsors*) y 13 rangos comerciales.
- **Agenda CRM:** alias, etiquetas, intereses comerciales e historial de seguimientos y últimos contactos.
- Editor visual de perfiles y permisos.

### Mini-App 6 — Backoffice de Catálogo y Scraping (`Admin & Scrap`)
- Ficha completa de cosmética y perfumería: notas de salida/corazón/fondo, tipo de piel, formato, ingredientes `INCI`, `PAO` y etiquetas (`Vegano`, `Cruelty Free`, `Recargable`).
- Histórico de precios por producto, galería multimedia ordenable con *drag & drop*, árbol de categorías y campañas activas por fecha.
- **Sincronizador por Scraping:** compara el catálogo contra la fuente externa, separa propuestas en `Crear`, `Actualizar` y `Archivar`, y permite aplicarlas una por una o en bloque.

---

## 3. Dinámica para comparar esta noche

Por cada bloque vamos rellenando tres cosas simples:
1. **Coincide:** lo tenemos los dos → decidimos qué diseño y qué lógica nos quedamos.
2. **Complementa:** lo tiene solo uno → pasa directo al mapa común.
3. **Pendiente / Mejora:** huecos actuales (por ejemplo, convertir el carrito directamente en una venta cerrada o pantallas de inicio con métricas).

---

## 4. Acuerdos a cerrar al final de la reunión

1. Lista definitiva de **Mini-Apps de la primera versión** en el Monorepo Next.js.
2. Qué **base de datos y tablas maestras** usamos como punto de partida (actualmente tengo Supabase dividido en 5 esquemas: `catalog`, `inventory`, `sales`, `users`, `scrap` + vistas por plan).
3. Organización del **repositorio único en Git** y qué módulo toma cada uno para arrancar sin pisarnos.
