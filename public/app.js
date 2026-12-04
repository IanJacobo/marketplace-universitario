'use strict';

// Frontend del marketplace universitario (HTML + CSS + JS, sin frameworks).
// Solo usa las operaciones de docs/CONTRATO.md. Navegación por hash (#/ruta).

// ---------- Sesión ----------
const sesion = {
  token: localStorage.getItem('mp_token'),
  usuario: JSON.parse(localStorage.getItem('mp_usuario') || 'null'),
};
let avisoPendiente = null; // mensaje que se muestra en la siguiente pantalla
let categoriasCache = null;

function guardarSesion(token, usuario) {
  sesion.token = token;
  sesion.usuario = usuario;
  localStorage.setItem('mp_token', token);
  localStorage.setItem('mp_usuario', JSON.stringify(usuario));
}

function cerrarSesion() {
  sesion.token = null;
  sesion.usuario = null;
  localStorage.removeItem('mp_token');
  localStorage.removeItem('mp_usuario');
}

// ---------- Cliente de la API ----------
class ErrorApi extends Error {
  constructor(estado, cuerpo) {
    const e = (cuerpo && cuerpo.error) || {};
    super(e.mensaje || 'No se pudo completar la operación.');
    this.estado = estado;
    this.codigo = e.codigo || 'error_desconocido';
    this.detalles = e.detalles || [];
  }
}

async function api(metodo, ruta, cuerpo) {
  const opciones = { method: metodo, headers: {} };
  if (sesion.token) opciones.headers.Authorization = `Bearer ${sesion.token}`;
  if (cuerpo !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }
  let res;
  try {
    res = await fetch(ruta, opciones);
  } catch {
    throw new ErrorApi(0, { error: { codigo: 'sin_conexion', mensaje: 'No hay conexión con el servidor.' } });
  }
  if (res.status === 204) return null;
  const datos = await res.json().catch(() => null);
  if (res.ok) return datos;

  // La sesión venció (por ejemplo, el servidor se reinició y perdió los datos en memoria).
  if (res.status === 401 && datos && datos.error && datos.error.codigo === 'no_autenticado') {
    cerrarSesion();
    avisoPendiente = { tipo: 'ambar', texto: 'Tu sesión terminó. Inicia sesión de nuevo.' };
    ir('#/login');
  }
  throw new ErrorApi(res.status, datos);
}

// El contrato dice "mensaje" en los detalles; el servidor actual envía "problema". Aceptamos ambos.
function erroresPorCampo(err) {
  const mapa = {};
  for (const d of err.detalles || []) {
    if (d && d.campo && !mapa[d.campo]) mapa[d.campo] = d.mensaje || d.problema;
  }
  return mapa;
}

async function obtenerCategorias() {
  if (!categoriasCache) categoriasCache = await api('GET', '/api/categorias');
  return categoriasCache;
}

// ---------- Utilidades de DOM ----------
function h(etiqueta, atributos, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos || {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave.startsWith('on')) el.addEventListener(clave.slice(2), valor);
    else if (clave === 'html') el.innerHTML = valor; // solo para íconos SVG fijos de este archivo
    else if (valor === true) el.setAttribute(clave, '');
    else el.setAttribute(clave, valor);
  }
  for (const hijo of hijos.flat()) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return el;
}

const ICONOS = {
  atras: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  bandera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  imagen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.8"/><path d="M21 15l-5-5L5 21"/></svg>',
  buscar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  caja: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  alerta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18h.01"/></svg>',
  candado: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>',
  catalogo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>',
  vender: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  salir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 17l5-5-5-5M15 12H4"/></svg>',
};

function icono(nombre, clase = 'icono') {
  return h('span', { class: clase, 'aria-hidden': 'true', html: ICONOS[nombre] });
}

const PASTELES = ['#dce7f5', '#f1e4cc', '#e3efdf', '#f1dde3', '#e7e0f3', '#dcebea'];
function colorDe(texto) {
  let n = 0;
  for (const c of String(texto)) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return PASTELES[n % PASTELES.length];
}

// Las fotos todavía no se suben a un almacenamiento real (pendiente en el contrato):
// la API solo guarda su nombre, así que mostramos un marcador de color.
function marcadorFoto(semilla, extra) {
  return h('div', { class: 'foto', style: `background:${colorDe(semilla)}` }, icono('imagen', ''), extra);
}

const formatoPrecio = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
function precioTexto(precio) { return `$${formatoPrecio.format(precio)}`; }

function haceCuanto(iso) {
  const seg = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seg < 60) return 'hace un momento';
  const min = Math.floor(seg / 60);
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? 'hace 1 día' : `hace ${dias} días`;
}

function iniciales(correo) {
  const local = String(correo).split('@')[0];
  const partes = local.split(/[._-]+/).filter(Boolean);
  return ((partes[0] || '?')[0] + (partes[1] ? partes[1][0] : (partes[0] || '?')[1] || '')).toUpperCase();
}

function encabezado(titulo, { atras, derecha } = {}) {
  return h('header', { class: 'encabezado' },
    atras ? h('button', { class: 'icono-btn', 'aria-label': 'Volver', onclick: atras === true ? () => history.back() : () => ir(atras) }, icono('atras', '')) : null,
    h('h1', {}, titulo),
    derecha || null,
  );
}

function aviso(tipo, ...contenido) {
  return h('div', { class: `aviso aviso-${tipo}`, role: tipo === 'error' ? 'alert' : 'status' }, ...contenido);
}

function tomarAvisoPendiente() {
  if (!avisoPendiente) return null;
  const a = avisoPendiente;
  avisoPendiente = null;
  return aviso(a.tipo, a.texto);
}

