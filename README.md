# Marketplace universitario: API

Backend mínimo (Node.js + Express) del marketplace donde los estudiantes publican lo que venden. Los datos viven en memoria y se reinician al apagar el servidor.

## Requisitos
Node.js 18 o superior.

## Uso
```bash
npm install
npm start        # http://localhost:3000
npm test         # prueba automática de éxito y error
```

Variables opcionales: `PORT` (3000) y `ALLOWED_DOMAIN` (universidad.edu.mx).

## Frontend
`npm start` también sirve la interfaz web de `public/` (HTML, CSS y JS sin frameworks) en http://localhost:3000. Incluye registro, inicio de sesión, catálogo con búsqueda y filtro por categoría, detalle, crear publicación, marcar como vendida y reportar.

## Probar con Bruno
1. Abre Bruno, elige **Open Collection** y selecciona la carpeta `bruno/`.
2. Arriba a la derecha, elige el entorno **local**.
3. Con el servidor encendido, ejecuta las peticiones **en orden (01 a 28)**. Cada una guarda variables (correo, token, id) para la siguiente.
4. Para ejecutarlas todas de una vez: clic derecho sobre la colección y **Run**.

Cada petición lleva en su nombre el código esperado (200, 201, 400, 401, 403, 404, 409, 204).

## Documentación
El contrato completo está en `docs/CONTRATO.md`.

## Pendiente
Verificación de correo, panel de moderación, fotos en S3, límite de intentos y PostgreSQL.
