# 02 — Modelo de dominio funcional

> **Estado:** Completado  
> **Fuentes analizadas:** `src/app/shared/entity/*.ts`, `src/app/shared/entity/rcp/*.ts`, `src/app/shared/entity/view/*.ts`, `src/app/core/models/**/*.ts`.

---

## 1. Glosario de negocio

| Término | Significado funcional en Meta-Catalog (Yanbal-ERP) |
| :--- | :--- |
| **SKU** | Código único interno/comercial del producto. Un prefijo `INT-` indica una inconsistencia (producto con categoría desconocida o asignado internamente). |
| **EAN** | Código de barras comercial estándar del producto. |
| **Marca (`Brand`)** | Fabricante o línea de marca (identificada por `brand_code`). |
| **Categoría (`Category`)** | Taxonomía jerárquica en árbol (`parent_id`), con `slug` SEO y ruta completa (`category_full_path`). |
| **Atributos cosméticos** | Metadatos específicos de cosmética y perfumería: familia olfativa, pirámide de notas (salida/corazón/fondo), tipo de piel, formato, tamaño/unidad (`ml`/`gr`), claims éticos (`vegan`, `cruelty_free`, `refillable`), ingredientes (`INCI`) y vida útil tras apertura (`PAO`, ej. `12M`, `24M`). |
| **Campaña (`Campaign`)** | Periodo comercial con fecha de inicio y fin (`started_at`, `finished_at`) en el que aplican precios/ofertas de catálogo. |
| **Precio original vs. Precio oferta** | `original_price` es el precio base de catálogo; `sale_price` es el precio promocional vigente entre `offer_start` y `offer_end`. |
| **Stock propio vs. Stock externo** | `stock_available`: unidades físicas en el inventario del usuario/gestor dentro del ERP. `stock_external`: disponibilidad reportada en la web externa del proveedor/catálogo mediante scraping (`stock_external_updated_at`). |
| **Entrada de inventario (`Inbound`)** | Documento de compra/recepción de mercancía desde un usuario origen (`user_source_id`) hacia un destinatario (`user_target_id`), con número de referencia (`reference_number`) y líneas de lote (`StockEntry`). |
| **Lote (`StockEntry`)** | Registro de entrada de stock de un producto concreto para un propietario (`user_owner_id`), con coste unitario (`unit_cost`), número de lote (`batch_number`) y fecha de caducidad (`expiry_date`). |
| **Movimiento (`InventoryMovement`)** | Asiento inmutable de variación de stock (`IN`, `OUT`, `RETURN`, `ADJUSTMENT`), trazable a una línea de venta (`sale_item_id`) o a una entrada de stock (`stock_entry_id`). |
| **Red / Sponsor** | Estructura multinivel de venta directa: cada usuario puede tener un patrocinador (`sponsorId`) y una ruta jerárquica (`path`). Los usuarios tienen un **rango comercial** (`UserRankEnum`) independiente de su **perfil de permisos** (`ProfileSlug`). |
| **Usuario manual (`isManual`)** | Contacto/cliente creado manualmente por un gestor sin cuenta autenticada propia (`externalAuthId` nulo). |
| **Lista (`List`)** | Colección de productos perteneciente a un usuario (`owner_id`), que puede ser privada o compartida con miembros (`ListMembers`). Soporta listas de sistema (`favorites`, `price_tracking`, `stock_notifier`) y listas personalizadas. |
| **Agenda** | Ficha CRM personal que un gestor (`owner_id`) mantiene sobre otro usuario/contacto (`contact_id`), con alias, etiquetas, leads e historiales de seguimiento y último contacto. |
| **Scrap** | Proceso de extracción externa de catálogo, precios y disponibilidad desde la web de un cliente/fuente (`client`), utilizado para sincronizar productos y detectar inconsistencias. |

---

## 2. Entidades principales del dominio

### 2.1 Catálogo (`schema: catalog`)

#### `Product` (Producto)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único del producto. |
| `sku` | texto | Código SKU único. |
| `name` | texto | Nombre comercial del producto. |
| `summary` | texto | Resumen corto del producto. |
| `description` | texto | Descripción detallada. |
| `ean` | texto | Código EAN / código de barras. |
| `manufacturer_ref` | texto | Referencia del fabricante. |
| `category_id` | numérico (FK) | Categoría hoja asignada (`Category`). |
| `brand_id` | numérico (FK) | Marca asignada (`Brand`). |
| `status` | enum | `active` (Activo) \| `archived` (Archivado). |
| `created_at` / `updated_at` | fecha | Auditoría de creación y modificación. |

