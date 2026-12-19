# Meta-Catalog — Documentación Funcional

Panel de seguimiento del escaneo funcional exhaustivo del proyecto **Meta-Catalog** (ERP de gestión y venta de productos de cosmética).

> **Objetivo:** Documentar todas las funcionalidades, flujos de usuario, reglas de negocio, permisos y entidades del sistema a nivel funcional.

---

## Progreso general

### Fase 1: Preparación
- [x] Estructura inicial en `/docs` y panel de seguimiento en `README.md`
- [x] Tareas heredadas trasladadas a [04-backlog-e-inconsistencias.md](./docs/04-backlog-e-inconsistencias.md)

### Fase 2: Núcleo funcional
- [x] [00 — Visión general y mapa de módulos](./docs/00-vision-general.md)
- [x] [01 — Roles, permisos y acceso](./docs/01-roles-permisos-y-acceso.md)
- [x] [02 — Modelo de dominio funcional](./docs/02-modelo-de-dominio-funcional.md)
- [x] [03 — Flujos transversales](./docs/03-flujos-transversales.md)

### Fase 3: Módulos funcionales
- [x] [Módulo 01 — Store y Cart](./docs/modules/01-store-y-cart.md)
- [x] [Módulo 02 — Products](./docs/modules/02-products.md)
- [x] [Módulo 03 — Inventory e Inbound](./docs/modules/03-inventory-e-inbound.md)
- [x] [Módulo 04 — Sales](./docs/modules/04-sales.md)
- [x] [Módulo 05 — Users](./docs/modules/05-users.md)
- [x] [Módulo 06 — Admin y Scraps](./docs/modules/06-admin-y-scraps.md)

### Fase 4: Cierre y validación
- [x] [04 — Backlog e inconsistencias funcionales](./docs/04-backlog-e-inconsistencias.md)
- [x] Revisión cruzada de cobertura, permisos y dependencias

### Fase 5: Material de reunión y puesta en común
- [x] [05 — Minuta previa de reunión comparativa](./docs/05-minuta-reunion-comparativa.md)
- [x] [06 — Presentación interactiva de Mini-Apps (HTML)](./docs/06-presentacion-reunion.html)

### Fase 6: Auditoría forense de Base de Datos (Antes vs. Después)
- [x] [Índice y resumen ejecutivo de evolución de BD](./docs/database/README.md)
- [x] [01 — Cronología de commits y entornos Supabase](./docs/database/01-cronologia-commits-y-entornos.md)
- [x] [02 — Esquema ANTES (Funcional en Docker local)](./docs/database/02-esquema-antes-funcional.md)
- [x] [03 — Esquema DESPUÉS y matriz comparativa](./docs/database/03-esquema-despues-y-comparativa.md)
- [x] [04 — Diagnóstico técnico de rupturas y recuperación](./docs/database/04-diagnostico-de-rupturas.md)
- [x] [05 — Auditoría profunda de SQL, seguridad, índices y datos semilla](./docs/database/05-auditoria-profunda-sql-seguridad-y-datos.md)
- [x] [06 — Auditoría del repo: lógica oculta en UI, desajustes TS ↔ SQL y código legado](./docs/database/06-auditoria-repo-logica-oculta-y-desajustes.md)