function estadoVacio(nombreIcono, titulo, texto, accion, claseCirculo = '') {
  return h('div', { class: 'vacio' },
    h('div', { class: `circulo ${claseCirculo}`, html: ICONOS[nombreIcono] }),
    h('h2', {}, titulo),
    texto ? h('p', {}, texto) : null,
    accion || null,
  );
}

function marcarCampo(entrada, contenedorError, mensaje) {
  entrada.classList.toggle('invalida', Boolean(mensaje));
  entrada.setAttribute('aria-invalid', mensaje ? 'true' : 'false');
  contenedorError.textContent = mensaje || '';
  contenedorError.hidden = !mensaje;
}

// ---------- Navegación ----------
const app = document.getElementById('app');
const barra = document.getElementById('barra');
const capa = document.getElementById('capa');

function ir(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function leerRuta() {
  const [ruta, consulta = ''] = location.hash.replace(/^#/, '').split('?');
  return { partes: ruta.split('/').filter(Boolean), params: new URLSearchParams(consulta) };
}

function mostrarBarra(activa) {
  barra.hidden = !sesion.token;
  if (!sesion.token) return;
  barra.replaceChildren(h('div', { class: 'barra-interior' },
    h('a', { href: '#/catalogo', class: activa === 'catalogo' ? 'activo' : null, 'aria-current': activa === 'catalogo' ? 'page' : null }, icono('catalogo', ''), 'Catálogo'),
    h('a', { href: '#/vender', class: activa === 'vender' ? 'activo' : null, 'aria-current': activa === 'vender' ? 'page' : null }, icono('vender', ''), 'Vender'),
    h('button', { type: 'button', onclick: () => { cerrarSesion(); avisoPendiente = { tipo: 'exito', texto: 'Cerraste sesión.' }; ir('#/login'); } }, icono('salir', ''), 'Cerrar sesión'),
  ));
}

let renderActual = 0;
async function render() {
  const turno = ++renderActual;
  cerrarCapa();
  const { partes, params } = leerRuta();
  const [seccion, id, sub] = partes;
  const privadas = ['catalogo', 'publicacion', 'vender', 'publicada', 'reporte-enviado'];

  if (privadas.includes(seccion) && !sesion.token) {
    avisoPendiente = avisoPendiente || { tipo: 'ambar', texto: 'Inicia sesión para ver el catálogo.' };
    return ir('#/login');
  }
  if (!seccion && sesion.token) return ir('#/catalogo');
  if ((seccion === 'login' || seccion === 'registro') && sesion.token) return ir('#/catalogo');

  window.scrollTo(0, 0);
  const pintar = (...nodos) => { if (turno === renderActual) app.replaceChildren(...nodos); };
  const vigente = () => turno === renderActual;

  switch (seccion) {
    case undefined: mostrarBarra(); return pintar(vistaInicio());
    case 'registro': mostrarBarra(); return pintar(vistaRegistro());
    case 'login': mostrarBarra(); return pintar(vistaLogin(params));
    case 'catalogo': mostrarBarra('catalogo'); return vistaCatalogo(params, pintar, vigente);
    case 'publicacion':
      mostrarBarra();
      if (sub === 'reportar') return vistaReportar(id, pintar, vigente);
      return vistaDetalle(id, pintar, vigente);
    case 'reporte-enviado': mostrarBarra(); return pintar(vistaReporteEnviado());
    case 'vender': mostrarBarra('vender'); return vistaVender(pintar, vigente);
    case 'publicada': mostrarBarra('vender'); return vistaPublicada(id, pintar, vigente);
    default:
      mostrarBarra();
      return pintar(h('div', { class: 'contenido' }, estadoVacio('alerta', 'Página no encontrada', 'La dirección no existe.', h('a', { class: 'btn btn-primario btn-auto', href: '#/' }, 'Ir al inicio'))));
  }
}

window.addEventListener('hashchange', render);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarCapa(); });
capa.addEventListener('click', (e) => { if (e.target === capa) cerrarCapa(); });

function abrirCapa(contenido) {
  capa.replaceChildren(contenido);
  capa.hidden = false;
  const primero = contenido.querySelector('a, button');
  if (primero) primero.focus();
}
function cerrarCapa() { capa.hidden = true; capa.replaceChildren(); }

// ---------- Pantallas: visitante ----------
function vistaInicio() {
  const tiles = [
    ['Libros', 'libros-y-apuntes', '#dce7f5'],
    ['Electrónica', 'electronica', '#f1e4cc'],
    ['Ropa', 'ropa-y-uniformes', '#e3efdf'],
  ];
  return h('div', {},
    h('header', { class: 'encabezado' },
      h('div', { class: 'marca' }, h('span', { class: 'marca-logo', 'aria-hidden': 'true' }), 'Marketplace'),
      h('a', { href: '#/login' }, 'Iniciar sesión'),
    ),
    h('main', { class: 'contenido' },
      h('div', { class: 'tiles' }, tiles.map(([nombre, slug, color]) =>
        h('a', { class: 'tile', href: `#/catalogo?categoria=${slug}`, style: `background:${color}` }, nombre))),
      h('section', { class: 'hero' },
        h('h2', {}, 'Compra y vende entre estudiantes'),
        h('p', {}, 'Publica lo que vendes o encuentra libros, apuntes, ropa y más de otros estudiantes de tu universidad.'),
      ),
      h('a', { class: 'btn btn-primario', href: '#/registro' }, 'Crear cuenta'),
      h('a', { class: 'btn btn-secundario', href: '#/login' }, 'Iniciar sesión'),
      h('p', { class: 'candado' }, icono('candado', ''), ' Solo con correo institucional'),
      h('section', { class: 'como' },
        h('h3', {}, 'Cómo funciona'),
        h('ol', {},
          h('li', {}, h('span', { class: 'num' }, '1'), 'Regístrate con tu correo institucional'),
          h('li', {}, h('span', { class: 'num' }, '2'), 'Publica tus artículos o explora el catálogo'),
          h('li', {}, h('span', { class: 'num' }, '3'), 'Contacta al vendedor por correo'),
        ),
        h('p', { class: 'texto-suave' }, 'El pago y la entrega los acuerdas directamente con el vendedor, fuera de la app.'),
      ),
    ),
  );
}