#### `ProductAttributes` (Atributos cosméticos — relación 1:1 con `Product`)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `product_id` | numérico (PK/FK) | Producto al que pertenecen los atributos. |
| `gender` | enum | `male` \| `female` \| `unisex`. |
| `olfactory_family` | texto (opc.) | Familia olfativa (solo perfumes). |
| `skin_type` | texto[] (opc.) | Tipos de piel compatibles (tratamiento). |
| `format` | texto | Formato físico (ej. Spray, Serum, Crema). |
| `size` | numérico | Contenido neto numérico. |
| `unit` | enum | `ml` \| `gr`. |
| `claims` | objeto JSON | `{ is_vegan: boolean, is_cruelty_free: boolean, is_refillable: boolean }`. |
| `inci` | texto / texto[] | Lista de ingredientes legales (INCI). |
| `pao` | texto | Period After Opening (ej. `"12M"`, `"24M"`). |
| `notes` | objeto JSON (opc.) | Pirámide olfativa: `{ top: string[], heart: string[], base: string[] }` (salida, corazón, fondo). |

#### `ProductMedia` (Multimedia de producto — relación 1:N con `Product`)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único del recurso multimedia. |
| `product_id` | numérico (FK) | Producto asociado. |
| `url` | texto | URL del recurso (imagen/video). |
| `type` | texto | Tipo de medio. |
| `is_main` | booleano | Indica si es la imagen principal del producto. |
| `display_order` | numérico | Orden de visualización en galería. |
| `title` / `alt_text` / `description` | texto | Metadatos descriptivos y de accesibilidad. |

#### `Category` (Categoría — jerárquica autorreferenciada)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único. |
| `name` | texto | Nombre visible de la categoría. |
| `slug` | texto | Identificador amigable para URL/SEO. |
| `description` | texto | Descripción de la categoría. |
| `parent_id` | numérico (FK opc.) | Categoría padre (nulo si es raíz). |

#### `Brand` (Marca)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único. |
| `name` | texto | Nombre de la marca. |
| `brand_code` | texto | Código corto único de marca. |
| `description` | texto | Descripción de la marca. |

#### `Campaign` (Campaña comercial)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único. |
| `name` | texto | Nombre de la campaña (ej. Campaña 01-2026). |
| `description` | texto | Descripción comercial. |
| `started_at` / `finished_at` | fecha | Ventana de vigencia de la campaña. |

#### `PriceHistory` (Histórico de precios de producto)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único del registro de precio. |
| `original_price` | numérico | Precio base sin descuento. |
| `sale_price` | numérico | Precio de oferta/venta. |
| `offer_start` / `offer_end` | fecha | Vigencia de la oferta. |
| `is_active` | booleano | Indica si es el precio vigente actual. |
| `reason` | texto | Motivo del cambio de precio (ej. campaña, scrap, ajuste manual). |

---

### 2.2 Inventario y Compras (`schema: inventory`)

#### `InventoryInbound` (Documento de entrada / compra)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único del documento de entrada. |
| `reference_number` | texto | Número de referencia/albarán/factura de compra. |
| `user_source_id` | UUID (FK) | Usuario proveedor/origen de la mercancía. |
| `user_target_id` | UUID (FK) | Usuario destinatario que recibe la mercancía. |
| `received_at` | fecha | Fecha de recepción de la mercancía. |
| `status` | enum | `started` \| `pending` \| `completed` \| `returned` \| `cancelled` \| `deleted`. |

#### `ProductInventoryStockEntry` (Línea de entrada / lote de stock)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único de la entrada de stock. |
| `inbound_id` | numérico (FK) | Documento de entrada padre (`InventoryInbound`). |
| `product_id` | numérico (FK) | Producto recibido. |
| `user_owner_id` | UUID (FK) | Usuario propietario de este lote de stock. |
| `quantity` | numérico | Cantidad de unidades recibidas. |
| `unit_cost` | numérico | Coste unitario de adquisición. |
| `batch_number` | texto | Número de lote de fabricación (trazabilidad cosmética). |
| `expiry_date` | fecha | Fecha de caducidad del lote. |
| `description` | texto | Notas/observaciones de la línea. |

#### `InventoryMovement` (Movimiento de inventario)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único del movimiento. |
| `quantity` | numérico | Cantidad movida. |
| `type` | enum | `IN` (Entrada) \| `OUT` (Salida) \| `RETURN` (Devolución) \| `ADJUSTMENT` (Ajuste). |
| `reason` | texto | Motivo descriptivo del movimiento. |
| `sale_item_id` | numérico (FK opc.) | Referencia a la línea de venta origen (si es salida/devolución de venta). |
| `stock_entry_id` | numérico (FK opc.) | Referencia a la entrada de stock origen (si es entrada/ajuste de compra). |

