'use strict';

// Backend mínimo del marketplace universitario (monolito modular).
// Los datos viven en memoria: se reinician al apagar el servidor.
// En la siguiente fase se reemplazan por PostgreSQL (ver docs/CONTRATO.md).

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DOMINIO = (process.env.ALLOWED_DOMAIN || 'universidad.edu.mx').toLowerCase();
const MAX_ACTIVAS = 30;
const MOTIVOS = ['prohibido', 'engano', 'ofensivo', 'spam', 'otro'];
const ESTADOS_DUENO = ['activa', 'pausada', 'vendida'];

// ---------- Datos en memoria ----------
const categorias = [
  { id: 1, nombre: 'Libros y apuntes', slug: 'libros-y-apuntes', admite_precio_cero: false, activa: true },
  { id: 2, nombre: 'Electrónica', slug: 'electronica', admite_precio_cero: false, activa: true },
  { id: 3, nombre: 'Ropa y uniformes', slug: 'ropa-y-uniformes', admite_precio_cero: false, activa: true },
  { id: 4, nombre: 'Comida', slug: 'comida', admite_precio_cero: false, activa: true },
  { id: 5, nombre: 'Transporte', slug: 'transporte', admite_precio_cero: false, activa: true },
  { id: 6, nombre: 'Regalo o intercambio', slug: 'regalo-o-intercambio', admite_precio_cero: true, activa: true },
  { id: 7, nombre: 'Otros', slug: 'otros', admite_precio_cero: false, activa: true },
];
const usuarios = [];
const sesiones = new Map(); // token -> id de usuario
const publicaciones = [];
const reportes = [];

// ---------- Utilidades ----------
function fallo(res, estado, codigo, mensaje, detalles) {
  const cuerpo = { error: { codigo, mensaje } };
  if (detalles) cuerpo.error.detalles = detalles;
  return res.status(estado).json(cuerpo);
}

function hashear(contrasena) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(contrasena, sal, 64).toString('hex');
  return { sal, hash };
}

function contrasenaCorrecta(contrasena, usuario) {
  const calculado = crypto.scryptSync(contrasena, usuario.sal, 64);
  return crypto.timingSafeEqual(calculado, Buffer.from(usuario.hash, 'hex'));
}

function vistaPublicacion(p) {
  const vendedor = usuarios.find((u) => u.id === p.vendedor_id);
  const categoria = categorias.find((c) => c.id === p.categoria_id);
  return {
    id: p.id,
    titulo: p.titulo,
    descripcion: p.descripcion,
    precio: p.precio,
    moneda: 'MXN',
    categoria: { id: categoria.id, nombre: categoria.nombre, slug: categoria.slug },
    fotos: p.fotos,
    estado: p.estado,
    vendedor: { id: vendedor.id, correo: vendedor.correo },
    publicada_en: p.publicada_en,
    vendida_en: p.vendida_en,
  };
}

// ---------- Aplicación ----------
const app = express();
app.use(express.json());

// Frontend estático (HTML, CSS y JS) en public/: http://localhost:3000/
app.use(express.static(path.join(__dirname, 'public')));

function requiereSesion(req, res, next) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const idUsuario = m && sesiones.get(m[1]);
  const usuario = idUsuario && usuarios.find((u) => u.id === idUsuario);
  if (!usuario) {
    return fallo(res, 401, 'no_autenticado', 'Inicia sesión para continuar.');
  }
  req.usuario = usuario;
  next();
}

// Salud
app.get('/api/salud', (req, res) => {
  res.json({ estado: 'ok' });
});

// ----- Módulo Cuentas -----
app.post('/api/auth/register', (req, res) => {
  const { correo, contrasena } = req.body || {};
  const errores = [];
  if (typeof correo !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    errores.push({ campo: 'correo', problema: 'Formato de correo no válido.' });
  } else if (!correo.toLowerCase().endsWith('@' + DOMINIO)) {
    errores.push({ campo: 'correo', problema: `Solo se aceptan correos institucionales @${DOMINIO}.` });
  }
  if (typeof contrasena !== 'string' || contrasena.length < 8) {
    errores.push({ campo: 'contrasena', problema: 'Debe tener al menos 8 caracteres.' });
  }
  if (errores.length) {
    return fallo(res, 400, 'datos_invalidos', 'Revisa los datos enviados.', errores);
  }
  const correoNormal = correo.toLowerCase();
  if (usuarios.some((u) => u.correo === correoNormal)) {
    return fallo(res, 409, 'correo_registrado', 'Ese correo ya tiene una cuenta.');
  }
  const { sal, hash } = hashear(contrasena);
  const usuario = { id: crypto.randomUUID(), correo: correoNormal, sal, hash, rol: 'estudiante', estado: 'activo' };
  usuarios.push(usuario);
  res.status(201).json({ id: usuario.id, correo: usuario.correo, estado: usuario.estado });
});