function vistaRegistro() {
  const correo = h('input', { class: 'entrada', id: 'correo', type: 'email', autocomplete: 'email', placeholder: 'nombre@universidad.edu.mx', required: true });
  const errCorreo = h('p', { class: 'error-campo', hidden: true });
  const contrasena = h('input', { class: 'entrada', id: 'contrasena', type: 'password', autocomplete: 'new-password', placeholder: 'Mínimo 8 caracteres', required: true });
  const errContrasena = h('p', { class: 'error-campo', hidden: true });
  const terminos = h('input', { type: 'checkbox', id: 'terminos' });
  const errTerminos = h('p', { class: 'error-campo', hidden: true });
  const zonaAviso = h('div');
  const boton = h('button', { class: 'btn btn-primario', type: 'submit' }, 'Crear cuenta');

  async function enviar(e) {
    e.preventDefault();
    zonaAviso.replaceChildren();
    const valCorreo = correo.value.trim();
    const errores = {
      correo: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valCorreo) ? '' : 'Escribe un correo válido.',
      contrasena: contrasena.value.length >= 8 ? '' : 'Debe tener al menos 8 caracteres.',
    };
    marcarCampo(correo, errCorreo, errores.correo);
    marcarCampo(contrasena, errContrasena, errores.contrasena);
    errTerminos.textContent = terminos.checked ? '' : 'Acepta los términos para continuar.';
    errTerminos.hidden = terminos.checked;
    if (errores.correo || errores.contrasena || !terminos.checked) return;

    boton.disabled = true;
    boton.textContent = 'Creando cuenta…';
    try {
      await api('POST', '/api/auth/register', { correo: valCorreo, contrasena: contrasena.value });
      avisoPendiente = { tipo: 'exito', texto: 'Cuenta creada. Ya puedes iniciar sesión.' };
      ir(`#/login?correo=${encodeURIComponent(valCorreo.toLowerCase())}`);
    } catch (err) {
      if (err.codigo === 'datos_invalidos') {
        const campos = erroresPorCampo(err);
        marcarCampo(correo, errCorreo, campos.correo);
        marcarCampo(contrasena, errContrasena, campos.contrasena);
      } else if (err.codigo === 'correo_registrado') {
        marcarCampo(correo, errCorreo, 'Ese correo ya tiene una cuenta. Inicia sesión.');
      } else {
        zonaAviso.replaceChildren(aviso('error', err.message));
      }
    } finally {
      boton.disabled = false;
      boton.textContent = 'Crear cuenta';
    }
  }

  return h('div', {},
    encabezado('Crear cuenta', { atras: '#/' }),
    h('main', { class: 'contenido' },
      h('p', { class: 'texto-suave' }, 'Usa tu correo institucional. Los correos personales no se aceptan.'),
      zonaAviso,
      h('form', { novalidate: true, onsubmit: enviar },
        h('div', { class: 'campo' },
          h('label', { for: 'correo' }, 'Correo institucional'), correo,
          h('p', { class: 'ayuda' }, 'Solo se aceptan correos del dominio de la universidad.'), errCorreo),
        h('div', { class: 'campo' }, h('label', { for: 'contrasena' }, 'Contraseña'), contrasena, errContrasena),
        h('label', { class: 'casilla', for: 'terminos' }, terminos, h('span', {}, 'Acepto los términos de uso y el aviso de privacidad.')),
        errTerminos,
        boton,
      ),
      h('p', { class: 'pie-form' }, '¿Ya tienes cuenta? ', h('a', { href: '#/login' }, 'Inicia sesión')),
    ),
  );
}

function vistaLogin(params) {
  const correo = h('input', { class: 'entrada', id: 'correo', type: 'email', autocomplete: 'email', placeholder: 'nombre@universidad.edu.mx', value: params.get('correo') || null });
  const contrasena = h('input', { class: 'entrada', id: 'contrasena', type: 'password', autocomplete: 'current-password', placeholder: 'Tu contraseña' });
  const zonaAviso = h('div', {}, tomarAvisoPendiente());
  const boton = h('button', { class: 'btn btn-primario', type: 'submit' }, 'Entrar');

  async function enviar(e) {
    e.preventDefault();
    zonaAviso.replaceChildren();
    correo.classList.remove('invalida');
    contrasena.classList.remove('invalida');
    if (!correo.value.trim() || !contrasena.value) {
      zonaAviso.replaceChildren(aviso('error', 'Escribe tu correo y tu contraseña.'));
      return;
    }
    boton.disabled = true;
    boton.textContent = 'Entrando…';
    try {
      const r = await api('POST', '/api/auth/login', { correo: correo.value.trim(), contrasena: contrasena.value });
      guardarSesion(r.token, r.usuario);
      ir('#/catalogo');
    } catch (err) {
      if (err.codigo === 'credenciales_invalidas') {
        correo.classList.add('invalida');
        contrasena.classList.add('invalida');
        zonaAviso.replaceChildren(aviso('error', h('span', {}, h('strong', {}, 'Correo o contraseña incorrectos.'), ' Revisa tus datos e inténtalo de nuevo.')));
      } else {
        zonaAviso.replaceChildren(aviso('error', err.message));
      }
      boton.disabled = false;
      boton.textContent = 'Entrar';
    }
  }

  return h('div', {},
    encabezado('Iniciar sesión', { atras: '#/' }),
    h('main', { class: 'contenido' },
      zonaAviso,
      h('form', { novalidate: true, onsubmit: enviar },
        h('div', { class: 'campo' }, h('label', { for: 'correo' }, 'Correo institucional'), correo),
        h('div', { class: 'campo' }, h('label', { for: 'contrasena' }, 'Contraseña'), contrasena),
        boton,
      ),
      h('p', { class: 'pie-form' }, '¿No tienes cuenta? ', h('a', { href: '#/registro' }, 'Crear cuenta')),
    ),
  );
}