---

### 2.3 Ventas y Carrito (`schema: sales`)

#### `CartItem` (Artículo en carrito)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único de la línea del carrito. |
| `user_id` | UUID (FK) | Usuario propietario del carrito. |
| `product_id` | numérico (FK) | Producto añadido. |
| `quantity` | numérico | Unidades solicitadas. |
| `is_selected` | booleano | Indica si la línea está seleccionada para incluir en el cálculo/checkout. |
| `is_saved_for_later` | booleano | Indica si la línea está apartada ("Guardar para después"). |

#### `Sale` (Documento de venta)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único de la venta. |
| `user_source_id` | UUID (FK) | Usuario vendedor (de cuyo stock sale la mercancía). |
| `user_target_id` | UUID (FK) | Usuario comprador / cliente. |
| `total_amount` | numérico | Importe total de la venta. |
| `payment_method` | enum | `cash` (Efectivo) \| `card` (Tarjeta de crédito) \| `bizum` (Bizum) \| `transfer` (Transferencia bancaria) \| `exchange` (Cambio). |
| `status` | enum | `started` \| `pending` \| `completed` \| `refunded` \| `cancelled`. |

#### `SaleProduct` (Línea de producto en una venta)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador único de la línea de venta. |
| `sale_id` | numérico (FK) | Documento de venta padre (`Sale`). |
| `product_id` | numérico (FK) | Producto vendido. |
| `quantity` | numérico | Unidades vendidas. |
| `unit_price` | numérico | Precio unitario de venta aplicado al cliente. |
| `unit_cost_at_sale` | numérico | Coste unitario registrado en el momento de la venta (para cálculo de margen). |
| `discount_amount` | numérico | Importe de descuento aplicado a la línea. |
| `status` | enum | Estado individual de la línea (`SaleStatus`). |

---

### 2.4 Usuarios, Red, Listas y Agenda (`schema: users`)

#### `User` (Usuario / Cliente / Gestor)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | UUID | Identificador único interno. |
| `externalAuthId` | UUID (opc.) | Vínculo con la cuenta de autenticación (nulo si `isManual = true`). |
| `identifier` | texto | Código identificador comercial del usuario. |
| `isManual` | booleano | `true` si fue dado de alta manualmente por un gestor sin registro propio. |
| `firstName` / `lastName` | texto | Nombre y apellidos. |
| `email` / `phone` | texto (opc.) | Datos de contacto. |
| `birthday` | fecha (opc.) | Fecha de cumpleaños (útil para CRM/campañas). |
| `image` | texto | URL del avatar. |
| `rank` | enum (`UserRankEnum`) | Rango comercial en la red (13 niveles: `unknown`, `clienta`, `style_advisor`, `emprendedora`, `emprendedora_senior`, `directora_aspirante`, `directora_junior`, `directora_senior`, `directora_senior_super`, `directora_regional`, `directora_regional_estella`, `directora_master`, `admin`). |
| `sponsorId` | UUID (FK opc.) | Patrocinador directo en la red. |
| `path` | texto | Ruta materializada del árbol de red. |
| `user_owner_id` | UUID (FK) | Gestor propietario/creador del registro. |
| `user_profile_id` | UUID (FK) | Perfil de permisos asignado (`UserProfile`). |
| `status` | texto | Estado del usuario. |
| `notes` | texto (opc.) | Notas generales del usuario. |
| `profile` | objeto JSON | Preferencias cosméticas personales: `{ olfative: string[] \| null, skin: string[] \| null }`. |
| `settings` | objeto JSON | Preferencias de interfaz: `{ theme: 'light' \| 'dark' }`. |

#### `UserProfile` (Perfil de permisos)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | UUID | Identificador único del perfil. |
| `name` | texto | Nombre visible del perfil. |
| `slug` | enum (`ProfileSlug`) | `client_free` \| `client_basic` \| `manager_pro` \| `manager_ultra` \| `admin`. |
| `description` | texto (opc.) | Descripción del perfil. |
| `permissions` | JSON (`PermissionMap`) | Mapa `{ [Resource]: Action[] }`. |

#### `UserAgenda` (Ficha de agenda CRM — clave compuesta `owner_id` + `contact_id`)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `owner_id` | UUID (FK) | Gestor dueño de la ficha de agenda. |
| `contact_id` | UUID (FK) | Usuario/cliente agendado. |
| `alias` | texto (opc.) | Apodo o nombre personalizado en la agenda. |
| `tags` | texto[] (opc.) | Etiquetas de clasificación. |
| `lead` | texto[] (opc.) | Intereses / leads comerciales asociados. |
| `notes` | texto (opc.) | Notas privadas del gestor sobre el contacto. |
| `follow_up_history` | JSON[] (opc.) | Historial de seguimientos (`{ created_at, result, notes }`). |
| `last_contact_history` | JSON[] (opc.) | Historial de últimos contactos (`{ created_at, result, notes }`). |