app.post('/api/auth/login', (req, res) => {
  const { correo, contrasena } = req.body || {};
  if (typeof correo !== 'string' || typeof contrasena !== 'string') {
    return fallo(res, 400, 'datos_invalidos', 'Envía correo y contraseña.');
  }
  const usuario = usuarios.find((u) => u.correo === correo.toLowerCase());
  if (!usuario || !contrasenaCorrecta(contrasena, usuario)) {
    return fallo(res, 401, 'credenciales_invalidas', 'Correo o contraseña incorrectos.');
  }
  const token = crypto.randomBytes(24).toString('hex');
  sesiones.set(token, usuario.id);
  res.json({ token, usuario: { id: usuario.id, correo: usuario.correo } });
});

// ----- Módulo Catálogo -----
app.get('/api/categorias', (req, res) => {
  res.json(categorias.filter((c) => c.activa));
});

app.get('/api/publicaciones', requiereSesion, (req, res) => {
  const { q, categoria, orden = 'recientes' } = req.query;
  const pagina = Math.max(parseInt(req.query.pagina, 10) || 1, 1);
  const limite = Math.min(Math.max(parseInt(req.query.limite, 10) || 20, 1), 50);

  let lista = publicaciones.filter((p) => p.estado === 'activa');

  if (q) {
    const texto = String(q).toLowerCase();
    lista = lista.filter((p) => `${p.titulo} ${p.descripcion}`.toLowerCase().includes(texto));
  }
  if (categoria) {
    const cat = categorias.find((c) => c.slug === categoria);
    if (!cat) return fallo(res, 400, 'categoria_invalida', 'La categoría indicada no existe.');
    lista = lista.filter((p) => p.categoria_id === cat.id);
  }
  if (orden === 'recientes') {
    lista.sort((a, b) => b.publicada_en.localeCompare(a.publicada_en));
  } else if (orden === 'precio_asc') {
    lista.sort((a, b) => a.precio - b.precio);
  } else if (orden === 'precio_desc') {
    lista.sort((a, b) => b.precio - a.precio);
  } else {
    return fallo(res, 400, 'orden_invalido', 'Usa recientes, precio_asc o precio_desc.');
  }

  const total = lista.length;
  const datos = lista.slice((pagina - 1) * limite, pagina * limite).map(vistaPublicacion);
  res.json({ total, pagina, limite, datos });
});

app.get('/api/publicaciones/:id', requiereSesion, (req, res) => {
  const p = publicaciones.find((x) => x.id === req.params.id);
  if (!p || p.estado === 'oculta') {
    return fallo(res, 404, 'publicacion_no_encontrada', 'La publicación no existe.');
  }
  res.json(vistaPublicacion(p));
});