// ---------- Catálogo ----------
const ORDENES = { recientes: 'Más recientes', precio_asc: 'Precio: menor a mayor', precio_desc: 'Precio: mayor a menor' };
const LIMITE = 20;

function hashCatalogo(cambios, actuales) {
  const p = new URLSearchParams(actuales);
  for (const [k, v] of Object.entries(cambios)) {
    if (v === '' || v === null || v === undefined) p.delete(k); else p.set(k, v);
  }
  if (!('pagina' in cambios)) p.delete('pagina');
  if (p.get('orden') === 'recientes') p.delete('orden');
  const s = p.toString();
  return `#/catalogo${s ? `?${s}` : ''}`;
}

function tarjetaPublicacion(p) {
  return h('a', { class: 'tarjeta', href: `#/publicacion/${encodeURIComponent(p.id)}` },
    marcadorFoto(p.id),
    h('p', { class: 'tarjeta-titulo' }, p.titulo),
    h('div', { class: 'tarjeta-precio' }, precioTexto(p.precio)),
  );
}

function esqueletoCatalogo() {
  return h('div', { class: 'rejilla', 'aria-hidden': 'true' }, Array.from({ length: 6 }, () =>
    h('div', { class: 'esqueleto' }, h('div', { class: 'foto' }), h('div', { class: 'linea', style: 'width:85%' }), h('div', { class: 'linea', style: 'width:55%' }), h('div', { class: 'linea', style: 'width:35%' }))));
}

async function vistaCatalogo(params, pintar, vigente) {
  const q = (params.get('q') || '').trim();
  const categoria = params.get('categoria') || '';
  const orden = ORDENES[params.get('orden')] ? params.get('orden') : 'recientes';
  const pagina = Math.max(parseInt(params.get('pagina'), 10) || 1, 1);

  const buscador = h('input', { type: 'search', value: q || null, placeholder: 'Buscar libros, apuntes, ropa…', 'aria-label': 'Buscar publicaciones', enterkeyhint: 'search' });
  const formBuscar = h('form', { class: 'buscador', role: 'search', onsubmit: (e) => { e.preventDefault(); ir(hashCatalogo({ q: buscador.value.trim() }, params)); } },
    icono('buscar', ''), buscador);
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrar por categoría' });
  const selectOrden = h('select', { class: 'orden', 'aria-label': 'Ordenar', onchange: () => ir(hashCatalogo({ orden: selectOrden.value }, params)) },
    Object.entries(ORDENES).map(([valor, texto]) => h('option', { value: valor, selected: valor === orden }, texto)));
  const resumen = h('span', { class: 'texto-suave' }, 'Cargando publicaciones…');
  const resultados = h('div', {}, esqueletoCatalogo());

  pintar(h('main', { class: 'contenido' },
    h('h1', { class: 'titulo-pagina' }, 'Catálogo'),
    formBuscar, chips,
    h('div', { class: 'fila-orden' }, resumen, selectOrden),
    resultados,
  ));

  try {
    const consulta = new URLSearchParams({ orden, pagina, limite: LIMITE });
    if (q) consulta.set('q', q);
    if (categoria) consulta.set('categoria', categoria);
    const [categorias, datos] = await Promise.all([obtenerCategorias(), api('GET', `/api/publicaciones?${consulta}`)]);
    if (!vigente()) return;

    const chip = (texto, slug) => h('button', {
      type: 'button', class: `chip${categoria === slug ? ' activo' : ''}`, 'aria-pressed': String(categoria === slug),
      onclick: () => ir(hashCatalogo({ categoria: slug }, params)),
    }, texto);
    chips.replaceChildren(chip('Todas', ''), ...categorias.map((c) => chip(c.nombre, c.slug)));

    const filtrando = Boolean(q || categoria);
    if (datos.total === 0) {
      selectOrden.hidden = !filtrando;
      resumen.textContent = '';
      if (filtrando) {
        resultados.replaceChildren(estadoVacio('buscar', q ? `Sin resultados para “${q}”` : 'Sin resultados en esta categoría',
          'Revisa la ortografía o prueba con otra palabra o con otra categoría.',
          h('button', { class: 'btn btn-secundario btn-auto', type: 'button', onclick: () => ir('#/catalogo') }, 'Borrar búsqueda')));
      } else {
        resultados.replaceChildren(estadoVacio('caja', 'Todavía no hay publicaciones',
          'Cuando los estudiantes publiquen sus artículos, los verás aquí. ¿Tienes algo que vender?',
          h('a', { class: 'btn btn-primario btn-auto', href: '#/vender' }, 'Publicar un artículo')));
      }
      return;
    }

    const plural = datos.total === 1 ? 'resultado' : 'resultados';
    resumen.textContent = q ? `${datos.total} ${plural} para “${q}”` : `${datos.total} ${plural} · ${ORDENES[orden].toLowerCase()}`;
    const totalPaginas = Math.ceil(datos.total / datos.limite);
    resultados.replaceChildren(
      h('div', { class: 'rejilla' }, datos.datos.map(tarjetaPublicacion)),
      totalPaginas > 1 ? h('nav', { class: 'paginacion', 'aria-label': 'Páginas' },
        h('button', { class: 'btn btn-secundario', type: 'button', disabled: datos.pagina <= 1, onclick: () => ir(hashCatalogo({ pagina: datos.pagina - 1 }, params)) }, '← Anterior'),
        h('span', { class: 'texto-suave' }, `Página ${datos.pagina} de ${totalPaginas}`),
        h('button', { class: 'btn btn-secundario', type: 'button', disabled: datos.pagina >= totalPaginas, onclick: () => ir(hashCatalogo({ pagina: datos.pagina + 1 }, params)) }, 'Siguiente →'),
      ) : null,
    );
  } catch (err) {
    if (!vigente() || err.estado === 401) return;
    resumen.textContent = '';
    resultados.replaceChildren(aviso('error', err.message));
  }
}

