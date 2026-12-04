'use strict';

// Prueba de humo: recorre los casos de éxito y de error principales.
const test = require('node:test');
const assert = require('node:assert');
const app = require('../server');

let servidor;
let base;

test.before(async () => {
  await new Promise((resolve) => {
    servidor = app.listen(0, resolve);
  });
  base = `http://localhost:${servidor.address().port}`;
});

test.after(() => servidor.close());

async function api(ruta, { metodo = 'GET', cuerpo, token } = {}) {
  const res = await fetch(base + ruta, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await res.text();
  return { estado: res.status, cuerpo: texto ? JSON.parse(texto) : null };
}

test('flujo completo con casos de éxito y de error', async () => {
  const correo = `ana${Date.now()}@universidad.edu.mx`;

  assert.equal((await api('/api/salud')).estado, 200);
  assert.equal((await api('/api/auth/register', { metodo: 'POST', cuerpo: { correo, contrasena: 'Segura1234' } })).estado, 201);
  assert.equal((await api('/api/auth/register', { metodo: 'POST', cuerpo: { correo, contrasena: 'Segura1234' } })).estado, 409);
  assert.equal((await api('/api/auth/register', { metodo: 'POST', cuerpo: { correo: 'ana@gmail.com', contrasena: 'Segura1234' } })).estado, 400);
  assert.equal((await api('/api/auth/login', { metodo: 'POST', cuerpo: { correo, contrasena: 'incorrecta' } })).estado, 401);

  const login = await api('/api/auth/login', { metodo: 'POST', cuerpo: { correo, contrasena: 'Segura1234' } });
  assert.equal(login.estado, 200);
  const token = login.cuerpo.token;

  assert.equal((await api('/api/publicaciones')).estado, 401);

  const datos = { titulo: 'Cálculo de Stewart, 8.ª edición', descripcion: 'Buen estado', precio: 350, categoria_id: 1, fotos: ['foto1.jpg'] };
  const creada = await api('/api/publicaciones', { metodo: 'POST', cuerpo: datos, token });
  assert.equal(creada.estado, 201);
  const id = creada.cuerpo.id;

  assert.equal((await api('/api/publicaciones', { metodo: 'POST', cuerpo: { ...datos, titulo: 'Lib' }, token })).estado, 400);
  assert.equal((await api('/api/publicaciones?q=stewart', { token })).cuerpo.total, 1);
  assert.equal((await api(`/api/publicaciones/${id}`, { token })).estado, 200);
  assert.equal((await api('/api/publicaciones/no-existe', { token })).estado, 404);
  assert.equal((await api(`/api/publicaciones/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado: 'vendida' }, token })).estado, 200);
  assert.equal((await api(`/api/publicaciones/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado: 'otra' }, token })).estado, 400);
  assert.equal((await api('/api/reportes', { metodo: 'POST', cuerpo: { publicacion_id: id, motivo: 'spam' }, token })).estado, 201);
  assert.equal((await api(`/api/publicaciones/${id}`, { metodo: 'DELETE', token })).estado, 204);
  assert.equal((await api(`/api/publicaciones/${id}`, { metodo: 'DELETE', token })).estado, 404);
});

test('detalles del contrato (docs/CONTRATO.md)', async () => {
  const correo = `luis${Date.now()}@universidad.edu.mx`;

  // Registro: la respuesta incluye el estado de la cuenta.
  const registro = await api('/api/auth/register', { metodo: 'POST', cuerpo: { correo, contrasena: 'Segura1234' } });
  assert.equal(registro.estado, 201);
  assert.equal(registro.cuerpo.estado, 'activo');

  // Errores de validación: cada detalle trae campo y problema.
  const dominio = await api('/api/auth/register', { metodo: 'POST', cuerpo: { correo: 'luis@gmail.com', contrasena: 'Segura1234' } });
  assert.equal(dominio.estado, 400);
  assert.equal(dominio.cuerpo.error.detalles[0].campo, 'correo');
  assert.equal(typeof dominio.cuerpo.error.detalles[0].problema, 'string');

  const token = (await api('/api/auth/login', { metodo: 'POST', cuerpo: { correo, contrasena: 'Segura1234' } })).cuerpo.token;

  const invalida = await api('/api/publicaciones', { metodo: 'POST', cuerpo: { titulo: 'Lib', precio: -50, categoria_id: 99, fotos: [] }, token });
  assert.equal(invalida.estado, 400);
  assert.ok(invalida.cuerpo.error.detalles.length > 1);
  for (const d of invalida.cuerpo.error.detalles) {
    assert.equal(typeof d.campo, 'string');
    assert.equal(typeof d.problema, 'string');
  }

  // Catálogo: códigos de error propios y paginación tolerante.
  const categoria = await api('/api/publicaciones?categoria=no-existe', { token });
  assert.equal(categoria.estado, 400);
  assert.equal(categoria.cuerpo.error.codigo, 'categoria_invalida');

  const orden = await api('/api/publicaciones?orden=baratos', { token });
  assert.equal(orden.estado, 400);
  assert.equal(orden.cuerpo.error.codigo, 'orden_invalido');

  const paginacion = await api('/api/publicaciones?pagina=abc&limite=500', { token });
  assert.equal(paginacion.estado, 200);
  assert.equal(paginacion.cuerpo.pagina, 1);
  assert.equal(paginacion.cuerpo.limite, 50);

  // Reportes: una publicación vendida también se puede reportar.
  const datos = { titulo: 'Calculadora científica', precio: 200, categoria_id: 2, fotos: ['calc.jpg'] };
  const id = (await api('/api/publicaciones', { metodo: 'POST', cuerpo: datos, token })).cuerpo.id;
  assert.equal((await api(`/api/publicaciones/${id}/estado`, { metodo: 'PATCH', cuerpo: { estado: 'vendida' }, token })).estado, 200);
  const reporte = await api('/api/reportes', { metodo: 'POST', cuerpo: { publicacion_id: id, motivo: 'engano' }, token });
  assert.equal(reporte.estado, 201);
  assert.equal(reporte.cuerpo.estado, 'abierto');

  // Reportes: motivo inválido indica el campo motivo.
  const motivo = await api('/api/reportes', { metodo: 'POST', cuerpo: { publicacion_id: id, motivo: 'no-me-gusta' }, token });
  assert.equal(motivo.estado, 400);
  assert.equal(motivo.cuerpo.error.codigo, 'datos_invalidos');
  assert.equal(motivo.cuerpo.error.detalles[0].campo, 'motivo');
  assert.equal(typeof motivo.cuerpo.error.detalles[0].problema, 'string');

  // Interfaz web: la raíz entrega el HTML de public/ (no es JSON, por eso fetch directo).
  const inicio = await fetch(`${base}/`);
  assert.equal(inicio.status, 200);
  assert.match(inicio.headers.get('content-type'), /text\/html/);

  // Ruta inexistente.
  const ruta = await api('/api/no-existe');
  assert.equal(ruta.estado, 404);
  assert.equal(ruta.cuerpo.error.codigo, 'ruta_no_encontrada');
});