// ----- Módulo Publicaciones -----
app.post('/api/publicaciones', requiereSesion, (req, res) => {
  const { titulo, descripcion = '', precio, categoria_id, fotos } = req.body || {};
  const errores = [];

  if (typeof titulo !== 'string' || titulo.trim().length < 5 || titulo.trim().length > 100) {
    errores.push({ campo: 'titulo', problema: 'Debe tener entre 5 y 100 caracteres.' });
  }
  if (typeof descripcion !== 'string' || descripcion.length > 2000) {
    errores.push({ campo: 'descripcion', problema: 'Máximo 2000 caracteres.' });
  }
  if (typeof precio !== 'number' || !/^\d+(\.\d{1,2})?$/.test(String(precio))) {
    errores.push({ campo: 'precio', problema: 'Debe ser un número de 0 en adelante con máximo 2 decimales.' });
  }
  const categoria = categorias.find((c) => c.id === categoria_id && c.activa);
  if (!categoria) {
    errores.push({ campo: 'categoria_id', problema: 'Elige una categoría válida.' });
  } else if (precio === 0 && !categoria.admite_precio_cero) {
    errores.push({ campo: 'precio', problema: 'Esta categoría no admite precio 0.' });
  }
  if (!Array.isArray(fotos) || fotos.length < 1 || fotos.length > 5 || fotos.some((f) => typeof f !== 'string' || !f)) {
    errores.push({ campo: 'fotos', problema: 'Envía de 1 a 5 fotos.' });
  }
  if (errores.length) {
    return fallo(res, 400, 'datos_invalidos', 'Revisa los datos enviados.', errores);
  }

  const activas = publicaciones.filter((p) => p.vendedor_id === req.usuario.id && p.estado === 'activa').length;
  if (activas >= MAX_ACTIVAS) {
    return fallo(res, 409, 'limite_publicaciones', `Ya tienes ${MAX_ACTIVAS} publicaciones activas.`);
  }

  const ahora = new Date().toISOString();
  const publicacion = {
    id: crypto.randomUUID(),
    vendedor_id: req.usuario.id,
    categoria_id: categoria.id,
    titulo: titulo.trim(),
    descripcion,
    precio,
    fotos,
    estado: 'activa',
    publicada_en: ahora,
    vendida_en: null,
  };
  publicaciones.push(publicacion);
  res.status(201).json(vistaPublicacion(publicacion));
});

app.patch('/api/publicaciones/:id/estado', requiereSesion, (req, res) => {
  const p = publicaciones.find((x) => x.id === req.params.id);
  if (!p || p.estado === 'oculta') {
    return fallo(res, 404, 'publicacion_no_encontrada', 'La publicación no existe.');
  }
  if (p.vendedor_id !== req.usuario.id) {
    return fallo(res, 403, 'sin_permiso', 'Solo el dueño puede cambiar el estado.');
  }
  const { estado } = req.body || {};
  if (!ESTADOS_DUENO.includes(estado)) {
    return fallo(res, 400, 'estado_invalido', 'Usa activa, pausada o vendida.');
  }
  p.estado = estado;
  p.vendida_en = estado === 'vendida' ? new Date().toISOString() : null;
  res.json(vistaPublicacion(p));
});

app.delete('/api/publicaciones/:id', requiereSesion, (req, res) => {
  const indice = publicaciones.findIndex((x) => x.id === req.params.id);
  if (indice === -1) {
    return fallo(res, 404, 'publicacion_no_encontrada', 'La publicación no existe.');
  }
  if (publicaciones[indice].vendedor_id !== req.usuario.id) {
    return fallo(res, 403, 'sin_permiso', 'Solo el dueño puede eliminarla.');
  }
  publicaciones.splice(indice, 1);
  res.status(204).end();
});

// ----- Módulo Moderación -----
app.post('/api/reportes', requiereSesion, (req, res) => {
  const { publicacion_id, motivo, detalle = null } = req.body || {};
  if (!MOTIVOS.includes(motivo)) {
    return fallo(res, 400, 'datos_invalidos', 'Motivo no válido.', [
      { campo: 'motivo', problema: `Usa uno de: ${MOTIVOS.join(', ')}.` },
    ]);
  }
  const p = publicaciones.find((x) => x.id === publicacion_id);
  if (!p) {
    return fallo(res, 404, 'publicacion_no_encontrada', 'La publicación no existe.');
  }
  const reporte = {
    id: crypto.randomUUID(),
    reportante_id: req.usuario.id,
    publicacion_id: p.id,
    motivo,
    detalle: typeof detalle === 'string' ? detalle.slice(0, 500) : null,
    estado: 'abierto',
    creado_en: new Date().toISOString(),
  };
  reportes.push(reporte);
  res.status(201).json({ id: reporte.id, estado: reporte.estado });
});

// ----- Errores -----
app.use((req, res) => {
  fallo(res, 404, 'ruta_no_encontrada', 'La ruta no existe.');
});

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err.type === 'entity.parse.failed') {
    return fallo(res, 400, 'json_invalido', 'El cuerpo de la petición no es JSON válido.');
  }
  console.error(err);
  fallo(res, 500, 'error_interno', 'Ocurrió un error inesperado.');
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`API del marketplace escuchando en http://localhost:${PORT}`);
    console.log(`Dominio institucional aceptado: @${DOMINIO}`);
  });
}

module.exports = app;