// ---------- Detalle ----------
async function vistaDetalle(id, pintar, vigente) {
  pintar(encabezado('', { atras: '#/catalogo' }), h('p', { class: 'cargando' }, 'Cargando publicación…'));
  let p;
  try {
    p = await api('GET', `/api/publicaciones/${encodeURIComponent(id)}`);
  } catch (err) {
    if (!vigente() || err.estado === 401) return;
    return pintar(encabezado('', { atras: '#/catalogo' }), h('main', { class: 'contenido' },
      err.codigo === 'publicacion_no_encontrada'
        ? estadoVacio('caja', 'Esta publicación no existe', 'Puede que la hayan eliminado.', h('a', { class: 'btn btn-primario btn-auto', href: '#/catalogo' }, 'Volver al catálogo'))
        : aviso('error', err.message)));
  }
  if (!vigente()) return;

  const esMia = sesion.usuario && p.vendedor.id === sesion.usuario.id;
  const vendida = p.estado === 'vendida';
  const disponible = p.estado === 'activa';
  const zonaAviso = h('div', {}, tomarAvisoPendiente());

  // Galería
  let indice = 0;
  const total = Math.max(p.fotos.length, 1);
  const galeria = h('div', { class: 'galeria' });
  function pintarGaleria() {
    const extra = [
      vendida ? h('span', { class: 'etiqueta-vendida' }, 'Vendida') : null,
      total > 1 ? h('span', { class: 'contador-fotos' }, `${indice + 1} / ${total}`) : null,
    ];
    const foto = marcadorFoto(`${p.id}-${indice}`, extra);
    foto.setAttribute('role', 'img');
    foto.setAttribute('aria-label', `Foto ${indice + 1} de ${total}: ${p.fotos[indice] || 'sin nombre'}`);
    galeria.replaceChildren(foto,
      total > 1 ? h('button', { class: 'flecha-galeria izq', type: 'button', 'aria-label': 'Foto anterior', onclick: () => { indice = (indice - 1 + total) % total; pintarGaleria(); } }, '‹') : null,
      total > 1 ? h('button', { class: 'flecha-galeria der', type: 'button', 'aria-label': 'Foto siguiente', onclick: () => { indice = (indice + 1) % total; pintarGaleria(); } }, '›') : null,
      total > 1 ? h('div', { class: 'puntos', 'aria-hidden': 'true' }, Array.from({ length: total }, (_, i) => h('span', { class: i === indice ? 'activo' : null }))) : null,
    );
  }
  pintarGaleria();

  const avisoEstado = vendida
    ? aviso('ambar', esMia ? 'Marcaste esta publicación como vendida. Ya no aparece en el catálogo.' : 'Esta publicación ya fue marcada como vendida.')
    : (!disponible ? aviso('ambar', 'Esta publicación no está disponible por ahora.') : null);

  const fechaTexto = vendida && p.vendida_en ? `Vendida ${haceCuanto(p.vendida_en)}` : `Publicado ${haceCuanto(p.publicada_en)}`;

  // Acciones al pie
  let pie;
  if (esMia) {
    const botonVendida = h('button', { class: 'btn btn-primario', type: 'button' }, 'Marcar como vendida');
    const errorVendida = h('div');
    botonVendida.addEventListener('click', async () => {
      botonVendida.disabled = true;
      botonVendida.textContent = 'Guardando…';
      try {
        await api('PATCH', `/api/publicaciones/${encodeURIComponent(p.id)}/estado`, { estado: 'vendida' });
        avisoPendiente = { tipo: 'exito', texto: 'Listo: tu publicación quedó marcada como vendida.' };
        render();
      } catch (err) {
        if (err.estado === 401) return;
        errorVendida.replaceChildren(aviso('error', err.message));
        botonVendida.disabled = false;
        botonVendida.textContent = 'Marcar como vendida';
      }
    });
    pie = h('div', { class: 'caja-dueno' },
      h('h3', {}, 'Es tu publicación'),
      vendida
        ? h('p', { class: 'texto-suave' }, 'Ya está marcada como vendida.')
        : [h('p', { class: 'texto-suave' }, '¿Ya la vendiste? Márcala para que deje de aparecer en el catálogo.'), errorVendida, botonVendida],
    );
  } else if (disponible) {
    pie = h('div', { class: 'acciones-pie' },
      h('button', { class: 'btn btn-primario', type: 'button', onclick: () => abrirContacto(p) }, 'Contactar al vendedor'),
      h('p', { class: 'nota-pie' }, 'El pago y la entrega los acuerdan entre ustedes.'));
  } else {
    pie = h('div', { class: 'acciones-pie' },
      h('button', { class: 'btn', type: 'button', disabled: true }, 'No disponible'),
      h('a', { class: 'btn btn-texto', href: '#/catalogo' }, 'Ver otras publicaciones'));
  }

  const bandera = esMia ? null : h('a', { class: 'icono-btn', href: `#/publicacion/${encodeURIComponent(p.id)}/reportar`, 'aria-label': 'Reportar publicación', title: 'Reportar publicación' }, icono('bandera', ''));

  pintar(
    encabezado('', { atras: '#/catalogo', derecha: bandera }),
    h('main', { class: 'detalle' },
      galeria,
      h('div', { class: 'contenido' },
        zonaAviso, avisoEstado,
        h('h2', {}, p.titulo),
        h('div', { class: `precio-grande${vendida ? ' tachado' : ''}` }, precioTexto(p.precio), h('small', {}, p.moneda || 'MXN')),
        h('div', { class: 'meta' }, h('span', { class: 'pastilla' }, p.categoria.nombre), h('span', {}, fechaTexto)),
        p.descripcion ? h('p', { class: 'descripcion' }, p.descripcion) : null,
        h('div', { class: 'vendedor' },
          h('div', { class: 'avatar', 'aria-hidden': 'true' }, iniciales(p.vendedor.correo)),
          h('div', {}, h('strong', {}, p.vendedor.correo), h('span', { class: 'texto-suave' }, esMia ? 'Tú' : 'Vendedor')),
        ),
        pie,
      ),
    ),
  );
}

