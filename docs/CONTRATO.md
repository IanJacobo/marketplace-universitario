# Contrato de la API: Marketplace universitario

Versión 1.0 · Monolito modular (Cuentas, Perfiles, Publicaciones, Catálogo, Moderación)

**Base URL local:** `http://localhost:3000`
**Formato:** JSON (`Content-Type: application/json`)
**Autenticación:** `Authorization: Bearer <token>` (el token se obtiene en `/api/auth/login`)

## 1. Actores

| Actor | Descripción | Qué puede hacer |
|---|---|---|
| Visitante | Persona sin sesión | Registrarse, iniciar sesión, ver categorías, comprobar el estado del servicio |
| Estudiante | Usuario con correo institucional y sesión | Todo lo anterior, ver el catálogo y el contacto del vendedor, publicar, cambiar el estado de sus publicaciones, eliminarlas y reportar |
| Moderador | Administrador del panel mínimo | Revisar reportes y ocultar publicaciones (**pendiente**, ver sección 7) |

## 2. Formato de errores

Todos los errores usan la misma forma:

```json
{ "error": { "codigo": "datos_invalidos", "mensaje": "Texto legible", "detalles": [{ "campo": "correo", "problema": "..." }] } }
```

`detalles` solo aparece en errores de validación (`datos_invalidos`). Cada elemento indica el `campo` afectado y el `problema` encontrado.

## 3. Operaciones

### 3.1 Sistema

| Método y ruta | Auth | Éxito | Errores |
|---|---|---|---|
| `GET /api/salud` | No | 200 `{ "estado": "ok" }` | — |

### 3.2 Cuentas

**POST /api/auth/register**: crea una cuenta.
- Entrada: `{ "correo": "ana@universidad.edu.mx", "contrasena": "mínimo 8 caracteres" }`
- 201: `{ "id", "correo", "estado": "activo" }`
- 400 `datos_invalidos`: correo con dominio no institucional o contraseña menor a 8 caracteres
- 409 `correo_registrado`: el correo ya existe

**POST /api/auth/login**: inicia sesión.
- Entrada: `{ "correo", "contrasena" }`
- 200: `{ "token", "usuario": { "id", "correo" } }`
- 400 `datos_invalidos`: faltan campos
- 401 `credenciales_invalidas`: correo o contraseña incorrectos

### 3.3 Catálogo

**GET /api/categorias**: lista de categorías.
- 200: `[ { "id", "nombre", "slug", "admite_precio_cero" } ]`

**GET /api/publicaciones** (requiere sesión): catálogo de publicaciones activas.
- Parámetros: `q` (texto), `categoria` (slug), `orden` (`recientes` | `precio_asc` | `precio_desc`, por defecto `recientes`), `pagina`, `limite`
- Paginación: `pagina` vale 1 por defecto y como mínimo; `limite` vale 20 por defecto y se ajusta al rango 1–50. Un valor de `pagina` o `limite` que no es número no produce error: se usa el valor por defecto.
- 200: `{ "total", "pagina", "limite", "datos": [ ... ] }`
- 400 `categoria_invalida`: el slug de `categoria` no existe
- 400 `orden_invalido`: `orden` no es `recientes`, `precio_asc` ni `precio_desc`
- 401 `no_autenticado`

**GET /api/publicaciones/{id}** (requiere sesión): detalle con vendedor (contacto visible solo con sesión) y categoría.
- 200: publicación completa
- 401 `no_autenticado`
- 404 `publicacion_no_encontrada`: la publicación no existe o está `oculta`

### 3.4 Publicaciones

**POST /api/publicaciones** (requiere sesión)
- Entrada: `{ "titulo" (5–100), "descripcion" (≤2000, opcional), "precio" (≥0, 2 decimales), "categoria_id", "fotos" (1–5) }`
- 201: publicación creada, estado `activa`
- 400 `datos_invalidos`: cualquier regla de validación, incluido precio 0 en categoría que no lo admite
- 401 `no_autenticado`
- 409 `limite_publicaciones`: ya tiene 30 publicaciones activas