#### `List`, `ListItem` y `ListMembers` (Listas de productos)
- **`List`:** `id`, `owner_id`, `name`, `description`, `slug` (`favorites` \| `price_tracking` \| `stock_notifier`, o nulo/personalizado), `is_private`.
- **`ListItem`:** `id`, `list_id`, `product_id`, `added_at`, `price_at_addition` (precio al añadir), `target_price` (precio objetivo), `tracking_type` (`target` Precio objetivo \| `sale` Descuento \| `none` Ninguno), `notification_sent` (booleano), `notified_at` (fecha).
- **`ListMembers`:** `list_id`, `user_id`, `role`, `joined_at` (permite compartir listas con otros usuarios).

---

### 2.5 Scraping (`schema: scrap`)

#### `Scrap` (Ejecución de scraping)
| Campo | Tipo | Descripción funcional |
| :--- | :--- | :--- |
| `id` | numérico | Identificador de la ejecución de scrap. |
| `client` | texto | Identificador del cliente/fuente scrapeada *(pendiente de vincular con tabla de clientes según backlog)*. |
| `created_at` | fecha | Fecha y hora de la extracción. |

---

## 3. Relaciones entre entidades

```mermaid
erDiagram
    Brand ||--o{ Product : "marca"
    Category ||--o{ Category : "subcategoria"
    Category ||--o{ Product : "clasifica"
    Product ||--|| ProductAttributes : "atributos cosmeticos"
    Product ||--o{ ProductMedia : "galeria"
    Product ||--o{ PriceHistory : "historico precios"

    UserProfile ||--o{ User : "asigna permisos"
    User ||--o{ User : "sponsor / red"
    User ||--o{ UserAgenda : "agenda (owner)"
    User ||--o{ UserAgenda : "contacto agendado"

    User ||--o{ List : "propietario"
    List ||--o{ ListItem : "contiene"
    List ||--o{ ListMembers : "compartida con"
    Product ||--o{ ListItem : "referenciado"

    User ||--o{ CartItem : "carrito"
    Product ||--o{ CartItem : "articulo"

    User ||--o{ InventoryInbound : "origen / destino"
    InventoryInbound ||--o{ ProductInventoryStockEntry : "lotes"
    Product ||--o{ ProductInventoryStockEntry : "producto"
    ProductInventoryStockEntry ||--o{ InventoryMovement : "genera IN/ADJUSTMENT"

    User ||--o{ Sale : "vendedor / comprador"
    Sale ||--o{ SaleProduct : "lineas"
    Product ||--o{ SaleProduct : "producto"
    SaleProduct ||--o{ InventoryMovement : "genera OUT/RETURN"
```

---

## 4. Estados y ciclos de vida

| Entidad | Valores posibles | Etiqueta en UI | Notas de ciclo de vida |
| :--- | :--- | :--- | :--- |
| **Producto (`ProductStatusEnum`)** | `active`, `archived` | Activo, Archivado | Los productos archivados se mantienen para integridad histórica de ventas/precios/movimientos. |
| **Entrada de inventario (`InventoryInboundStatusEnum`)** | `started`, `pending`, `completed`, `returned`, `cancelled`, `deleted` | Iniciado, Pendiente, Completado, Devuelto, Cancelado, Eliminado | Incluye borrado lógico (`deleted`). |
| **Venta y Línea de venta (`SaleStatus`)** | `started`, `pending`, `completed`, `refunded`, `cancelled` | Iniciado, Pendiente, Completado, Devuelto, Cancelado | El estado existe tanto en la cabecera `Sale` como a nivel individual de cada `SaleProduct` (permite devoluciones o cancelaciones parciales por línea). |
| **Movimiento de inventario (`InventoryMovementType`)** | `IN`, `OUT`, `RETURN`, `ADJUSTMENT` | Entrada, Salida, Devolución, Ajuste | Define el signo y naturaleza de cada variación de stock por propietario. |
| **Seguimiento de lista (`ListItemTrackingTypeEnum`)** | `target`, `sale`, `none` | Precio objetivo, Descuento, Ninguno | Controla cuándo debe dispararse una notificación de bajada de precio (`notification_sent` / `notified_at`). |
| **Método de pago (`SalePaymentMethod`)** | `cash`, `card`, `bizum`, `transfer`, `exchange` | Efectivo, Tarjeta de crédito, Bizum, Transferencia bancaria, Cambio | Aplicable a documentos de venta (`Sale`). |