// Contacto externo (decisión D1). La API solo expone el correo del vendedor, así que el canal es el correo.
function abrirContacto(p) {
  const mensaje = `Hola, vi tu publicación “${p.titulo}” en el marketplace universitario. ¿Sigue disponible?`;
  const enlace = `mailto:${encodeURIComponent(p.vendedor.correo).replace('%40', '@')}?subject=${encodeURIComponent(`Marketplace: ${p.titulo}`)}&body=${encodeURIComponent(mensaje)}`;
  abrirCapa(h('div', { class: 'hoja', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'titulo-contacto' },
    h('h2', { id: 'titulo-contacto' }, 'Contactar al vendedor'),
    h('p', { class: 'texto-suave' }, 'Se abrirá tu app de correo con este mensaje listo para enviar:'),
    h('div', { class: 'mensaje-previo' }, mensaje),
    h('a', { class: 'btn btn-primario', href: enlace, onclick: () => setTimeout(cerrarCapa, 0) }, 'Enviar correo'),
    h('button', { class: 'btn btn-texto', type: 'button', onclick: cerrarCapa, style: 'color:var(--texto)' }, 'Cancelar'),
    h('p', { class: 'nota-pie' }, 'La conversación ocurre fuera de la app; aquí no se guardan tus mensajes.'),
  ));
}

// ---------- Reportar ----------
const MOTIVOS = [
  ['prohibido', 'Artículo prohibido'],
  ['engano', 'Engaño o estafa'],
  ['ofensivo', 'Contenido ofensivo'],
  ['spam', 'Spam'],
  ['otro', 'Otro'],
];

async function vistaReportar(id, pintar, vigente) {
  const volver = `#/publicacion/${encodeURIComponent(id)}`;
  pintar(encabezado('Reportar publicación', { atras: volver }), h('p', { class: 'cargando' }, 'Cargando…'));
  let p;
  try {
    p = await api('GET', `/api/publicaciones/${encodeURIComponent(id)}`);
  } catch (err) {
    if (!vigente() || err.estado === 401) return;
    return pintar(encabezado('Reportar publicación', { atras: '#/catalogo' }), h('main', { class: 'contenido' }, aviso('error', err.message)));
  }
  if (!vigente()) return;

  const detalle = h('textarea', { class: 'entrada', id: 'detalle', maxlength: '500', placeholder: 'Cuéntanos qué pasó' });
  const errMotivo = h('p', { class: 'error-campo', hidden: true });
  const zonaAviso = h('div');
  const boton = h('button', { class: 'btn btn-primario', type: 'submit' }, 'Enviar reporte');

  async function enviar(e) {
    e.preventDefault();
    zonaAviso.replaceChildren();
    const elegido = e.target.querySelector('input[name="motivo"]:checked');
    errMotivo.textContent = elegido ? '' : 'Elige un motivo.';
    errMotivo.hidden = Boolean(elegido);
    if (!elegido) return;
    boton.disabled = true;
    boton.textContent = 'Enviando…';
    try {
      const cuerpo = { publicacion_id: p.id, motivo: elegido.value };
      if (detalle.value.trim()) cuerpo.detalle = detalle.value.trim();
      await api('POST', '/api/reportes', cuerpo);
      ir('#/reporte-enviado');
    } catch (err) {
      if (err.estado === 401) return;
      zonaAviso.replaceChildren(aviso('error', err.message));
      boton.disabled = false;
      boton.textContent = 'Enviar reporte';
    }
  }

  pintar(
    encabezado('Reportar publicación', { atras: volver }),
    h('main', { class: 'contenido' },
      h('div', { class: 'resumen-pub' }, marcadorFoto(p.id),
        h('div', {}, h('strong', {}, p.titulo), h('div', { class: 'texto-suave' }, `${precioTexto(p.precio)} · ${p.vendedor.correo}`))),
      zonaAviso,
      h('form', { novalidate: true, onsubmit: enviar },
        h('fieldset', { style: 'border:0;padding:0;margin:0 0 18px' },
          h('legend', { class: 'etiqueta', style: 'font-weight:700' }, '¿Cuál es el motivo?'),
          MOTIVOS.map(([valor, texto]) => h('label', { class: 'opcion' }, h('input', { type: 'radio', name: 'motivo', value: valor }), texto)),
          errMotivo,
        ),
        h('div', { class: 'campo' }, h('label', { for: 'detalle', style: 'font-weight:700' }, 'Detalle (opcional)'), detalle),
        boton,
      ),
    ),
  );
}