**PATCH /api/publicaciones/{id}/estado** (requiere sesión, solo el dueño)
- Entrada: `{ "estado": "activa" | "pausada" | "vendida" }`
- 200: publicación actualizada (si es `vendida`, incluye `vendida_en`)
- 400 `estado_invalido`
- 401 `no_autenticado`
- 403 `sin_permiso`: no es el dueño
- 404 `publicacion_no_encontrada`: la publicación no existe o está `oculta`

**DELETE /api/publicaciones/{id}** (requiere sesión, solo el dueño)
- 204 sin cuerpo
- 401 `no_autenticado`
- 403 `sin_permiso`: no es el dueño
- 404 `publicacion_no_encontrada`: la publicación no existe
- A diferencia del detalle y del cambio de estado, una publicación `oculta` sí se puede eliminar.

### 3.5 Moderación

**POST /api/reportes** (requiere sesión)
- Entrada: `{ "publicacion_id", "motivo": "prohibido" | "engano" | "ofensivo" | "spam" | "otro", "detalle" (opcional) }`
- `detalle` se guarda recortado a 500 caracteres; si no es texto se guarda como `null`.
- 201: `{ "id", "estado": "abierto" }`
- 400 `datos_invalidos`: solo cuando `motivo` no es uno de los valores permitidos (incluye `detalles` con `campo: "motivo"`)
- 401 `no_autenticado`
- 404 `publicacion_no_encontrada`: la publicación no existe
- No se revisa el estado de la publicación: una publicación `oculta` (o `pausada` o `vendida`) también se puede reportar.

### 3.6 Errores generales

| Estado | Código | Cuándo |
|---|---|---|
| 400 | `json_invalido` | El cuerpo no es JSON válido |
| 404 | `ruta_no_encontrada` | La ruta no existe |
| 500 | `error_interno` | Falla inesperada |

## 4. Interfaz web

Además de la API, el mismo servidor sirve el frontend estático de la carpeta `public/` (HTML, CSS y JavaScript).

- `GET /` entrega `public/index.html`; los demás archivos (`/app.js`, `/styles.css`) se sirven con su nombre.
- No requiere sesión para cargarse; el frontend consume la API del mismo origen (`/api/...`), así que no hace falta configurar CORS.
- Una ruta que no corresponde a un archivo de `public/` ni a una operación de la API responde 404 `ruta_no_encontrada`.

## 5. Reglas de negocio

- Solo correos del dominio institucional pueden registrarse (decisión D2).
- El contacto del vendedor solo es visible con sesión iniciada (D3).
- Máximo 30 publicaciones activas por usuario.
- Entre 1 y 5 fotos por publicación.
- Precio 0 solo en categorías que lo admiten (por ejemplo, "Regalo o intercambio").
- Estados: `borrador`, `activa`, `pausada`, `vendida`, `oculta`. Una publicación pertenece a una sola categoría.
- La venta se acuerda fuera de la plataforma (WhatsApp o correo), según la decisión D1.

## 6. Avance de desarrollo

| Módulo | Estado |
|---|---|
| Cuentas (registro, login) | Implementado |
| Publicaciones (crear, estado, eliminar) | Implementado |
| Catálogo (listar, buscar, filtrar, detalle) | Implementado |
| Moderación (reportar) | Implementado |
| Perfiles | Parcial: el vendedor se muestra en el detalle; falta editar perfil |
| Persistencia | Pendiente: hoy es memoria; el diseño prevé PostgreSQL |

## 7. Pendiente (fuera de esta entrega)

- Verificación del correo por enlace
- Panel de moderación (listar reportes, ocultar publicaciones)
- Subida real de fotos a S3
- Limitación de intentos (rate limiting)
- Base de datos PostgreSQL