function vistaReporteEnviado() {
  return h('main', { class: 'contenido centrado' },
    h('div', { class: 'circulo verde', html: ICONOS.check }),
    h('h2', { style: 'font-size:1.8rem;margin:18px 0 8px' }, 'Reporte enviado'),
    h('p', { class: 'texto-suave', style: 'margin:0 0 24px' }, 'Gracias por avisar. Un administrador revisará la publicación y tomará una decisión.'),
    h('a', { class: 'btn btn-primario', href: '#/catalogo' }, 'Volver al catálogo'),
  );
}

// ---------- Crear publicación ----------
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FOTO = 5 * 1024 * 1024;

async function vistaVender(pintar, vigente) {
  pintar(encabezado('Nueva publicación', { atras: '#/catalogo' }), h('p', { class: 'cargando' }, 'Cargando…'));
  let categorias;
  try {
    categorias = await obtenerCategorias();
  } catch (err) {
    if (!vigente()) return;
    return pintar(encabezado('Nueva publicación', { atras: '#/catalogo' }), h('main', { class: 'contenido' }, aviso('error', err.message)));
  }
  if (!vigente()) return;

  let fotos = []; // { archivo, url }
  const entradaArchivos = h('input', { type: 'file', id: 'fotos', accept: 'image/jpeg,image/png,image/webp', multiple: true, hidden: true });
  const miniaturas = h('div', { class: 'miniaturas' });
  const zonaFotos = h('label', { class: 'zona-fotos', for: 'fotos' },
    h('span', { class: 'mas', 'aria-hidden': 'true' }, '+'), h('strong', {}, 'Agregar fotos'),
    h('span', { class: 'ayuda' }, 'JPG, PNG o WebP · máx. 5 MB cada una'));
  const ayudaFotos = h('p', { class: 'ayuda' });
  const errFotos = h('p', { class: 'error-campo', hidden: true });

  const titulo = h('input', { class: 'entrada', id: 'titulo', maxlength: '100', placeholder: 'Ej. Calculadora científica' });
  const errTitulo = h('p', { class: 'error-campo', hidden: true });
  const categoria = h('select', { class: 'entrada', id: 'categoria' },
    h('option', { value: '' }, 'Elige una categoría'),
    categorias.map((c) => h('option', { value: c.id }, c.nombre)));
  const errCategoria = h('p', { class: 'error-campo', hidden: true });
  const precio = h('input', { class: 'entrada', id: 'precio', type: 'text', inputmode: 'decimal', placeholder: '0.00' });
  const ayudaPrecio = h('p', { class: 'ayuda' });
  const errPrecio = h('p', { class: 'error-campo', hidden: true });
  const descripcion = h('textarea', { class: 'entrada', id: 'descripcion', maxlength: '2000', placeholder: 'Estado, medidas, dónde puedes entregarlo…' });
  const contador = h('p', { class: 'contador' }, '0 / 2000');
  const errDescripcion = h('p', { class: 'error-campo', hidden: true });
  const zonaAviso = h('div');
  const boton = h('button', { class: 'btn btn-primario', type: 'submit' }, 'Publicar');

  descripcion.addEventListener('input', () => { contador.textContent = `${descripcion.value.length} / 2000`; });

  function categoriaElegida() { return categorias.find((c) => String(c.id) === categoria.value); }
  function actualizarAyudaPrecio() {
    const c = categoriaElegida();
    ayudaPrecio.textContent = c && c.admite_precio_cero ? 'En esta categoría puedes poner precio 0.' : 'El precio 0 solo se permite en “Regalo o intercambio”.';
  }
  categoria.addEventListener('change', actualizarAyudaPrecio);
  actualizarAyudaPrecio();

  function pintarFotos() {
    miniaturas.replaceChildren(...fotos.map((f, i) => h('div', { class: 'miniatura' },
      h('img', { src: f.url, alt: f.archivo.name }),
      h('button', { type: 'button', 'aria-label': `Quitar ${f.archivo.name}`, onclick: () => { URL.revokeObjectURL(f.url); fotos.splice(i, 1); pintarFotos(); } }, '×'))));
    miniaturas.hidden = fotos.length === 0;
    zonaFotos.hidden = fotos.length >= 5;
    ayudaFotos.textContent = fotos.length ? `${fotos.length} de 5 fotos.` : '';
  }
  pintarFotos();

  entradaArchivos.addEventListener('change', () => {
    const rechazadas = [];
    for (const archivo of entradaArchivos.files) {
      if (!TIPOS_FOTO.includes(archivo.type)) rechazadas.push(`${archivo.name}: formato no permitido`);
      else if (archivo.size > MAX_FOTO) rechazadas.push(`${archivo.name}: pesa más de 5 MB`);
      else if (fotos.length >= 5) rechazadas.push(`${archivo.name}: ya tienes 5 fotos`);
      else fotos.push({ archivo, url: URL.createObjectURL(archivo) });
    }
    entradaArchivos.value = '';
    pintarFotos();
    zonaFotos.classList.toggle('invalida', rechazadas.length > 0);
    errFotos.textContent = rechazadas.join('. ');
    errFotos.hidden = rechazadas.length === 0;
  });

  function validar() {
    const errores = {};
    if (fotos.length < 1) errores.fotos = 'Agrega al menos una foto.';
    else if (fotos.length > 5) errores.fotos = 'Máximo 5 fotos.';
    const t = titulo.value.trim();
    if (t.length < 5) errores.titulo = 'El título debe tener al menos 5 caracteres.';
    else if (t.length > 100) errores.titulo = 'El título puede tener hasta 100 caracteres.';
    const c = categoriaElegida();
    if (!c) errores.categoria_id = 'Elige una categoría.';
    const textoPrecio = precio.value.trim().replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(textoPrecio)) errores.precio = 'Escribe un precio válido, de 0 en adelante y con máximo 2 decimales.';
    else if (Number(textoPrecio) === 0 && c && !c.admite_precio_cero) errores.precio = 'Esta categoría no admite precio 0.';
    if (descripcion.value.length > 2000) errores.descripcion = 'Máximo 2000 caracteres.';
    return errores;
  }

  function mostrarErrores(errores) {
    zonaFotos.classList.toggle('invalida', Boolean(errores.fotos));
    errFotos.textContent = errores.fotos || '';
    errFotos.hidden = !errores.fotos;
    marcarCampo(titulo, errTitulo, errores.titulo);
    marcarCampo(categoria, errCategoria, errores.categoria_id);
    marcarCampo(precio, errPrecio, errores.precio);
    marcarCampo(descripcion, errDescripcion, errores.descripcion);
    const n = Object.keys(errores).length;
    zonaAviso.replaceChildren(n ? aviso('error', `Corrige ${n} ${n === 1 ? 'campo' : 'campos'} para publicar.`) : '');
    if (n) window.scrollTo(0, 0);
  }

  async function enviar(e) {
    e.preventDefault();
    const errores = validar();
    mostrarErrores(errores);
    if (Object.keys(errores).length) return;

    boton.disabled = true;
    boton.textContent = 'Publicando…';
    try {
      const cuerpo = {
        titulo: titulo.value.trim(),
        descripcion: descripcion.value,
        precio: Number(precio.value.trim().replace(',', '.')),
        categoria_id: Number(categoria.value),
        // La subida real de fotos está pendiente (contrato, sección 6): se envía solo el nombre de cada archivo.
        fotos: fotos.map((f) => f.archivo.name),
      };
      const creada = await api('POST', '/api/publicaciones', cuerpo);
      fotos.forEach((f) => URL.revokeObjectURL(f.url));
      ir(`#/publicada/${encodeURIComponent(creada.id)}`);
    } catch (err) {
      if (err.estado === 401) return;
      if (err.codigo === 'datos_invalidos') mostrarErrores(erroresPorCampo(err));
      else if (err.codigo === 'limite_publicaciones') zonaAviso.replaceChildren(aviso('error', 'Ya tienes 30 publicaciones activas. Marca alguna como vendida para publicar otra.'));
      else zonaAviso.replaceChildren(aviso('error', err.message));
      window.scrollTo(0, 0);
      boton.disabled = false;
      boton.textContent = 'Publicar';
    }
  }

  pintar(
    encabezado('Nueva publicación', { atras: '#/catalogo' }),
    h('main', { class: 'contenido' },
      zonaAviso,
      h('form', { novalidate: true, onsubmit: enviar },
        h('div', { class: 'campo' },
          h('span', { class: 'etiqueta' }, 'Fotos (de 1 a 5)'),
          miniaturas, zonaFotos, entradaArchivos, ayudaFotos, errFotos),
        h('div', { class: 'campo' }, h('label', { for: 'titulo' }, 'Título'), titulo, errTitulo),
        h('div', { class: 'campo' }, h('label', { for: 'categoria' }, 'Categoría'), categoria, errCategoria),
        h('div', { class: 'campo' }, h('label', { for: 'precio' }, 'Precio'), h('div', { class: 'precio-caja' }, precio), ayudaPrecio, errPrecio),
        h('div', { class: 'campo' }, h('label', { for: 'descripcion' }, 'Descripción (opcional)'), descripcion, contador, errDescripcion),
        boton,
      ),
    ),
  );
}

async function vistaPublicada(id, pintar, vigente) {
  pintar(h('p', { class: 'cargando' }, 'Cargando…'));
  let p;
  try {
    p = await api('GET', `/api/publicaciones/${encodeURIComponent(id)}`);
  } catch (err) {
    if (!vigente() || err.estado === 401) return;
    return pintar(h('main', { class: 'contenido' }, aviso('error', err.message)));
  }
  if (!vigente()) return;
  pintar(h('main', { class: 'contenido centrado' },
    h('div', { class: 'circulo verde', html: ICONOS.check }),
    h('h2', { style: 'font-size:1.8rem;margin:18px 0 8px' }, '¡Tu publicación está activa!'),
    h('p', { class: 'texto-suave', style: 'margin:0' }, 'Ya aparece en el catálogo para los demás estudiantes.'),
    h('div', { class: 'tarjeta-fila' }, marcadorFoto(p.id),
      h('div', { class: 'info' }, h('strong', {}, p.titulo), h('div', { class: 'tarjeta-precio' }, precioTexto(p.precio))),
      h('span', { class: 'pastilla activa' }, 'Activa')),
    h('a', { class: 'btn btn-primario', href: `#/publicacion/${encodeURIComponent(p.id)}` }, 'Ver publicación'),
    h('a', { class: 'btn btn-secundario', href: '#/catalogo' }, 'Ir al catálogo'),
    h('a', { class: 'btn btn-texto', href: '#/vender', onclick: (e) => { e.preventDefault(); ir('#/vender'); } }, 'Publicar otro artículo'),
  ));
}

render();
