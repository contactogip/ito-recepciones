/**
 * GIP · ITO Recepciones — servidor en Google Apps Script.
 *
 * Guarda proyectos, visitas, observaciones y fotos de los procesos de recepción
 * en una planilla de Google y en la unidad compartida de Drive «ITO Recepciones»,
 * y responde a la app publicada en https://ito.gip.cl. Instalación paso a paso: README.md.
 *
 * El proyecto de Apps Script tiene dos archivos: este (Código) y «Compartido» (compartido.js del repositorio).
 *
 *   1. Configuración del proyecto → Propiedades del script:
 *        CLIENT_ID     Client ID de Google (OAuth) de la app.
 *        ADMIN_EMAILS  correos de los primeros administradores generales, separados por coma.
 *        UNIDAD_ID     id de la unidad compartida «ITO Recepciones» (lo que va después de /folders/ en su dirección).
 *        APP_URL       (opcional) dirección de la app. Por defecto https://ito.gip.cl
 *   2. Ejecute setup() una vez. Crea la planilla, las carpetas, la Biblioteca GIP y los activadores.
 *   3. Ejecute pruebas() para comprobar que todo responde bien.
 *   4. Implementar → Nueva implementación → Aplicación web.
 *      Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.
 *   5. Copie la URL que termina en /exec y péguela en config.js.
 *
 * Perfiles:
 *   - Globales (hoja Usuarios): «admin» = administrador general GIP, «lectura» = ve todos los proyectos, «usuario».
 *   - Por proyecto (hoja Participantes): «admin» = administrador del proyecto, «ito» = ITO residente, «lectura».
 *
 * Los secretos y los ids viven solo aquí, en las Propiedades del script. Nunca en GitHub.
 */

const APP = 'GIP · ITO Recepciones';
const TZ = 'America/Santiago';
const DOMINIO = 'gip.cl';
const SESION_DIAS = 30;
const CACHE_SECS = 21600;            // 6 horas
const SESION_CACHE_SECS = 600;       // 10 minutos
const FALLOS_MAX = 60;               // intentos fallidos antes del bloqueo temporal
const FALLOS_SECS = 600;             // duración del bloqueo: 10 minutos
const RESPALDOS_MAX = 30;
const TEXTO_MAX = 4000;

const PERFILES = ['admin', 'lectura', 'usuario'];
const ROLES_PROYECTO = ['admin', 'ito', 'lectura'];
const ESTADOS_USUARIO = ['activo', 'inactivo', 'pendiente'];
const TIPOS_CATALOGO = ['partida', 'frase', 'tipologia', 'recepcion', 'plazo', 'niveles'];
const SEVERIDADES = ['Crítica', 'Mayor', 'Menor'];

/* Columnas de cada hoja. Se leen y escriben por el nombre del encabezado, no por la posición. */
const AUDITORIA = ['creado_por', 'creado_en', 'modificado_por', 'modificado_en', 'v'];
const TABLAS = {
  Usuarios:      { clave: 'correo', aud: true, cols: ['correo', 'nombre', 'cargo', 'perfil', 'estado', 'notas'] },
  Sesiones:      { clave: 'hash', cols: ['hash', 'correo', 'creada', 'vence', 'ultimo_uso', 'dispositivo', 'revocada'] },
  Proyectos:     { clave: 'id', aud: true, cols: ['id', 'codigo', 'nombre', 'tipo', 'niveles', 'mandante', 'contratista', 'direccion', 'comuna', 'inicio', 'termino', 'estado', 'carpeta_fotos', 'carpeta_informes', 'n_obs', 'n_inf', 'n_vis'] },
  Participantes: { clave: 'id', aud: true, cols: ['id', 'proyecto', 'correo', 'rol', 'estado'] },
  Recepciones:   { clave: 'id', aud: true, cols: ['id', 'proyecto', 'tipo', 'n_visita', 'fecha', 'ito', 'asistentes', 'estado', 'comentario', 'cerrada_por', 'cerrada_en'] },
  Ubicaciones:   { clave: 'id', aud: true, cols: ['id', 'proyecto', 'padre', 'nivel', 'nombre', 'tipologia', 'recintos', 'orden', 'activa'] },
  Observaciones: { clave: 'id', aud: true, cols: ['id', 'correlativo', 'proyecto', 'recepcion', 'ubicacion', 'recinto', 'ubicacion_txt', 'referencia', 'partida', 'descripcion', 'severidad', 'empresa', 'plazo', 'lat', 'lng', 'estado', 'veces_reobservada', 'informada_por', 'informada_en', 'cerrada_por', 'cerrada_en', 'recepcion_verif', 'ultimo_comentario', 'motivo_anulacion', 'capturada_en'] },
  Fotos:         { clave: 'id', aud: true, cols: ['id', 'proyecto', 'observacion', 'tipo', 'orden', 'archivo', 'archivo_informe', 'miniatura', 'ancho', 'alto', 'bytes', 'estado', 'capturada_en'] },
  Catalogos:     { clave: 'id', aud: true, cols: ['id', 'ambito', 'tipo', 'nombre', 'partida', 'valor', 'orden', 'activo'] },
  Empresas:      { clave: 'id', aud: true, cols: ['id', 'proyecto', 'nombre', 'rut', 'contacto', 'correo', 'partidas', 'activa'] },
  Revisiones:    { clave: 'id', aud: true, cols: ['id', 'proyecto', 'recepcion', 'ubicacion', 'estado', 'comentario'] },
  Informes:      { clave: 'id', aud: true, cols: ['id', 'correlativo', 'proyecto', 'recepcion', 'alcance', 'empresa', 'estado', 'progreso', 'pdf', 'xlsx', 'enviado_a', 'enviado_en', 'detalle'] },
  Registro:      { cols: ['cuando', 'correo', 'accion', 'entidad', 'id', 'detalle'] },
  Resumen:       { cols: ['proyecto', 'estado', 'partida', 'severidad', 'cantidad'] },
  Respaldos:     { clave: 'archivo', cols: ['cuando', 'archivo', 'nombre', 'motivo', 'por'] }
};
const NUMERICAS = { v: 1, orden: 1, nivel: 1, n_obs: 1, n_inf: 1, n_vis: 1, n_visita: 1, veces_reobservada: 1, ancho: 1, alto: 1, bytes: 1, progreso: 1, cantidad: 1, lat: 1, lng: 1 };
const PEQUENAS = { Usuarios: 1, Proyectos: 1, Participantes: 1, Empresas: 1 };          // se guardan enteras en la caché
const SINCRONIZA = ['Usuarios', 'Proyectos', 'Participantes', 'Catalogos', 'Empresas', 'Ubicaciones', 'Recepciones', 'Observaciones', 'Fotos', 'Revisiones', 'Informes'];
const RESTAURABLES = ['Usuarios', 'Proyectos', 'Participantes', 'Recepciones', 'Ubicaciones', 'Observaciones', 'Fotos', 'Revisiones', 'Catalogos', 'Empresas', 'Informes'];

/* ================================================================ instalación */

/** Ejecútela una vez desde el editor. Se puede volver a ejecutar: no borra datos y repara lo que falte. */
function setup() {
  if (typeof BIBLIOTECA === 'undefined') throw new Error('Falta el archivo «Compartido» en el proyecto de Apps Script. Créelo y pegue ahí compartido.js.');
  const pr = PropertiesService.getScriptProperties().getProperties();
  const avisos = [];
  if (!pr.CLIENT_ID) avisos.push('Falta la propiedad CLIENT_ID: nadie podrá ingresar hasta que la agregue.');
  if (!pr.ADMIN_EMAILS) avisos.push('Falta la propiedad ADMIN_EMAILS: agregue al menos un correo de administrador general.');

  const raiz = carpetaRaiz(pr.UNIDAD_ID, avisos);
  const fotos = subcarpeta(raiz, 'Fotos');
  const informes = subcarpeta(raiz, 'Informes');
  const respaldos = subcarpeta(raiz, 'Respaldos');

  let ss = null;
  if (pr.SPREADSHEET_ID) { try { ss = SpreadsheetApp.openById(pr.SPREADSHEET_ID); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('ITO Recepciones · Datos');
    DriveApp.getFileById(ss.getId()).moveTo(raiz);
  }
  ss.setSpreadsheetTimeZone(TZ);
  prepararHojas(ss);

  const nuevas = {
    SPREADSHEET_ID: ss.getId(),
    CARPETA_RAIZ: raiz.getId(),
    CARPETA_FOTOS: fotos.getId(),
    CARPETA_INFORMES: informes.getId(),
    CARPETA_RESPALDOS: respaldos.getId()
  };
  if (!pr.V) nuevas.V = '0';
  if (!pr.EPOCA) nuevas.EPOCA = Utilities.getUuid().slice(0, 8);
  if (!pr.REV) nuevas.REV = '0';
  PropertiesService.getScriptProperties().setProperties(nuevas);
  LIBRO = ss;

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    CTX = contexto();
    sembrarBiblioteca();
    adminsIniciales().forEach(function (c) {
      if (!usuario(c)) guardarFilas('Usuarios', [{ correo: c, nombre: '', cargo: 'Administración', perfil: 'admin', estado: 'activo' }], 'setup');
    });
    registrar('setup', 'instalación', '', '', 'Planilla, carpetas y Biblioteca GIP listas.');
    terminar();
  } finally { lock.releaseLock(); }
  instalarActivadores();

  Logger.log('Planilla: ' + ss.getUrl());
  Logger.log('Carpeta raíz: ' + raiz.getUrl());
  avisos.forEach(function (a) { Logger.log('ATENCIÓN: ' + a); });
  return ss.getUrl();
}

function carpetaRaiz(id, avisos) {
  if (id) {
    try { return DriveApp.getFolderById(id); }
    catch (e) { throw new Error('No pude abrir la unidad compartida con UNIDAD_ID = ' + id + '. Revise el id y que esta cuenta sea administradora de la unidad.'); }
  }
  avisos.push('Falta UNIDAD_ID: los datos quedaron en la carpeta «ITO Recepciones» de Mi unidad. Para usar la unidad compartida, agregue UNIDAD_ID y vuelva a ejecutar setup() antes de cargar datos.');
  const it = DriveApp.getRootFolder().getFoldersByName('ITO Recepciones');
  return it.hasNext() ? it.next() : DriveApp.getRootFolder().createFolder('ITO Recepciones');
}

function subcarpeta(padre, nombre) {
  const it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}

/** Crea las hojas que falten y agrega las columnas que falten al final, sin tocar lo que ya hay. */
function prepararHojas(ss) {
  Object.keys(TABLAS).forEach(function (n) {
    const cols = columnas(n);
    let sh = ss.getSheetByName(n);
    if (!sh) sh = ss.insertSheet(n);
    const w = Math.max(1, sh.getLastColumn());
    const enc = sh.getRange(1, 1, 1, w).getValues()[0].map(String);
    const faltan = cols.filter(function (c) { return enc.indexOf(c) < 0; });
    if (sh.getLastColumn() === 0) {
      asegurar(sh, 1, cols.length);
      sh.getRange(1, 1, 1, cols.length).setValues([cols]);
    } else if (faltan.length) {
      asegurar(sh, 1, sh.getLastColumn() + faltan.length);
      sh.getRange(1, sh.getLastColumn() + 1, 1, faltan.length).setValues([faltan]);
    }
    sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold').setBackground('#E6E6E6');
    sh.setFrozenRows(1);
    if (n === 'Registro') sh.getRange('A:A').setNumberFormat('dd-mm-yyyy hh:mm:ss');
  });
  ss.getSheets().forEach(function (sh) {
    if (!TABLAS[sh.getName()] && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });
  ENC = {};
}

/** Activadores: respaldo diario a las 3 de la mañana y tareas cada 10 minutos (hoja Resumen). */
function instalarActivadores() {
  const quiero = { respaldoDiario: 1, tareaPeriodica: 1 };
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (quiero[t.getHandlerFunction()]) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('respaldoDiario').timeBased().everyDays(1).atHour(3).inTimezone(TZ).create();
  ScriptApp.newTrigger('tareaPeriodica').timeBased().everyMinutes(10).create();
}

/** Copia la Biblioteca GIP inicial (compartido.js) a la hoja Catalogos, solo si aún no existe. */
function sembrarBiblioteca() {
  if (leerTabla('Catalogos').some(function (x) { return !esIdProyecto(x.ambito); })) return;
  guardarFilas('Catalogos', filasBiblioteca(function () { return Utilities.getUuid(); }), 'setup');
}

/* ================================================================ web */

/** Solo confirma que el servidor está activo. Los datos se piden siempre por POST y con sesión. */
function doGet() {
  return json({ ok: true, app: APP, msg: 'Servidor activo. Para ingresar, use la app.' });
}

/** La app envía el cuerpo como texto plano (sin Content-Type) para evitar la consulta previa de CORS. */
function doPost(e) {
  let p;
  try { p = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json({ ok: false, msg: 'Solicitud no válida.' }); }
  return json(atender(p));
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Atiende una solicitud: valida la sesión antes del candado y escribe con el candado tomado. */
function atender(p) {
  const a = ACCIONES[p && p.action];
  if (!a) return { ok: false, msg: 'Acción desconocida.' };
  CTX = contexto();
  let u = null;
  try {
    if (!a.publica) {
      u = usuarioDeToken(p.token);
      if (a.rol === 'admin' && u.perfil !== 'admin') fallar('Esta acción es solo para el administrador general.', { kind: 'permiso' });
    }
  } catch (err) { volcarRegistro(); return error(err); }
  let lock = null;
  if (a.escribe) {
    lock = LockService.getScriptLock();
    try { lock.waitLock(20000); }
    catch (err) { return { ok: false, kind: 'busy', msg: 'El servidor está ocupado. Se reintentará en unos segundos.' }; }
  }
  try {
    return a.fn(p, u);
  } catch (err) {
    return error(err);
  } finally {
    try { terminar(); } finally { if (lock) lock.releaseLock(); }
  }
}

function fallar(msg, extra) { const e = new Error(msg); e.usuario = true; e.extra = extra; throw e; }
function error(err) { return Object.assign({ ok: false, msg: amable(err) }, (err && err.extra) || {}); }
function amable(err) { return err && err.usuario ? err.message : 'Error del servidor: ' + (err && err.message ? err.message : err); }

/* ---------- permisos por proyecto ---------- */

function participantes() { return tablaPequena('Participantes'); }

/** Perfil de la persona en un proyecto: «admin», «ito», «lectura» o null si no participa. */
function rolEn(u, proyectoId) {
  if (u.perfil === 'admin') return 'admin';
  const p = participantes().filter(function (x) { return x.proyecto === proyectoId && x.correo === u.correo && x.estado === 'activo'; })[0];
  if (p) return p.rol;
  return u.perfil === 'lectura' ? 'lectura' : null;
}
function exigirRol(u, proyectoId, roles) {
  const r = rolEn(u, proyectoId);
  if (roles.indexOf(r) < 0) {
    fallar(r ? 'Su perfil en este proyecto no permite esta acción.' : 'No participa en este proyecto.', { kind: 'permiso' });
  }
  return r;
}
function proyectoExistente(id) {
  const pr = buscar('Proyectos', String(id || ''));
  if (!pr) fallar('El proyecto no existe.');
  return pr;
}
function esIdProyecto(ambito) { return !!ambito && ambito !== 'gip' && String(ambito).indexOf('tipo:') !== 0; }
function nivelesDe(pr) { return String(pr.niveles || '').split('|').filter(Boolean); }

/* ================================================================ acciones */

const ACCIONES = {
  login:                { publica: true, escribe: true, fn: accLogin },
  solicitar_acceso:     { publica: true, escribe: true, fn: accSolicitarAcceso },
  salir:                { escribe: true, fn: accSalir },
  sync:                 { fn: accSync },
  proyecto_crear:       { rol: 'admin', escribe: true, fn: accProyectoCrear },
  proyecto_guardar:     { escribe: true, fn: accProyectoGuardar },
  participante_guardar: { escribe: true, fn: accParticipanteGuardar },
  usuario_guardar:      { rol: 'admin', escribe: true, fn: accUsuarioGuardar },
  sesiones:             { rol: 'admin', fn: accSesiones },
  sesiones_revocar:     { rol: 'admin', escribe: true, fn: accSesionesRevocar },
  catalogo_guardar:     { escribe: true, fn: accCatalogoGuardar },
  empresa_guardar:      { escribe: true, fn: accEmpresaGuardar },
  ubicaciones_cargar:   { escribe: true, fn: accUbicacionesCargar },
  ubicacion_guardar:    { escribe: true, fn: accUbicacionGuardar },
  visita_guardar:       { escribe: true, fn: accVisitaGuardar },
  obs_guardar:          { escribe: true, fn: accObsGuardar },
  obs_anular:           { escribe: true, fn: accObsAnular },
  obs_borrar:           { escribe: true, fn: accObsBorrar },
  visita_borrar:        { escribe: true, fn: accVisitaBorrar },
  revision_guardar:     { escribe: true, fn: accRevisionGuardar },
  foto_subir:           { fn: accFotoSubir },        // crea los archivos sin candado y toma el candado solo para anotar la fila
  foto_ver:             { fn: accFotoVer },
  respaldos:            { rol: 'admin', fn: accRespaldos },
  respaldar:            { rol: 'admin', escribe: true, fn: accRespaldar },
  restaurar:            { rol: 'admin', escribe: true, fn: accRestaurar }
};

/* ---------- acceso ---------- */

/** Entra con el token de Google y entrega un token de sesión propio de 30 días. */
function accLogin(p) {
  bloqueado();
  const g = verificarGoogle(p.id_token);
  let u = usuario(g.correo);
  if (!u && adminsIniciales().indexOf(g.correo) >= 0) {
    u = guardarFilas('Usuarios', [{ correo: g.correo, nombre: g.nombre, cargo: 'Administración', perfil: 'admin', estado: 'activo' }], g.correo)[0];
  }
  if (!u || u.estado !== 'activo') {
    registrar(g.correo, 'ingreso rechazado', 'Usuarios', g.correo, u ? 'Cuenta ' + u.estado : 'Sin alta');
    return {
      ok: false, kind: 'sin_acceso', correo: g.correo, nombre: g.nombre,
      pendiente: !!(u && u.estado === 'pendiente'),
      msg: u && u.estado === 'inactivo' ? 'Su cuenta está desactivada. Consulte al administrador.' : 'Su cuenta aún no tiene acceso. Solicítelo al administrador.'
    };
  }
  if (!u.nombre && g.nombre) u = guardarFilas('Usuarios', [{ correo: u.correo, nombre: g.nombre }], u.correo)[0];
  const s = crearSesion(u.correo, p.dispositivo);
  registrar(u.correo, 'ingreso', 'Sesiones', '', String(p.dispositivo || '').slice(0, 120));
  const out = { ok: true, token: s.token, vence: s.vence, yo: usuarioPublico(u, u) };
  if (u.perfil === 'admin') out.planilla = libro().getUrl();
  return out;
}

/** Una cuenta @gip.cl sin alta pide acceso: queda «pendiente» y se avisa a los administradores generales. */
function accSolicitarAcceso(p) {
  bloqueado();
  const g = verificarGoogle(p.id_token);
  const u = usuario(g.correo);
  if (u && u.estado === 'activo') return { ok: true, msg: 'Su cuenta ya tiene acceso. Vuelva a ingresar.' };
  if (cGet('SOL_' + g.correo)) return { ok: true, msg: 'Su solicitud ya fue enviada. El administrador le avisará.' };
  if (!u) guardarFilas('Usuarios', [{ correo: g.correo, nombre: g.nombre, cargo: '', perfil: 'usuario', estado: 'pendiente', notas: 'Solicitó acceso el ' + fechaCorta(new Date()) }], g.correo);
  cPut('SOL_' + g.correo, '1', 86400);
  registrar(g.correo, 'solicitud de acceso', 'Usuarios', g.correo, g.nombre);
  avisarAdmins('Solicitud de acceso · ' + APP,
    (g.nombre || g.correo) + ' (' + g.correo + ') pidió acceso a ' + APP + '.\n\n' +
    'Para darle acceso, agréguelo como participante en el proyecto que corresponda (Proyecto → Participantes), ' +
    'o actívelo en Ajustes → Personas.\n\n' + appUrl());
  return { ok: true, msg: 'Listo. Avisamos al administrador. Cuando le dé acceso, vuelva a ingresar.' };
}

function accSalir(p, u) {
  revocarSesiones(u.correo, u.hash);
  registrar(u.correo, 'salida', 'Sesiones', '', '');
  return { ok: true };
}

/** Verifica el token de Google: firma (vía tokeninfo), destinatario, emisor, vigencia, correo verificado y dominio gip.cl. */
function verificarGoogle(idToken) {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 4096) { contarFallo(); fallar('Falta el ingreso con Google.'); }
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) { contarFallo(); fallar('No se pudo verificar el ingreso con Google. Vuelva a intentar.'); }
  let t;
  try { t = JSON.parse(r.getContentText()); } catch (e) { fallar('Google respondió algo inesperado. Vuelva a intentar.'); }
  return validarGoogle(t, prop('CLIENT_ID'), Date.now());
}

/** Revisa los datos del token de Google. Separada para poder probarla en pruebas(). */
function validarGoogle(t, clientId, ahoraMs) {
  if (!clientId) fallar('Falta configurar CLIENT_ID en las Propiedades del script.');
  const iss = String(t && t.iss || '');
  const ok = t && t.aud === clientId && (iss === 'accounts.google.com' || iss === 'https://accounts.google.com') &&
    Number(t.exp) * 1000 > ahoraMs && String(t.email_verified) === 'true';
  if (!ok) { contarFallo(); fallar('El ingreso con Google no es válido o venció. Vuelva a intentar.'); }
  const correo = normCorreo(t.email);
  if (t.hd !== DOMINIO || !esCorreoGip(correo)) { contarFallo(); fallar('Solo se puede ingresar con una cuenta @' + DOMINIO + '.', { kind: 'dominio' }); }
  return { correo: correo, nombre: String(t.name || '').slice(0, 80) };
}

function crearSesion(correo, dispositivo) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const h = sha256(token), ahora = new Date(), vence = new Date(ahora.getTime() + SESION_DIAS * 86400000);
  guardarFilas('Sesiones', [{ hash: h, correo: correo, creada: iso(ahora), vence: iso(vence), ultimo_uso: iso(ahora), dispositivo: String(dispositivo || '').slice(0, 120), revocada: '' }], correo);
  return { token: token, vence: iso(vence) };
}

/** Devuelve el usuario dueño del token de sesión, o falla con kind «sesion» para que la app pida ingresar de nuevo. */
function usuarioDeToken(token) {
  if (!token || typeof token !== 'string' || token.length < 40 || token.length > 200) fallar('Debe ingresar con su cuenta @' + DOMINIO + '.', { kind: 'sesion' });
  const h = sha256(token), m = meta(), clave = 'S_' + m.rev + '_' + h;
  let s = null;
  const c = cGet(clave);
  if (c) { try { s = JSON.parse(c); } catch (e) { s = null; } }
  if (!s) {
    bloqueado();
    const f = buscar('Sesiones', h);
    if (!f || f.revocada) { contarFallo(); fallar('Su sesión se cerró. Vuelva a ingresar.', { kind: 'sesion' }); }
    s = { correo: f.correo, vence: Date.parse(f.vence) };
    cPut(clave, JSON.stringify(s), SESION_CACHE_SECS);
    marcarUso(h);
  }
  if (!(s.vence > Date.now())) fallar('Su sesión venció. Vuelva a ingresar.', { kind: 'sesion' });
  const u = usuario(s.correo);
  if (!u || u.estado !== 'activo') fallar('Su cuenta no está activa. Consulte al administrador.', { kind: 'sesion' });
  return Object.assign({}, u, { hash: h });
}

/** Anota el último uso de la sesión (cuando se vuelve a leer de la hoja, cada ~10 minutos de uso). */
function marcarUso(h) {
  try { actualizarCelda('Sesiones', h, 'ultimo_uso', iso(new Date())); } catch (e) { /* opcional */ }
}

/** Cierra las sesiones de una persona. soloHash: si viene, cierra solo esa. */
function revocarSesiones(correo, soloHash) {
  const ahora = iso(new Date()), cambios = [];
  leerTabla('Sesiones').forEach(function (s) {
    if (s.correo !== correo || s.revocada) return;
    if (soloHash && s.hash !== soloHash) return;
    cambios.push({ hash: s.hash, revocada: ahora });
  });
  if (cambios.length) { guardarFilas('Sesiones', cambios, correo); CTX.rev = true; }
  return cambios.length;
}

function contarFallo() { cPut('FALLOS', String(Number(cGet('FALLOS') || 0) + 1), FALLOS_SECS); }
function bloqueado() {
  if (Number(cGet('FALLOS') || 0) >= FALLOS_MAX) fallar('Hubo demasiados intentos fallidos. Espere 10 minutos y vuelva a intentar.', { kind: 'bloqueo' });
}

/* ---------- sincronización ---------- */

/**
 * Devuelve lo que cambió desde la versión «since», solo de los proyectos donde la persona participa.
 * Si no cambió nada responde { same: true } sin leer la planilla. La app manda también los proyectos que
 * ya conoce: si ahora ve uno nuevo (por ejemplo, porque la agregaron como participante), lo recibe completo.
 */
function accSync(p, u) {
  const m = meta();
  const reinicio = String(p.epoca || '') !== m.epoca;
  const since = reinicio ? 0 : Math.max(0, Number(p.since) || 0);
  if (!reinicio && since > 0 && since === m.v) return { ok: true, v: m.v, epoca: m.epoca, same: true };

  const proyectos = tablaPequena('Proyectos');
  const vis = proyectos.filter(function (x) { return rolEn(u, x.id); }).map(function (x) { return x.id; });
  const visSet = {}, nuevosSet = {};
  vis.forEach(function (id) { visSet[id] = 1; });
  const conocidos = since > 0 && Array.isArray(p.proyectos) ? p.proyectos.map(String) : [];
  const nuevos = since > 0 ? vis.filter(function (id) { return conocidos.indexOf(id) < 0; }) : [];
  nuevos.forEach(function (id) { nuevosSet[id] = 1; });
  const pasa = function (x, campo) { return x.v > since || !!nuevosSet[x[campo]]; };

  const tablas = {};
  SINCRONIZA.forEach(function (n) {
    /* Si a la planilla le falta una hoja nueva (se actualizó el código sin volver a ejecutar setup()), se omite. */
    if (!libro().getSheetByName(n)) return;
    let filas;
    if (n === 'Usuarios') {
      filas = tablaPequena(n).filter(function (x) { return x.v > since; }).map(function (x) { return usuarioPublico(x, u); }).filter(Boolean);
    } else if (n === 'Proyectos') {
      filas = proyectos.filter(function (x) { return visSet[x.id] && pasa(x, 'id'); });
    } else if (n === 'Catalogos') {
      /* La Biblioteca GIP solo la recibe el administrador general. */
      filas = filasDesde(n, nuevos.length ? 0 : since).filter(function (x) {
        return esIdProyecto(x.ambito) ? visSet[x.ambito] && pasa(x, 'ambito') : u.perfil === 'admin' && x.v > since;
      });
    } else {
      const base = PEQUENAS[n] ? tablaPequena(n) : filasDesde(n, nuevos.length ? 0 : since);
      filas = base.filter(function (x) { return visSet[x.proyecto] && pasa(x, 'proyecto'); });
    }
    if (filas.length) tablas[n] = filas.map(function (x) { return salida(n, x); });
  });
  return { ok: true, v: m.v, epoca: m.epoca, reinicio: reinicio, proyectos: vis, yo: usuarioPublico(usuario(u.correo), u), tablas: tablas, hora: iso(new Date()) };
}

/** Lo que cada persona ve de las demás. Solo el administrador general ve las cuentas pendientes y las notas. */
function usuarioPublico(x, quien) {
  if (!x) return null;
  if (quien.perfil === 'admin') return salida('Usuarios', x);
  if (x.estado === 'pendiente') return null;
  return { correo: x.correo, nombre: x.nombre, cargo: x.cargo, perfil: x.perfil, estado: x.estado, v: x.v };
}

/* ---------- proyectos ---------- */

/**
 * Crea un proyecto (solo el administrador general). Copia la Biblioteca GIP (base + tipo) al catálogo
 * del proyecto y nombra a su administrador. Si el mismo id llega dos veces, no lo duplica.
 */
function accProyectoCrear(p, u) {
  const x = p.proyecto || {}, id = String(x.id || '');
  if (!esId(id)) fallar('Falta el id del proyecto.');
  const ya = buscar('Proyectos', id);
  if (ya) return { ok: true, repetido: true, filas: { Proyectos: [salida('Proyectos', ya)] } };
  const codigo = normCodigo(x.codigo);
  if (!/^[A-Z0-9][A-Z0-9-]{1,13}$/.test(codigo)) fallar('El código debe tener de 2 a 14 letras, números o guiones. Por ejemplo: ED-VITA.');
  if (tablaPequena('Proyectos').some(function (y) { return y.codigo === codigo; })) fallar('Ya existe un proyecto con el código ' + codigo + '.');
  if (TIPOS_PROYECTO.indexOf(x.tipo) < 0) fallar('Elija el tipo de proyecto.');
  const nombre = txt(x.nombre, 120);
  if (!nombre) fallar('Falta el nombre del proyecto.');
  const lib = leerTabla('Catalogos').filter(function (c) { return c.ambito === 'gip' || c.ambito === 'tipo:' + x.tipo; });
  const nivLib = lib.filter(function (c) { return c.tipo === 'niveles' && c.activo !== 'no'; })[0];
  const niveles = validarNiveles(x.niveles || (nivLib ? nivLib.valor : BIBLIOTECA.tipos[x.tipo].niveles));
  const adm = p.admin || {}, correoAdm = normCorreo(adm.correo || u.correo);
  if (!esCorreoGip(correoAdm)) fallar('El administrador del proyecto debe tener correo @' + DOMINIO + '.');

  const fila = {
    id: id, codigo: codigo, nombre: nombre, tipo: x.tipo, niveles: niveles,
    mandante: txt(x.mandante, 120), contratista: txt(x.contratista, 120), direccion: txt(x.direccion, 160), comuna: txt(x.comuna, 60),
    inicio: fechaTexto(x.inicio), termino: fechaTexto(x.termino), estado: 'activo', n_obs: 0, n_inf: 0, n_vis: 0,
    carpeta_fotos: subcarpeta(DriveApp.getFolderById(prop('CARPETA_FOTOS')), codigo).getId(),
    carpeta_informes: subcarpeta(DriveApp.getFolderById(prop('CARPETA_INFORMES')), codigo).getId()
  };
  const out = { Proyectos: guardarFilas('Proyectos', [fila], u.correo) };
  out.Catalogos = guardarFilas('Catalogos', copiarCatalogo(lib, id, function () { return Utilities.getUuid(); }), u.correo);
  juntar(out, agregarParticipante(id, correoAdm, adm.nombre, 'admin', 'activo', u.correo));
  registrar(u.correo, 'proyecto creado', 'Proyectos', id, codigo + ' · ' + nombre + ' · ' + x.tipo + ' · administra ' + correoAdm);
  if (p.avisar && correoAdm !== u.correo) avisarAcceso(correoAdm, fila, 'admin', u);
  return { ok: true, filas: salidaTablas(out) };
}

/** El administrador del proyecto edita los datos principales. El código y el tipo no cambian. */
function accProyectoGuardar(p, u) {
  const x = p.proyecto || {}, pr = proyectoExistente(x.id);
  exigirRol(u, pr.id, ['admin']);
  const f = { id: pr.id };
  if (x.nombre !== undefined) { f.nombre = txt(x.nombre, 120); if (!f.nombre) fallar('Falta el nombre del proyecto.'); }
  ['mandante', 'contratista', 'comuna'].forEach(function (k) { if (x[k] !== undefined) f[k] = txt(x[k], 120); });
  if (x.direccion !== undefined) f.direccion = txt(x.direccion, 160);
  if (x.inicio !== undefined) f.inicio = fechaTexto(x.inicio);
  if (x.termino !== undefined) f.termino = fechaTexto(x.termino);
  if (x.estado !== undefined) f.estado = x.estado === 'cerrado' ? 'cerrado' : 'activo';
  if (x.niveles !== undefined) {
    f.niveles = validarNiveles(x.niveles);
    const antes = nivelesDe(pr).length, ahora = f.niveles.split('|').length;
    if (antes !== ahora && leerTabla('Ubicaciones').some(function (y) { return y.proyecto === pr.id; })) {
      fallar('No se puede cambiar la cantidad de niveles porque el proyecto ya tiene estructura cargada. Sí se pueden cambiar sus nombres.');
    }
  }
  const res = guardarFilas('Proyectos', [f], u.correo);
  registrar(u.correo, 'proyecto editado', 'Proyectos', pr.id, pr.codigo + (f.estado && f.estado !== pr.estado ? ' · ' + f.estado : ''));
  return { ok: true, filas: { Proyectos: res.map(function (r) { return salida('Proyectos', r); }) } };
}

/** Niveles del proyecto: de 2 a 4 nombres; el último es el de los recintos. */
function validarNiveles(v) {
  const l = (Array.isArray(v) ? v : String(v || '').split('|')).map(function (s) { return txt(s, 30).replace(/\|/g, ''); }).filter(Boolean);
  if (l.length < 2 || l.length > 4) fallar('La estructura debe tener entre 2 y 4 niveles (el último es el de los recintos).');
  return l.join('|');
}

/* ---------- participantes ---------- */

/** El administrador del proyecto da o quita acceso a una persona @gip.cl en su proyecto. */
function accParticipanteGuardar(p, u) {
  const x = p.participante || {}, pr = proyectoExistente(x.proyecto);
  exigirRol(u, pr.id, ['admin']);
  const correo = normCorreo(x.correo);
  if (!esCorreoGip(correo)) fallar('El correo debe terminar en @' + DOMINIO + '.');
  if (ROLES_PROYECTO.indexOf(x.rol) < 0) fallar('Elija el perfil en el proyecto.');
  const estado = x.estado === 'inactivo' ? 'inactivo' : 'activo';
  const prev = participantes().filter(function (y) { return y.proyecto === pr.id && y.correo === correo; })[0];
  if (prev && prev.rol === 'admin' && prev.estado === 'activo' && (x.rol !== 'admin' || estado !== 'activo') && u.perfil !== 'admin') {
    const otros = participantes().filter(function (y) { return y.proyecto === pr.id && y.rol === 'admin' && y.estado === 'activo' && y.correo !== correo; });
    if (!otros.length) fallar('El proyecto debe tener al menos un administrador. Nombre a otra persona antes de cambiar este perfil.');
  }
  const out = agregarParticipante(pr.id, correo, x.nombre, x.rol, estado, u.correo);
  const txtRol = { admin: 'administrador del proyecto', ito: 'ITO residente', lectura: 'lectura' }[x.rol];
  registrar(u.correo, estado === 'activo' ? (prev ? 'participante editado' : 'participante agregado') : 'participante quitado', 'Participantes', correo, pr.codigo + ' · ' + txtRol);
  if (p.avisar && estado === 'activo' && !(prev && prev.estado === 'activo')) avisarAcceso(correo, pr, x.rol, u);
  return { ok: true, filas: salidaTablas(out) };
}

/** Agrega o actualiza un participante. Si la persona no tiene cuenta en la app, se le crea (perfil «usuario»). */
function agregarParticipante(proyectoId, correo, nombre, rol, estado, quien) {
  const out = {};
  const usr = usuario(correo), nom = txt(nombre, 80);
  if (!usr) {
    out.Usuarios = guardarFilas('Usuarios', [{ correo: correo, nombre: nom, cargo: '', perfil: 'usuario', estado: 'activo', notas: '' }], quien);
  } else if (usr.estado === 'inactivo' && estado === 'activo') {
    fallar('La cuenta ' + correo + ' está desactivada. Pídale al administrador general que la active.');
  } else if (usr.estado === 'pendiente' && estado === 'activo') {
    out.Usuarios = guardarFilas('Usuarios', [{ correo: correo, estado: 'activo', nombre: usr.nombre || nom }], quien);
  } else if (!usr.nombre && nom) {
    out.Usuarios = guardarFilas('Usuarios', [{ correo: correo, nombre: nom }], quien);
  }
  const prev = participantes().filter(function (y) { return y.proyecto === proyectoId && y.correo === correo; })[0];
  out.Participantes = guardarFilas('Participantes', [{ id: prev ? prev.id : Utilities.getUuid(), proyecto: proyectoId, correo: correo, rol: rol, estado: estado }], quien);
  return out;
}

function avisarAcceso(correo, pr, rol, quien) {
  const txtRol = { admin: 'administrador del proyecto', ito: 'ITO residente', lectura: 'consulta (solo lectura)' }[rol];
  enviarAviso(correo, 'Acceso al proyecto ' + pr.codigo + ' · ' + APP,
    (quien.nombre || quien.correo) + ' le dio acceso al proyecto ' + pr.codigo + ' · ' + pr.nombre + ' como ' + txtRol + '.\n\n' +
    'Entre con su cuenta @' + DOMINIO + ' en ' + appUrl() + '\n\nEn el teléfono, puede instalar la app en la pantalla de inicio.');
}

/* ---------- personas (administrador general) ---------- */

function accUsuarioGuardar(p, u) {
  const x = p.usuario || {}, correo = normCorreo(x.correo);
  if (!esCorreoGip(correo)) fallar('El correo debe terminar en @' + DOMINIO + '.');
  const prev = usuario(correo);
  const perfil = PERFILES.indexOf(x.perfil) >= 0 ? x.perfil : (prev ? prev.perfil : 'usuario');
  const estado = ESTADOS_USUARIO.indexOf(x.estado) >= 0 ? x.estado : (prev ? prev.estado : 'activo');
  if (prev && prev.perfil === 'admin' && prev.estado === 'activo' && (perfil !== 'admin' || estado !== 'activo')) {
    const otros = usuarios().filter(function (y) { return y.perfil === 'admin' && y.estado === 'activo' && y.correo !== correo; });
    if (!otros.length) fallar('Debe quedar al menos un administrador general activo.');
  }
  const fila = { correo: correo, perfil: perfil, estado: estado };
  ['nombre', 'cargo', 'notas'].forEach(function (k) { if (x[k] !== undefined) fila[k] = txt(x[k], k === 'notas' ? 300 : 80); });
  const res = guardarFilas('Usuarios', [fila], u.correo);
  let cerradas = 0;
  if (estado !== 'activo') cerradas = revocarSesiones(correo);
  registrar(u.correo, prev ? 'persona editada' : 'persona creada', 'Usuarios', correo, 'Perfil ' + perfil + ' · ' + estado + (cerradas ? ' · ' + cerradas + ' sesión(es) cerrada(s)' : ''));
  return { ok: true, filas: { Usuarios: res.map(function (r) { return salida('Usuarios', r); }) } };
}

/** Sesiones abiertas de una persona (sin los hashes). */
function accSesiones(p) {
  const correo = normCorreo(p.correo), ahora = Date.now();
  const lista = leerTabla('Sesiones').filter(function (s) { return s.correo === correo && !s.revocada && Date.parse(s.vence) > ahora; })
    .map(function (s) { return { creada: s.creada, ultimo_uso: s.ultimo_uso, vence: s.vence, dispositivo: s.dispositivo }; });
  return { ok: true, sesiones: lista };
}

function accSesionesRevocar(p, u) {
  const correo = normCorreo(p.correo);
  const n = revocarSesiones(correo);
  registrar(u.correo, 'sesiones cerradas', 'Usuarios', correo, n + ' sesión(es)');
  return { ok: true, cerradas: n };
}

/* ---------- catálogos (Biblioteca GIP y catálogo de cada proyecto) ---------- */

/**
 * Guarda elementos de catálogo. Cada uno trae su ámbito: «gip» o «tipo:‹Tipo›» (Biblioteca GIP, solo el
 * administrador general) o el id de un proyecto (solo el administrador de ese proyecto).
 */
function accCatalogoGuardar(p, u) {
  const items = Array.isArray(p.items) ? p.items : [];
  if (!items.length || items.length > 500) fallar('Envíe entre 1 y 500 elementos del catálogo.');
  const actuales = {};
  leerTabla('Catalogos').forEach(function (c) { actuales[c.id] = c; });
  const enLote = {};
  items.forEach(function (x) { enLote[String(x.id || '')] = x; });
  const revisados = {};
  const filas = items.map(function (x) {
    if (!esId(String(x.id || ''))) fallar('Falta el id de un elemento del catálogo.');
    const prev = actuales[x.id];
    const ambito = prev ? prev.ambito : String(x.ambito || '');
    if (!revisados[ambito]) {
      if (esIdProyecto(ambito)) { proyectoExistente(ambito); exigirRol(u, ambito, ['admin']); }
      else if (ambito === 'gip' || (ambito.indexOf('tipo:') === 0 && TIPOS_PROYECTO.indexOf(ambito.slice(5)) >= 0)) {
        if (u.perfil !== 'admin') fallar('La Biblioteca GIP la edita solo el administrador general.', { kind: 'permiso' });
      } else fallar('Ámbito de catálogo desconocido: ' + ambito);
      revisados[ambito] = 1;
    }
    if (TIPOS_CATALOGO.indexOf(x.tipo) < 0) fallar('Clase de catálogo desconocida: ' + x.tipo);
    const f = { id: String(x.id), ambito: ambito, tipo: x.tipo, nombre: txt(x.nombre, 160), partida: String(x.partida || ''), valor: txt(x.valor, 2000), orden: Number(x.orden) || 0, activo: x.activo === 'no' ? 'no' : 'si' };
    if (!f.nombre) fallar('Hay un elemento del catálogo sin nombre.');
    if (f.tipo === 'plazo' && !(Number(f.valor) > 0)) fallar('El plazo de «' + f.nombre + '» debe ser un número de horas mayor que cero.');
    if (f.tipo === 'tipologia') f.valor = limpiarLista(f.valor);
    if (f.tipo === 'niveles') { if (ambito.indexOf('tipo:') !== 0) fallar('Los niveles se definen por tipo de proyecto.'); f.valor = validarNiveles(f.valor); }
    if (f.tipo === 'frase') {
      const pp = actuales[f.partida] || enLote[f.partida];
      if (!pp || (pp.ambito || ambito) !== ambito) fallar('La frase «' + f.nombre + '» debe pertenecer a una partida del mismo catálogo.');
    }
    return f;
  });
  const res = guardarFilas('Catalogos', filas, u.correo);
  registrar(u.correo, 'catálogo', 'Catalogos', filas[0].ambito, filas.length + ' elemento(s): ' + filas.slice(0, 5).map(function (f) { return f.tipo + ' «' + f.nombre + '»' + (f.activo === 'no' ? ' (quitado)' : ''); }).join(', '));
  return { ok: true, filas: { Catalogos: res.map(function (r) { return salida('Catalogos', r); }) } };
}

/* ---------- empresas ---------- */

function accEmpresaGuardar(p, u) {
  const x = p.empresa || {}, id = String(x.id || '');
  if (!esId(id)) fallar('Falta el id de la empresa.');
  const prev = buscar('Empresas', id);
  const pr = proyectoExistente(prev ? prev.proyecto : x.proyecto);
  exigirRol(u, pr.id, ['admin']);
  const correo = String(x.correo || '').trim().toLowerCase();
  if (correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) fallar('El correo de la empresa no es válido.');
  const f = { id: id, proyecto: pr.id, nombre: txt(x.nombre, 120), rut: txt(x.rut, 20), contacto: txt(x.contacto, 80), correo: correo, partidas: (Array.isArray(x.partidas) ? x.partidas : []).map(String).join(', '), activa: x.activa === 'no' ? 'no' : 'si' };
  if (!f.nombre) fallar('Falta el nombre de la empresa.');
  const res = guardarFilas('Empresas', [f], u.correo);
  registrar(u.correo, 'empresa', 'Empresas', id, pr.codigo + ' · ' + f.nombre + (f.activa === 'no' ? ' (quitada)' : ''));
  return { ok: true, filas: { Empresas: res.map(function (r) { return salida('Empresas', r); }) } };
}

/* ---------- estructura (ubicaciones) ---------- */

/**
 * Carga la lista de ubicaciones pegada por el administrador del proyecto (desde Excel o CSV).
 * Crea los niveles intermedios que falten. probar: true solo revisa y cuenta, sin guardar.
 * reemplazar: true desactiva lo que no viene en la lista y reordena según la lista.
 */
function accUbicacionesCargar(p, u) {
  const pr = proyectoExistente(p.proyecto);
  exigirRol(u, pr.id, ['admin']);
  const texto = String(p.texto || '');
  if (texto.length > 400000) fallar('La lista es demasiado larga. Cárguela en partes.');
  const arbol = nivelesDe(pr).slice(0, -1);
  const tips = leerTabla('Catalogos').filter(function (c) { return c.ambito === pr.id && c.tipo === 'tipologia' && c.activo !== 'no'; });
  const tipId = {};
  tips.forEach(function (t) { tipId[claveTexto(t.nombre)] = t.id; });
  const r = leerListaUbicaciones(texto, arbol, tips.map(function (t) { return t.nombre; }));

  const actuales = leerTabla('Ubicaciones').filter(function (x) { return x.proyecto === pr.id; });
  const porId = {};
  actuales.forEach(function (x) { porId[x.id] = x; });
  const rutaDe = function (x) { const out = []; let y = x, g = 0; while (y && g++ < 10) { out.unshift(y.nombre); y = porId[y.padre]; } return out; };
  const porClave = {};
  let maxOrden = 0;
  actuales.forEach(function (x) { porClave[claveRuta(rutaDe(x))] = x; maxOrden = Math.max(maxOrden, Number(x.orden) || 0); });

  const cambios = {}, tocados = {}, actualizadas = {};
  let orden = 0, nuevas = 0;
  const cambiar = function (nodo, datos) {
    const nuevo = !!nodo._nuevo;
    Object.keys(datos).forEach(function (k) {
      if (nuevo || String(nodo[k]) !== String(datos[k])) {
        cambios[nodo.id] = Object.assign(cambios[nodo.id] || { id: nodo.id }, (function () { const o = {}; o[k] = datos[k]; return o; })());
        nodo[k] = datos[k];
        if (!nuevo) actualizadas[nodo.id] = 1;
      }
    });
  };
  r.hojas.forEach(function (h) {
    let padre = '';
    for (let k = 0; k < h.ruta.length; k++) {
      const key = claveRuta(h.ruta.slice(0, k + 1));
      let nodo = porClave[key];
      if (!nodo) {
        nodo = { id: Utilities.getUuid(), proyecto: pr.id, padre: padre, nivel: k + 1, nombre: h.ruta[k], tipologia: '', recintos: '', orden: 0, activa: 'si', _nuevo: true };
        porClave[key] = nodo;
        cambios[nodo.id] = { id: nodo.id, proyecto: pr.id, padre: padre, nivel: k + 1, nombre: h.ruta[k], tipologia: '', recintos: '', orden: 0, activa: 'si' };
        nuevas++;
      }
      if (!tocados[nodo.id]) {
        tocados[nodo.id] = 1;
        cambiar(nodo, { activa: 'si', orden: p.reemplazar ? (orden += 10) : (nodo._nuevo ? (maxOrden += 10) : nodo.orden) });
      }
      if (k === h.ruta.length - 1) {
        if (h.tipologia) cambiar(nodo, { tipologia: tipId[claveTexto(h.tipologia)] });
        if (h.recintos) cambiar(nodo, { recintos: h.recintos });
      }
      padre = nodo.id;
    }
  });
  let desactivadas = 0;
  if (p.reemplazar) actuales.forEach(function (x) { if (!tocados[x.id] && x.activa === 'si') { cambiar(x, { activa: 'no' }); desactivadas++; } });
  const resumen = { nuevas: nuevas, actualizadas: Object.keys(actualizadas).length - desactivadas, desactivadas: desactivadas, errores: r.errores, avisos: r.avisos, total: r.hojas.length };
  if (p.probar) return Object.assign({ ok: true, prueba: true }, resumen);
  if (r.errores.length) fallar('La lista tiene errores. Corríjalos y vuelva a intentar: ' + r.errores.slice(0, 3).join(' '));
  const lista = Object.keys(cambios).map(function (id) { return cambios[id]; });
  const res = lista.length ? guardarFilas('Ubicaciones', lista, u.correo) : [];
  registrar(u.correo, 'estructura cargada', 'Proyectos', pr.id, pr.codigo + ' · ' + resumen.nuevas + ' nuevas, ' + resumen.actualizadas + ' actualizadas, ' + desactivadas + ' desactivadas');
  return Object.assign({ ok: true, filas: { Ubicaciones: res.map(function (x) { return salida('Ubicaciones', x); }) } }, resumen);
}

function accUbicacionGuardar(p, u) {
  const x = p.ubicacion || {}, id = String(x.id || '');
  const prev = buscar('Ubicaciones', id);
  if (!prev) fallar('La ubicación no existe.');
  const pr = proyectoExistente(prev.proyecto);
  exigirRol(u, pr.id, ['admin']);
  const f = { id: id };
  if (x.nombre !== undefined) {
    f.nombre = txt(x.nombre, 60);
    if (!f.nombre) fallar('Falta el nombre.');
    const choca = leerTabla('Ubicaciones').some(function (y) { return y.proyecto === pr.id && y.padre === prev.padre && y.id !== id && claveTexto(y.nombre) === claveTexto(f.nombre); });
    if (choca) fallar('Ya existe «' + f.nombre + '» en ese mismo nivel.');
  }
  if (x.tipologia !== undefined) {
    f.tipologia = String(x.tipologia || '');
    if (f.tipologia) {
      const t = buscar('Catalogos', f.tipologia);
      if (!t || t.ambito !== pr.id || t.tipo !== 'tipologia') fallar('La tipología no pertenece a este proyecto.');
    }
  }
  if (x.recintos !== undefined) f.recintos = limpiarLista(x.recintos);
  if (x.activa !== undefined) f.activa = x.activa === 'no' ? 'no' : 'si';
  const res = guardarFilas('Ubicaciones', [f], u.correo);
  registrar(u.correo, 'ubicación editada', 'Ubicaciones', id, pr.codigo + ' · ' + (f.nombre || prev.nombre));
  return { ok: true, filas: { Ubicaciones: res.map(function (r) { return salida('Ubicaciones', r); }) } };
}

/* ================================================================ visitas, observaciones y fotos (etapa 2) */

/*
 * Todo esto se puede registrar sin señal: el teléfono genera los ids (UUID) y envía después.
 * Por eso cada acción acepta reenvíos sin duplicar, y si llega algo cuya visita u observación
 * aún no está en el servidor responde kind «espera» para que el teléfono lo reintente más tarde.
 */

const FOTO_MAX = { grande: 3500000, informe: 1400000, mini: 500000 };   // largo máximo del texto base64

/** Lee la fila del proyecto desde la hoja (no desde la caché): se usa para los correlativos, con el candado tomado. */
function proyectoFresco(id) {
  delete MEMO.Proyectos;
  MEMO._sucia_Proyectos = true;
  return proyectoExistente(id);
}

/** Ubicaciones de un proyecto, por id (una lectura por solicitud). */
function ubicacionesProyecto(pid) {
  const k = '_ubic_' + pid;
  if (!MEMO[k]) {
    const m = {};
    leerTabla('Ubicaciones').forEach(function (x) { if (x.proyecto === pid) m[x.id] = x; });
    MEMO[k] = m;
  }
  return MEMO[k];
}
function textoDeUbicacion(pr, ubicId, recinto) {
  const m = ubicacionesProyecto(pr.id), ruta = [];
  let y = m[ubicId], g = 0;
  while (y && g++ < 10) { ruta.unshift(y); y = m[y.padre]; }
  return textoUbicacion(ruta, nivelesDe(pr), recinto);
}
function hoyTexto() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
/** Fecha y hora enviada por el teléfono; si no es válida, la de ahora. */
function fechaIso(s) { s = String(s || '').trim(); return s && !isNaN(Date.parse(s)) ? s.slice(0, 40) : iso(new Date()); }
function botar(archivo) { try { archivo.setTrashed(true); } catch (e) { /* se puede borrar a mano */ } }

/* ---------- visitas ---------- */

/**
 * Crea o edita una visita (hoja Recepciones). Al crearla, el servidor le asigna el n.º de visita del proyecto.
 * La crean el administrador del proyecto y las ITO residentes. La cierra la ITO a cargo o el administrador;
 * solo el administrador la reabre.
 */
function accVisitaGuardar(p, u) {
  const x = p.visita || {}, id = String(x.id || '');
  if (!esId(id)) fallar('Falta el id de la visita.');
  const prev = buscar('Recepciones', id);
  if (!prev && fueBorrado(id)) yaBorrado('esta visita');
  const pr = proyectoExistente(prev ? prev.proyecto : x.proyecto);
  const rol = exigirRol(u, pr.id, ['admin', 'ito']);
  const out = {};
  if (!prev) {
    if (pr.estado === 'cerrado') fallar('El proyecto ' + pr.codigo + ' está cerrado.');
    const tipo = txt(x.tipo, 80);
    if (!tipo) fallar('Elija el tipo de visita.');
    const n = (Number(proyectoFresco(pr.id).n_vis) || 0) + 1;
    juntar(out, { Proyectos: guardarFilas('Proyectos', [{ id: pr.id, n_vis: n }], u.correo) });
    const f = { id: id, proyecto: pr.id, tipo: tipo, n_visita: n, fecha: fechaTexto(x.fecha) || hoyTexto(), ito: u.correo, asistentes: txt(x.asistentes, 300), estado: 'abierta', comentario: txt(x.comentario, 1000), cerrada_por: '', cerrada_en: '' };
    if (x.estado === 'cerrada') { f.estado = 'cerrada'; f.cerrada_por = u.correo; f.cerrada_en = fechaIso(x.cerrada_en); }
    juntar(out, { Recepciones: guardarFilas('Recepciones', [f], u.correo) });
    registrar(u.correo, 'visita creada', 'Recepciones', id, pr.codigo + ' · visita ' + n + ' · ' + tipo + ' · ' + f.fecha);
    return { ok: true, filas: salidaTablas(out) };
  }
  const esDueno = prev.ito === u.correo, f = { id: id };
  ['tipo', 'asistentes', 'comentario', 'fecha'].forEach(function (k) {
    if (x[k] === undefined) return;
    const v = k === 'fecha' ? (fechaTexto(x.fecha) || prev.fecha) : txt(x[k], k === 'tipo' ? 80 : k === 'asistentes' ? 300 : 1000);
    if (k === 'tipo' && !v) return;
    if (String(v) !== String(prev[k])) f[k] = v;
  });
  if (Object.keys(f).length > 1 && rol !== 'admin' && !esDueno) fallar('Solo la ITO a cargo o el administrador del proyecto editan la visita.', { kind: 'permiso' });
  if (x.estado !== undefined && x.estado !== prev.estado) {
    if (x.estado === 'cerrada') {
      if (rol !== 'admin' && !esDueno) fallar('Solo la ITO a cargo o el administrador del proyecto cierran la visita.', { kind: 'permiso' });
      f.estado = 'cerrada'; f.cerrada_por = u.correo; f.cerrada_en = fechaIso(x.cerrada_en);
    } else if (x.estado === 'abierta') {
      if (rol !== 'admin') fallar('Solo el administrador del proyecto reabre una visita cerrada.', { kind: 'permiso' });
      f.estado = 'abierta'; f.cerrada_por = ''; f.cerrada_en = '';
    }
  }
  if (Object.keys(f).length === 1) return { ok: true, filas: { Recepciones: [salida('Recepciones', prev)] } };
  const res = guardarFilas('Recepciones', [f], u.correo);
  registrar(u.correo, f.estado === 'cerrada' ? 'visita cerrada' : f.estado === 'abierta' ? 'visita reabierta' : 'visita editada', 'Recepciones', id, pr.codigo + ' · visita ' + prev.n_visita);
  return { ok: true, filas: { Recepciones: res.map(function (r) { return salida('Recepciones', r); }) } };
}

/* ---------- observaciones ---------- */

/** Valida y completa los datos de una observación. */
function datosObservacion(x, pr) {
  const ub = String(x.ubicacion || '');
  if (!ubicacionesProyecto(pr.id)[ub]) fallar('La ubicación elegida no existe en el proyecto ' + pr.codigo + '. Elija otra.');
  const recinto = txt(x.recinto, 60).replace(/\|/g, '');
  const partida = txt(x.partida, 120);
  if (!partida) fallar('Elija la partida.');
  const descripcion = txt(x.descripcion, 1000);
  if (!descripcion) fallar('Falta la descripción de la observación.');
  let empresa = String(x.empresa || '');
  if (empresa) { const e = buscar('Empresas', empresa); if (!e || e.proyecto !== pr.id) empresa = ''; }
  const num = function (v) { const n = Number(v); return v === '' || v == null || !isFinite(n) ? '' : n; };
  return {
    ubicacion: ub, recinto: recinto, ubicacion_txt: textoDeUbicacion(pr, ub, recinto), referencia: txt(x.referencia, 120),
    partida: partida, descripcion: descripcion, severidad: SEVERIDADES.indexOf(x.severidad) >= 0 ? x.severidad : 'Menor',
    empresa: empresa, plazo: fechaTexto(x.plazo), lat: num(x.lat), lng: num(x.lng)
  };
}
function cambiaAlgo(prev, datos) { return Object.keys(datos).some(function (k) { return String(prev[k]) !== String(datos[k]); }); }

/**
 * Crea o edita observaciones (una o varias, hasta 25). Al crearlas, el servidor asigna el correlativo
 * OBS-‹código›-0001 con el candado tomado: dos ITO capturando a la vez nunca repiten un número.
 * x.nuevo = true: el teléfono aún no recibió el correlativo; si la observación ya había llegado, no se duplica.
 */
function accObsGuardar(p, u) {
  const lista = Array.isArray(p.obs) ? p.obs : (p.obs ? [p.obs] : []);
  if (!lista.length || lista.length > 25) fallar('Envíe entre 1 y 25 observaciones.');
  const out = {};
  lista.forEach(function (x) {
    const id = String(x.id || '');
    if (!esId(id)) fallar('Falta el id de la observación.');
    const prev = buscar('Observaciones', id);
    if (!prev && fueBorrado(id)) yaBorrado('esta observación');
    const pr = proyectoExistente(prev ? prev.proyecto : x.proyecto);
    const rol = exigirRol(u, pr.id, ['admin', 'ito']);
    const vis = buscar('Recepciones', String(prev ? prev.recepcion : (x.recepcion || '')));
    if (!vis && fueBorrado(prev ? prev.recepcion : x.recepcion)) yaBorrado('la visita de esta observación');
    if (!vis || vis.proyecto !== pr.id) fallar('La visita de esta observación aún no llega al servidor. Se reintentará.', { kind: 'espera' });
    if (prev && prev.estado === 'Anulada') fallar('La observación ' + prev.correlativo + ' está anulada.');
    const datos = datosObservacion(x, pr);
    if (!prev) {
      if (pr.estado === 'cerrado') fallar('El proyecto ' + pr.codigo + ' está cerrado.');
      /* Con la visita cerrada solo entra lo que se capturó antes del cierre (por ejemplo, sin señal). */
      if (vis.estado === 'cerrada' && !(Date.parse(x.capturada_en) <= Date.parse(vis.cerrada_en))) fallar('La visita ' + vis.n_visita + ' ya está cerrada. Pídale al administrador del proyecto que la reabra.');
      const n = (Number(proyectoFresco(pr.id).n_obs) || 0) + 1;
      juntar(out, { Proyectos: guardarFilas('Proyectos', [{ id: pr.id, n_obs: n }], u.correo) });
      const f = Object.assign({ id: id, correlativo: 'OBS-' + pr.codigo + '-' + String(n).padStart(4, '0'), proyecto: pr.id, recepcion: vis.id, estado: 'Abierta', veces_reobservada: 0, capturada_en: fechaIso(x.capturada_en) }, datos);
      juntar(out, { Observaciones: guardarFilas('Observaciones', [f], u.correo) });
      registrar(u.correo, 'observación creada', 'Observaciones', id, f.correlativo + ' · ' + f.ubicacion_txt + ' · ' + f.partida + ' · ' + f.severidad);
      return;
    }
    const puede = rol === 'admin' || (prev.creado_por === u.correo && vis.estado === 'abierta');
    if (!cambiaAlgo(prev, datos) || (x.nuevo && prev.creado_por === u.correo && !puede)) { juntar(out, { Observaciones: [prev] }); return; }
    if (!puede) fallar('Solo quien registró la observación (con la visita abierta) o el administrador del proyecto pueden editarla.', { kind: 'permiso' });
    juntar(out, { Observaciones: guardarFilas('Observaciones', [Object.assign({ id: id }, datos)], u.correo) });
    registrar(u.correo, 'observación editada', 'Observaciones', id, prev.correlativo + ' · ' + datos.ubicacion_txt + ' · ' + datos.severidad);
  });
  return { ok: true, filas: salidaTablas(out) };
}

/** Anula una observación (queda tachada, con su historia). El administrador siempre; la ITO, solo las suyas y con la visita abierta. */
function accObsAnular(p, u) {
  const prev = buscar('Observaciones', String(p.id || ''));
  if (!prev && fueBorrado(p.id)) yaBorrado('esta observación');
  if (!prev) fallar('La observación aún no llega al servidor. Se reintentará.', { kind: 'espera' });
  const pr = proyectoExistente(prev.proyecto);
  const rol = exigirRol(u, pr.id, ['admin', 'ito']);
  if (prev.estado === 'Anulada') return { ok: true, filas: { Observaciones: [salida('Observaciones', prev)] } };
  const motivo = txt(p.motivo, 300);
  if (!motivo) fallar('Escriba el motivo de la anulación.');
  const vis = buscar('Recepciones', prev.recepcion);
  if (rol !== 'admin' && !(prev.creado_por === u.correo && vis && vis.estado === 'abierta')) {
    fallar('La ITO solo anula sus propias observaciones mientras la visita sigue abierta. El administrador del proyecto puede anular siempre.', { kind: 'permiso' });
  }
  const res = guardarFilas('Observaciones', [{ id: prev.id, estado: 'Anulada', motivo_anulacion: motivo }], u.correo);
  registrar(u.correo, 'observación anulada', 'Observaciones', prev.id, prev.correlativo + ' · ' + motivo);
  return { ok: true, filas: { Observaciones: res.map(function (r) { return salida('Observaciones', r); }) } };
}

/* ---------- borrar sin dejar registro (solo el administrador del proyecto) ---------- */

/*
 * Anular deja la observación tachada, con su historia. Borrar la quita por completo (para pruebas y errores):
 * se quitan sus filas (y, si es una visita, sus observaciones y unidades revisadas), las fotos van a la papelera
 * de Drive y se quitan sus líneas del Registro. Si eran los últimos números del proyecto, quedan libres otra vez.
 * Al terminar cambia la época: cada teléfono vuelve a cargar los datos y lo borrado desaparece también de él.
 * Del borrado solo queda, por 60 días y sin ningún dato, el id interno: así un teléfono que tenía cambios
 * sin enviar de ese registro los descarta en vez de reintentarlos para siempre.
 */
const BORRADOS_DIAS = 60;

function borrados() {
  if (!MEMO._borrados) { try { MEMO._borrados = JSON.parse(prop('BORRADOS') || '{}') || {}; } catch (e) { MEMO._borrados = {}; } }
  return MEMO._borrados;
}
function fueBorrado(id) { return !!id && !!borrados()[String(id)]; }
function anotarBorrados(ids) {
  const b = borrados(), hoy = Math.floor(Date.now() / 864e5), out = {};
  /* Primero los recién borrados, después los anteriores de más nuevo a más viejo (una propiedad admite ~9 KB). */
  ids.forEach(function (id) { out[id] = hoy; });
  Object.keys(b).filter(function (k) { return !(k in out) && b[k] >= hoy - BORRADOS_DIAS; })
    .sort(function (x, y) { return b[y] - b[x]; })
    .forEach(function (k) { if (JSON.stringify(out).length < 8000) out[k] = b[k]; });
  MEMO._borrados = out;
  fijarProps({ BORRADOS: JSON.stringify(out) });
}
function yaBorrado(que) { fallar('El administrador del proyecto borró ' + que + '. Se quita de este teléfono.', { kind: 'borrado' }); }

/** Quita filas de una hoja: de abajo hacia arriba y por tramos seguidos. */
function quitarFilas(n, nums) {
  const fs = nums.filter(function (x, i, a) { return x > 1 && a.indexOf(x) === i; }).sort(function (a, b) { return b - a; });
  if (!fs.length) return;
  const sh = hoja(n);
  /* Una hoja no puede quedar sin filas bajo el encabezado inmovilizado. */
  if (sh.getMaxRows() <= sh.getLastRow()) sh.insertRowsAfter(sh.getMaxRows(), 1);
  let i = 0;
  while (i < fs.length) {
    let j = i;
    while (j + 1 < fs.length && fs[j + 1] === fs[j] - 1) j++;
    sh.deleteRows(fs[j], j - i + 1);
    i = j + 1;
  }
  despuesDeEscribir(n);
}

/** Quita del Registro las líneas de estos registros (columna id). */
function quitarDelRegistro(ids) {
  const set = {};
  ids.forEach(function (id) { if (id) set[id] = 1; });
  const sh = hoja('Registro'), last = sh.getLastRow();
  if (last < 2) return;
  const nums = [];
  sh.getRange(2, 5, last - 1, 1).getValues().forEach(function (r, i) { if (set[String(r[0])]) nums.push(i + 2); });
  quitarFilas('Registro', nums);
}

/** Borra observaciones (filas con _fila) y sus fotos. Devuelve los id quitados. */
function borrarObservaciones(obs) {
  if (!obs.length) return [];
  const set = {};
  obs.forEach(function (o) { set[o.id] = 1; });
  const fotos = leerTabla('Fotos').filter(function (f) { return set[f.observacion]; });
  fotos.forEach(function (f) {
    [f.archivo, f.archivo_informe, f.miniatura].forEach(function (a) { if (a) { try { botar(DriveApp.getFileById(a)); } catch (e) { /* ya no estaba */ } } });
    cDel('FM_' + f.id);
  });
  quitarFilas('Fotos', fotos.map(function (f) { return f._fila; }));
  quitarFilas('Observaciones', obs.map(function (o) { return o._fila; }));
  return obs.map(function (o) { return o.id; }).concat(fotos.map(function (f) { return f.id; }));
}

/** Si los últimos n.º de observación o de visita quedaron sin uso, se liberan. Nunca sube un contador. */
function liberarNumeros(pid, quien) {
  const pr = proyectoFresco(pid);
  let maxObs = 0, maxVis = 0;
  leerTabla('Observaciones').forEach(function (o) {
    const m = o.proyecto === pid && String(o.correlativo).match(/-(\d+)$/);
    if (m) maxObs = Math.max(maxObs, Number(m[1]));
  });
  leerTabla('Recepciones').forEach(function (v) { if (v.proyecto === pid) maxVis = Math.max(maxVis, Number(v.n_visita) || 0); });
  const f = { id: pid };
  if (maxObs < (Number(pr.n_obs) || 0)) f.n_obs = maxObs;
  if (maxVis < (Number(pr.n_vis) || 0)) f.n_vis = maxVis;
  if (Object.keys(f).length > 1) guardarFilas('Proyectos', [f], quien);
}

function cerrarBorrado(pid, u, ids, tumbas) {
  quitarDelRegistro(ids);
  anotarBorrados(tumbas);
  liberarNumeros(pid, u.correo);
  versionEscritura();
  CTX.epoca = true;       // todos los teléfonos recargan y lo borrado desaparece
}

/** Borra una observación con sus fotos, sin dejar registro. */
function accObsBorrar(p, u) {
  const id = String(p.id || '');
  const prev = buscar('Observaciones', id);
  if (!prev) { if (fueBorrado(id)) return { ok: true, ya: true }; fallar('La observación no está en el servidor.'); }
  if (rolEn(u, prev.proyecto) !== 'admin') fallar('Solo el administrador del proyecto borra observaciones. Puede anularla.', { kind: 'permiso' });
  const ids = borrarObservaciones([prev]);
  cerrarBorrado(prev.proyecto, u, ids, [prev.id]);
  return { ok: true, borrados: ids };
}

/** Borra una visita con todas sus observaciones, fotos y unidades revisadas, sin dejar registro. */
function accVisitaBorrar(p, u) {
  const id = String(p.id || '');
  const vis = buscar('Recepciones', id);
  if (!vis) { if (fueBorrado(id)) return { ok: true, ya: true }; fallar('La visita no está en el servidor.'); }
  if (rolEn(u, vis.proyecto) !== 'admin') fallar('Solo el administrador del proyecto borra visitas.', { kind: 'permiso' });
  const obs = leerTabla('Observaciones').filter(function (o) { return o.recepcion === id; });
  const revs = leerTabla('Revisiones').filter(function (r) { return r.recepcion === id; });
  const ids = borrarObservaciones(obs).concat(revs.map(function (r) { return r.id; }), [id]);
  quitarFilas('Revisiones', revs.map(function (r) { return r._fila; }));
  quitarFilas('Recepciones', [vis._fila]);
  cerrarBorrado(vis.proyecto, u, ids, [id].concat(obs.map(function (o) { return o.id; })));
  return { ok: true, borrados: ids, observaciones: obs.length };
}

/* ---------- unidades revisadas ---------- */

/**
 * Marca una unidad como revisada en una visita (aunque no tenga observaciones), o quita la marca.
 * Hay una sola fila por visita y unidad: si otro teléfono ya la marcó, se actualiza esa y se avisa con «reemplaza».
 */
function accRevisionGuardar(p, u) {
  const x = p.revision || {}, id = String(x.id || '');
  if (!esId(id)) fallar('Falta el id de la revisión.');
  const vis = buscar('Recepciones', String(x.recepcion || ''));
  if (!vis && fueBorrado(x.recepcion)) yaBorrado('la visita de esta unidad revisada');
  if (!vis) fallar('La visita aún no llega al servidor. Se reintentará.', { kind: 'espera' });
  const pr = proyectoExistente(vis.proyecto);
  const rol = exigirRol(u, pr.id, ['admin', 'ito']);
  if (vis.estado === 'cerrada' && rol !== 'admin') fallar('La visita ' + vis.n_visita + ' ya está cerrada.');
  const ub = ubicacionesProyecto(pr.id)[String(x.ubicacion || '')];
  if (!ub) fallar('La ubicación no existe en el proyecto ' + pr.codigo + '.');
  const prev = buscar('Revisiones', id) || leerTabla('Revisiones').filter(function (r) { return r.recepcion === vis.id && r.ubicacion === ub.id; })[0];
  const f = { id: prev ? prev.id : id, proyecto: pr.id, recepcion: vis.id, ubicacion: ub.id, estado: x.estado === 'anulada' ? 'anulada' : 'revisada', comentario: txt(x.comentario, 300) };
  const res = guardarFilas('Revisiones', [f], u.correo);
  registrar(u.correo, f.estado === 'revisada' ? 'unidad revisada' : 'unidad sin marca de revisada', 'Revisiones', f.id, pr.codigo + ' · visita ' + vis.n_visita + ' · ' + textoDeUbicacion(pr, ub.id, ''));
  return { ok: true, filas: { Revisiones: res.map(function (r) { return salida('Revisiones', r); }) }, reemplaza: f.id !== id ? id : '' };
}

/* ---------- fotos ---------- */

function carpetaFotos(pr) {
  if (pr.carpeta_fotos) { try { return DriveApp.getFolderById(pr.carpeta_fotos); } catch (e) { /* se vuelve a crear */ } }
  return subcarpeta(DriveApp.getFolderById(prop('CARPETA_FOTOS')), pr.codigo);
}

/**
 * Recibe una foto ya comprimida en el teléfono, en tres tamaños (base64): grande (1600 px), informe (800 px)
 * y miniatura (480 px). Los archivos se crean en Fotos/‹código›/ sin tomar el candado (es lo lento);
 * el candado se toma solo para anotar la fila. Si la misma foto llega dos veces, no se duplica.
 */
function accFotoSubir(p, u) {
  const x = p.foto || {}, id = String(x.id || '');
  if (!esId(id)) fallar('Falta el id de la foto.');
  const ya = buscar('Fotos', id);
  if (ya) return { ok: true, repetida: true, filas: { Fotos: [salida('Fotos', ya)] } };
  const ob = buscar('Observaciones', String(x.observacion || ''));
  if (!ob && fueBorrado(x.observacion)) yaBorrado('la observación de esta foto');
  if (!ob) fallar('La observación de esta foto aún no llega al servidor. Se reintentará.', { kind: 'espera' });
  const pr = proyectoExistente(ob.proyecto);
  exigirRol(u, pr.id, ['admin', 'ito']);
  const datos = {};
  ['grande', 'informe', 'mini'].forEach(function (k) {
    const s = String(p[k] || '');
    if (!s || s.length > FOTO_MAX[k] || !/^[A-Za-z0-9+\/]+=*$/.test(s)) fallar('La foto llegó dañada o es demasiado grande. Vuelva a tomarla.');
    datos[k] = s;
  });
  const tipo = x.tipo === 'levantamiento' ? 'levantamiento' : 'hallazgo';
  const orden = Math.max(1, Math.min(9, Math.round(Number(x.orden) || 1)));
  const carpeta = carpetaFotos(pr), nombre = (ob.correlativo || ob.id) + ' ' + (tipo === 'levantamiento' ? 'L' : 'H') + orden;
  const archivos = [];
  try {
    archivos.push(carpeta.createFile(Utilities.newBlob(Utilities.base64Decode(datos.grande), 'image/jpeg', nombre + '.jpg')));
    archivos.push(subcarpeta(carpeta, 'Informe').createFile(Utilities.newBlob(Utilities.base64Decode(datos.informe), 'image/jpeg', nombre + ' (informe).jpg')));
    archivos.push(subcarpeta(carpeta, 'Miniaturas').createFile(Utilities.newBlob(Utilities.base64Decode(datos.mini), 'image/jpeg', nombre + ' (mini).jpg')));
  } catch (e) {
    archivos.forEach(botar);
    throw e;
  }
  const lock = LockService.getScriptLock();
  try { lock.waitLock(20000); }
  catch (e) { archivos.forEach(botar); return { ok: false, kind: 'busy', msg: 'El servidor está ocupado. Se reintentará en unos segundos.' }; }
  try {
    const ya2 = buscar('Fotos', id);
    if (ya2) { archivos.forEach(botar); return { ok: true, repetida: true, filas: { Fotos: [salida('Fotos', ya2)] } }; }
    /* Mientras se creaban los archivos, el administrador pudo borrar la observación. */
    if (!buscar('Observaciones', ob.id)) { archivos.forEach(botar); return { ok: false, kind: 'borrado', msg: 'El administrador del proyecto borró la observación de esta foto. Se quita de este teléfono.' }; }
    const f = {
      id: id, proyecto: pr.id, observacion: ob.id, tipo: tipo, orden: orden,
      archivo: archivos[0].getId(), archivo_informe: archivos[1].getId(), miniatura: archivos[2].getId(),
      ancho: Number(x.ancho) || 0, alto: Number(x.alto) || 0, bytes: Number(x.bytes) || 0, estado: 'subida', capturada_en: fechaIso(x.capturada_en)
    };
    const res = guardarFilas('Fotos', [f], u.correo);
    if (datos.mini.length < 90000) cPut('FM_' + id, JSON.stringify({ p: pr.id, d: datos.mini }));
    registrar(u.correo, 'foto', 'Fotos', id, (ob.correlativo || ob.id) + ' · ' + tipo + ' ' + orden + ' · ' + Math.round((Number(x.bytes) || 0) / 1024) + ' KB');
    terminar();   // publica la versión antes de soltar el candado
    return { ok: true, filas: { Fotos: res.map(function (r) { return salida('Fotos', r); }) } };
  } finally {
    lock.releaseLock();
  }
}

/** Entrega fotos (base64) a quien participa en el proyecto. tam: «mini» (hasta 12), «informe» (hasta 4) o «grande» (1). */
function accFotoVer(p, u) {
  const tam = p.tam === 'informe' || p.tam === 'grande' ? p.tam : 'mini';
  const max = tam === 'mini' ? 12 : tam === 'informe' ? 4 : 1;
  const ids = (Array.isArray(p.ids) ? p.ids : [p.id]).map(String).filter(esId).slice(0, max);
  const out = {}, permitido = {};
  const puede = function (pid) {
    if (!(pid in permitido)) permitido[pid] = !!rolEn(u, pid);
    return permitido[pid];
  };
  ids.forEach(function (id) {
    if (tam === 'mini') {
      const c = cGet('FM_' + id);
      if (c) { try { const o = JSON.parse(c); if (puede(o.p)) { out[id] = o.d; return; } } catch (e) { /* se lee de Drive */ } }
    }
    const f = buscar('Fotos', id);
    if (!f || !puede(f.proyecto)) return;
    const fid = tam === 'grande' ? f.archivo : tam === 'informe' ? f.archivo_informe : f.miniatura;
    try {
      out[id] = Utilities.base64Encode(DriveApp.getFileById(fid).getBlob().getBytes());
      if (tam === 'mini' && out[id].length < 90000) cPut('FM_' + id, JSON.stringify({ p: f.proyecto, d: out[id] }));
    } catch (e) { /* el archivo ya no está en Drive */ }
  });
  return { ok: true, tam: tam, datos: out };
}

/* ================================================================ respaldos */

/** Activador diario: copia la planilla a la carpeta Respaldos y conserva las últimas 30 copias. */
function respaldoDiario() {
  const lock = LockService.getScriptLock();
  lock.waitLock(60000);
  try { CTX = contexto(); hacerRespaldo('diario', 'activador'); terminar(); }
  finally { lock.releaseLock(); }
}

function hacerRespaldo(motivo, quien) {
  const ss = libro(), cuando = new Date();
  const nombre = 'ITO Recepciones · Respaldo ' + Utilities.formatDate(cuando, TZ, 'yyyy-MM-dd HH.mm') + ' (' + motivo + ')';
  const copia = DriveApp.getFileById(ss.getId()).makeCopy(nombre, DriveApp.getFolderById(prop('CARPETA_RESPALDOS')));
  guardarFilas('Respaldos', [{ cuando: iso(cuando), archivo: copia.getId(), nombre: nombre, motivo: motivo, por: quien }], quien);
  const lista = leerTabla('Respaldos').sort(function (a, b) { return String(b.cuando).localeCompare(String(a.cuando)); });
  const sobran = lista.slice(RESPALDOS_MAX).sort(function (a, b) { return b._fila - a._fila; });
  sobran.forEach(function (r) {
    try { DriveApp.getFileById(r.archivo).setTrashed(true); } catch (e) { /* ya no estaba */ }
    hoja('Respaldos').deleteRow(r._fila);
  });
  registrar(quien, 'respaldo', 'Respaldos', copia.getId(), nombre);
  return { archivo: copia.getId(), nombre: nombre, cuando: iso(cuando) };
}

function accRespaldos() {
  const lista = leerTabla('Respaldos').sort(function (a, b) { return String(b.cuando).localeCompare(String(a.cuando)); })
    .map(function (r) { return { cuando: r.cuando, archivo: r.archivo, motivo: r.motivo, por: r.por }; });
  return { ok: true, respaldos: lista };
}

function accRespaldar(p, u) {
  const r = hacerRespaldo('a pedido', u.correo);
  return { ok: true, respaldo: r };
}

/**
 * Vuelve a una copia. Antes guarda lo actual como otra copia, así también se puede deshacer.
 * No se restauran Sesiones, Registro ni Respaldos. Los correlativos nunca retroceden.
 */
function accRestaurar(p, u) {
  const r = leerTabla('Respaldos').filter(function (x) { return x.archivo === String(p.archivo || ''); })[0];
  if (!r) fallar('No encontré esa copia de seguridad.');
  let src;
  try { src = SpreadsheetApp.openById(r.archivo); } catch (e) { fallar('No se pudo abrir la copia. Puede que se haya borrado de Drive.'); }
  hacerRespaldo('antes de restaurar', u.correo);
  const contadores = {};
  tablaPequena('Proyectos').forEach(function (o) { contadores[o.id] = { n_obs: o.n_obs, n_inf: o.n_inf, n_vis: o.n_vis }; });
  const ss = libro();
  RESTAURABLES.forEach(function (n) {
    const a = src.getSheetByName(n), b = ss.getSheetByName(n);
    if (!a || !b) return;
    const datos = a.getDataRange().getValues();
    const hA = datos[0].map(String), M = mapa(n);
    const filas = datos.slice(1).filter(function (f) { return f.join('') !== ''; }).map(function (f) {
      const out = vacia(M.ancho);
      hA.forEach(function (c, i) { if (c in M.m) out[M.m[c]] = celda(f[i] instanceof Date ? iso(f[i]) : f[i]); });
      return out;
    });
    const last = b.getLastRow();
    if (last > 1) b.getRange(2, 1, last - 1, b.getLastColumn()).clearContent();
    if (filas.length) {
      asegurar(b, filas.length + 1, M.ancho);
      const rg = b.getRange(2, 1, filas.length, M.ancho);
      rg.setNumberFormat('@');
      rg.setValues(filas);
    }
    despuesDeEscribir(n);
  });
  const fix = [];
  tablaPequena('Proyectos').forEach(function (o) {
    const c = contadores[o.id];
    if (c && (c.n_obs > o.n_obs || c.n_inf > o.n_inf || c.n_vis > o.n_vis)) fix.push({ id: o.id, n_obs: Math.max(c.n_obs, o.n_obs), n_inf: Math.max(c.n_inf, o.n_inf), n_vis: Math.max(c.n_vis, o.n_vis) });
  });
  if (fix.length) guardarFilas('Proyectos', fix, u.correo);
  CTX.epoca = true;
  versionEscritura();
  fijarProps({ RESUMEN_SUCIO: '1' });
  registrar(u.correo, 'restaurado', 'Respaldos', r.archivo, 'Se volvió a la copia del ' + fechaHora(r.cuando) + '. Lo anterior quedó guardado como otra copia.');
  return { ok: true };
}

/* ================================================================ hoja Resumen */

/** Activador cada 10 minutos. */
function tareaPeriodica() { actualizarResumen(false); }

/** Reescribe la hoja Resumen (proyecto, estado, partida, severidad, cantidad) si hubo cambios. */
function actualizarResumen(forzar) {
  if (!forzar && prop('RESUMEN_SUCIO') !== '1') return;
  fijarProps({ RESUMEN_SUCIO: '0' });
  const cod = {};
  tablaPequena('Proyectos').forEach(function (o) { cod[o.id] = o.codigo; });
  const cuenta = {};
  leerTabla('Observaciones').forEach(function (o) {
    if (!o.estado) return;
    const k = [cod[o.proyecto] || o.proyecto, o.estado, o.partida || '—', o.severidad || '—'].join('\u0001');
    cuenta[k] = (cuenta[k] || 0) + 1;
  });
  const filas = Object.keys(cuenta).sort(function (a, b) { return a.localeCompare(b, 'es'); })
    .map(function (k) { return k.split('\u0001').concat([cuenta[k]]); });
  const sh = hoja('Resumen'), antes = Math.max(0, sh.getLastRow() - 1);
  if (antes) sh.getRange(2, 1, antes, 5).clearContent();
  if (filas.length) { asegurar(sh, filas.length + 1, 5); sh.getRange(2, 1, filas.length, 5).setValues(filas); }
}

/* ---------- utilidades de esta sección ---------- */

function juntar(a, b) { Object.keys(b).forEach(function (n) { a[n] = (a[n] || []).concat(b[n]); }); return a; }
function salidaTablas(out) { const r = {}; Object.keys(out).forEach(function (n) { r[n] = out[n].map(function (x) { return salida(n, x); }); }); return r; }
/** Fecha dd-mm-aaaa o aaaa-mm-dd → aaaa-mm-dd. Vacío si no es válida. */
function fechaTexto(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return '';
}

/* ================================================================ datos */

let LIBRO = null;
let ENC = {};
let MEMO = {};
let CTX = null;
let REG = [];
let PRUEBA = null;     // durante pruebas(): { id, ss, props }

function contexto() { MEMO = {}; REG = []; return { v: null, rev: false, epoca: false }; }

function prop(k) { return PRUEBA ? (PRUEBA.props[k] == null ? null : String(PRUEBA.props[k])) : PropertiesService.getScriptProperties().getProperty(k); }
function fijarProps(o) {
  const s = {};
  Object.keys(o).forEach(function (k) { s[k] = String(o[k]); });
  if (PRUEBA) Object.assign(PRUEBA.props, s); else PropertiesService.getScriptProperties().setProperties(s);
}
function ck(k) { return (PRUEBA ? 'P' + PRUEBA.id + ':' : '') + k; }
function cGet(k) { try { return CacheService.getScriptCache().get(ck(k)); } catch (e) { return null; } }
function cPut(k, v, s) { try { CacheService.getScriptCache().put(ck(k), v, s || CACHE_SECS); } catch (e) { /* caché opcional */ } }
function cDel(k) { try { CacheService.getScriptCache().remove(ck(k)); } catch (e) { /* caché opcional */ } }

function libro() {
  if (PRUEBA) return PRUEBA.ss;
  if (LIBRO) return LIBRO;
  const id = prop('SPREADSHEET_ID');
  if (!id) fallar('El servidor aún no está instalado: falta ejecutar setup().');
  LIBRO = SpreadsheetApp.openById(id);
  return LIBRO;
}
function hoja(n) {
  const sh = libro().getSheetByName(n);
  if (!sh) fallar('Falta la hoja «' + n + '» en la planilla. Ejecute setup() para repararla.');
  return sh;
}
function columnas(n) { const t = TABLAS[n]; return t.aud ? t.cols.concat(AUDITORIA) : t.cols; }

/** Posición de cada columna según el encabezado de la hoja. */
function mapa(n) {
  if (ENC[n]) return ENC[n];
  const sh = hoja(n), w = Math.max(1, sh.getLastColumn());
  const enc = sh.getRange(1, 1, 1, w).getValues()[0].map(function (c) { return String(c).trim(); });
  const m = {};
  enc.forEach(function (c, i) { if (c && !(c in m)) m[c] = i; });
  columnas(n).forEach(function (c) { if (!(c in m)) fallar('A la hoja «' + n + '» le falta la columna «' + c + '». Ejecute setup() para repararla.'); });
  ENC[n] = { m: m, ancho: w, sh: sh };
  return ENC[n];
}

/** Versión vigente, época (cambia al restaurar) y contador de revocaciones. Se leen de la caché. */
function meta() {
  const c = cGet('META');
  if (c) { try { return JSON.parse(c); } catch (e) { /* se vuelve a leer */ } }
  const m = { v: Number(prop('V') || 0), epoca: prop('EPOCA') || '', rev: Number(prop('REV') || 0) };
  cPut('META', JSON.stringify(m));
  return m;
}

/** Versión que se estampa en las filas que escribe esta solicitud. Se publica al terminar. */
function versionEscritura() {
  if (CTX.v == null) CTX.v = Number(prop('V') || 0) + 1;
  return CTX.v;
}

/** Al terminar cada solicitud: publica la versión nueva (aunque haya fallado a medias) y escribe el Registro. */
function terminar() {
  if (CTX && (CTX.v != null || CTX.rev || CTX.epoca)) {
    const o = {};
    if (CTX.v != null) o.V = CTX.v;
    if (CTX.rev) o.REV = Number(prop('REV') || 0) + 1;
    if (CTX.epoca) o.EPOCA = Utilities.getUuid().slice(0, 8);
    fijarProps(o);
    cDel('META');
    meta();
    CTX.v = null; CTX.rev = false; CTX.epoca = false;
  }
  volcarRegistro();
}

/** Lee una hoja completa como objetos. Cada objeto trae _fila (n.º de fila en la hoja). */
function leerTabla(n) {
  const M = mapa(n), last = M.sh.getLastRow();
  if (last < 2) return [];
  const vals = M.sh.getRange(2, 1, last - 1, M.ancho).getValues();
  const clave = TABLAS[n].clave, out = [];
  vals.forEach(function (r, i) {
    const o = aObjeto(n, r);
    if (clave && !o[clave]) return;
    o._fila = i + 2;
    out.push(o);
  });
  return out;
}

/** Hojas chicas (usuarios, obras, catálogos, empresas): se guardan en la caché según la versión. */
function tablaPequena(n) {
  if (MEMO[n]) return MEMO[n];
  const sucia = MEMO['_sucia_' + n];
  const clave = 'T_' + n + '_' + meta().v;
  if (!sucia) {
    const c = cGet(clave);
    if (c) { try { MEMO[n] = JSON.parse(c); return MEMO[n]; } catch (e) { /* se lee de la hoja */ } }
  }
  const filas = leerTabla(n).map(function (o) { delete o._fila; return o; });
  if (!sucia) { const s = JSON.stringify(filas); if (s.length < 95000) cPut(clave, s); }
  MEMO[n] = filas;
  return filas;
}

/** Filas con v mayor que «desde». Lee primero solo la columna v y después el tramo que hace falta. */
function filasDesde(n, desde) {
  if (!(desde > 0)) return leerTabla(n);
  const M = mapa(n), last = M.sh.getLastRow();
  if (last < 2) return [];
  const vs = M.sh.getRange(2, M.m.v + 1, last - 1, 1).getValues();
  let a = -1, b = -1;
  vs.forEach(function (r, i) { if (Number(r[0]) > desde) { if (a < 0) a = i; b = i; } });
  if (a < 0) return [];
  const vals = M.sh.getRange(2 + a, 1, b - a + 1, M.ancho).getValues();
  return vals.map(function (r) { return aObjeto(n, r); }).filter(function (o) { return o.v > desde; });
}

function buscar(n, clave) {
  if (!clave) return null;
  if (PEQUENAS[n]) return tablaPequena(n).filter(function (x) { return x[TABLAS[n].clave] === clave; })[0] || null;
  const M = mapa(n), kc = M.m[TABLAS[n].clave] + 1, last = M.sh.getLastRow();
  if (last < 2) return null;
  const hit = M.sh.getRange(2, kc, last - 1, 1).createTextFinder(clave).matchEntireCell(true).matchCase(true).findNext();
  if (!hit) return null;
  const o = aObjeto(n, M.sh.getRange(hit.getRow(), 1, 1, M.ancho).getValues()[0]);
  o._fila = hit.getRow();
  return o;
}

/** Cambia una sola celda de una fila (sin versión). Se usa para el último uso de la sesión. */
function actualizarCelda(n, clave, col, valor) {
  const o = buscar(n, clave);
  if (!o) return;
  const M = mapa(n), rg = M.sh.getRange(o._fila, M.m[col] + 1);
  rg.setNumberFormat('@');
  rg.setValue(celda(valor));
}

/**
 * Inserta o actualiza filas por su clave (escrituras por id). Si la fila existe, solo cambian los campos enviados.
 * Llamar siempre con el candado tomado. Devuelve las filas como quedaron.
 */
function guardarFilas(n, objs, quien) {
  const t = TABLAS[n], M = mapa(n), sh = M.sh, cols = columnas(n);
  const ahora = iso(new Date()), v = t.aud ? versionEscritura() : null;
  const last = sh.getLastRow(), kc = M.m[t.clave];
  const pos = {};
  if (last > 1) sh.getRange(2, kc + 1, last - 1, 1).getValues().forEach(function (r, i) { const k = String(r[0]); if (k && !pos[k]) pos[k] = i + 2; });
  const nuevas = [], cambios = [], out = [];
  objs.forEach(function (o, i) {
    const k = String(o[t.clave] == null ? '' : o[t.clave]).trim();
    if (!k) fallar('Falta «' + t.clave + '» en ' + n + '.');
    const datos = soloCols(o, cols);
    if (pos[k] > 0) {
      cambios.push({ fila: pos[k], datos: datos, i: i });
    } else if (pos[k] === -1) {
      fallar('Registro repetido en el mismo envío: ' + k);
    } else {
      const obj = {};
      cols.forEach(function (c) { obj[c] = NUMERICAS[c] ? 0 : ''; });
      Object.assign(obj, datos);
      if (t.aud) { obj.creado_por = quien; obj.creado_en = ahora; obj.modificado_por = quien; obj.modificado_en = ahora; obj.v = v; }
      nuevas.push(obj);
      pos[k] = -1;
      out[i] = obj;
    }
  });
  if (cambios.length) {
    /* Se lee y se escribe de una vez el tramo de filas que va de la primera a la última que cambia. */
    const a = cambios.reduce(function (m, x) { return Math.min(m, x.fila); }, Infinity);
    const b = cambios.reduce(function (m, x) { return Math.max(m, x.fila); }, 0);
    const rg = sh.getRange(a, 1, b - a + 1, M.ancho), vals = rg.getValues();
    cambios.forEach(function (x) {
      const arr = vals[x.fila - a], obj = Object.assign(aObjeto(n, arr), x.datos);
      if (t.aud) { obj.modificado_por = quien; obj.modificado_en = ahora; obj.v = v; }
      vals[x.fila - a] = aFila(M, arr, obj, cols);
      out[x.i] = obj;
    });
    rg.setNumberFormat('@');
    rg.setValues(vals.map(function (r) { return r.map(celda); }));
  }
  if (nuevas.length) {
    const ini = sh.getLastRow() + 1;
    asegurar(sh, ini + nuevas.length - 1, M.ancho);
    const rg = sh.getRange(ini, 1, nuevas.length, M.ancho);
    rg.setNumberFormat('@');
    rg.setValues(nuevas.map(function (o) { return aFila(M, vacia(M.ancho), o, cols); }));
  }
  despuesDeEscribir(n);
  return out;
}

function despuesDeEscribir(n) {
  if (PEQUENAS[n]) { delete MEMO[n]; MEMO['_sucia_' + n] = true; }
  if (n === 'Observaciones' || n === 'Proyectos') { if (prop('RESUMEN_SUCIO') !== '1') fijarProps({ RESUMEN_SUCIO: '1' }); }
}

function soloCols(o, cols) {
  const out = {};
  cols.forEach(function (c) { if (AUDITORIA.indexOf(c) < 0 && o[c] !== undefined) out[c] = o[c]; });
  return out;
}
function vacia(w) { const a = []; for (let i = 0; i < w; i++) a.push(''); return a; }
function aFila(M, arr, obj, cols) {
  const r = arr.slice();
  cols.forEach(function (c) { if (obj[c] !== undefined) r[M.m[c]] = celda(obj[c]); });
  return r;
}
/** Todo se guarda como texto. Un texto que empieza con «=» se guarda con apóstrofo para que no sea fórmula. */
function celda(x) {
  if (x == null) return '';
  if (x instanceof Date) return iso(x);
  const s = typeof x === 'string' ? x : String(x);
  return s.charAt(0) === '=' ? "'" + s : s;
}
function aObjeto(n, r) {
  const M = mapa(n), o = {};
  columnas(n).forEach(function (c) {
    let x = r[M.m[c]];
    if (x instanceof Date) x = iso(x);
    else if (typeof x === 'string' && x.slice(0, 2) === "'=") x = x.slice(1);
    if (NUMERICAS[c]) x = x === '' || x == null ? (c === 'lat' || c === 'lng' ? '' : 0) : Number(x);
    else if (typeof x !== 'string') x = x == null ? '' : String(x);
    o[c] = x;
  });
  return o;
}
/** Copia sin campos internos, para enviar a la app. */
function salida(n, o) { const c = Object.assign({}, o); delete c._fila; return c; }

function asegurar(sh, filas, cols) {
  const mr = sh.getMaxRows(), mc = sh.getMaxColumns();
  if (filas > mr) sh.insertRowsAfter(mr, filas - mr);
  if (cols > mc) sh.insertColumnsAfter(mc, cols - mc);
}

/* ---------- registro ---------- */

/** Anota una acción en la hoja Registro (se escribe todo junto al final de la solicitud). */
function registrar(correo, accion, entidad, id, detalle) {
  REG.push([new Date(), String(correo || ''), String(accion || ''), String(entidad || ''), String(id || ''), String(detalle || '').slice(0, 500)]);
}
function volcarRegistro() {
  if (!REG.length) return;
  const filas = REG; REG = [];
  try {
    const sh = hoja('Registro'), ini = sh.getLastRow() + 1;
    asegurar(sh, ini + filas.length - 1, 6);
    sh.getRange(ini, 2, filas.length, 5).setNumberFormat('@');
    sh.getRange(ini, 1, filas.length, 6).setValues(filas.map(function (f) { return f.map(function (x, i) { return i === 0 ? x : celda(x); }); }));
  } catch (e) { /* el registro nunca debe botar una solicitud */ }
}

/* ---------- usuarios ---------- */

function usuarios() { return tablaPequena('Usuarios'); }
function usuario(correo) { correo = normCorreo(correo); return usuarios().filter(function (x) { return x.correo === correo; })[0] || null; }
function adminsIniciales() { return String(prop('ADMIN_EMAILS') || '').split(/[\s,;]+/).map(normCorreo).filter(esCorreoGip); }
function appUrl() { return prop('APP_URL') || 'https://ito.gip.cl'; }

function avisarAdmins(asunto, cuerpo) {
  const para = usuarios().filter(function (x) { return x.perfil === 'admin' && x.estado === 'activo'; }).map(function (x) { return x.correo; });
  adminsIniciales().forEach(function (c) { if (para.indexOf(c) < 0) para.push(c); });
  enviarAviso(para, asunto, cuerpo);
}
/** Correo de aviso (acceso, solicitudes). Nunca bota la solicitud si falla. */
function enviarAviso(para, asunto, cuerpo) {
  para = (Array.isArray(para) ? para : [para]).filter(Boolean);
  if (!para.length) return;
  if (PRUEBA) { PRUEBA.correos.push({ para: para, asunto: asunto }); return; }
  try { MailApp.sendEmail({ to: para.join(','), subject: asunto, body: cuerpo, name: APP }); }
  catch (e) { registrar('', 'aviso no enviado', '', '', String(e && e.message || e)); }
}

/* ---------- utilidades ---------- */

function normCorreo(s) { return String(s || '').trim().toLowerCase(); }
function esCorreoGip(s) { return new RegExp('^[^@\\s]+@' + DOMINIO.replace(/\./g, '\\.') + '$').test(String(s || '')); }
function listaCorreos(s) { return (Array.isArray(s) ? s : String(s || '').split(/[\s,;]+/)).map(normCorreo).filter(Boolean).filter(function (c, i, a) { return a.indexOf(c) === i; }); }
function normCodigo(s) { return sinTildes(String(s || '')).toUpperCase().replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, ''); }
function esId(s) { return /^[A-Za-z0-9-]{8,64}$/.test(String(s || '')); }
function txt(s, max) { return String(s == null ? '' : s).replace(/\s+$/g, '').replace(/^\s+/g, '').slice(0, max || TEXTO_MAX); }
function sha256(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ((b + 256) % 256).toString(16).padStart(2, '0'); }).join('');
}
/** Fecha y hora en hora de Chile con su desfase, por ejemplo 2026-12-04T12:58:00-03:00. */
function iso(d) {
  d = d || new Date();
  const z = Utilities.formatDate(d, TZ, 'Z');
  return Utilities.formatDate(d, TZ, "yyyy-MM-dd'T'HH:mm:ss") + z.slice(0, 3) + ':' + z.slice(3);
}
function fechaCorta(d) { return Utilities.formatDate(d, TZ, 'dd-MM-yyyy'); }
function fechaHora(s) { const d = new Date(s); return isNaN(d) ? String(s) : Utilities.formatDate(d, TZ, 'dd-MM-yyyy HH:mm'); }

/* ================================================================ pruebas */

/**
 * Ejecútela desde el editor después de setup(). Trabaja sobre una planilla temporal que borra al final,
 * así que no toca los datos reales. El resultado aparece en el registro de ejecución.
 */
function pruebas() {
  const res = [];
  const ok = function (nombre, cond, detalle) { res.push((cond ? '✓ ' : '✗ ') + nombre + (cond || !detalle ? '' : ' → ' + detalle)); };
  const falla = function (fn) { try { fn(); return null; } catch (e) { return e; } };
  const D = '@' + DOMINIO;

  /* 1. Validación del token de Google (sin llamar a Google). */
  const base = { aud: 'cid', iss: 'https://accounts.google.com', exp: String(Math.floor(Date.now() / 1000) + 600), email: 'ana' + D, email_verified: 'true', hd: DOMINIO, name: 'Ana' };
  const con = function (cambio) { return Object.assign({}, base, cambio); };
  PRUEBA = { id: Utilities.getUuid().slice(0, 6), props: {}, correos: [] };
  ok('Google: token correcto', !falla(function () { validarGoogle(base, 'cid', Date.now()); }));
  ok('Google: otro Client ID se rechaza', !!falla(function () { validarGoogle(con({ aud: 'otro' }), 'cid', Date.now()); }));
  ok('Google: emisor falso se rechaza', !!falla(function () { validarGoogle(con({ iss: 'evil.com' }), 'cid', Date.now()); }));
  ok('Google: token vencido se rechaza', !!falla(function () { validarGoogle(con({ exp: '1000' }), 'cid', Date.now()); }));
  ok('Google: correo sin verificar se rechaza', !!falla(function () { validarGoogle(con({ email_verified: 'false' }), 'cid', Date.now()); }));
  const eDom = falla(function () { validarGoogle(con({ email: 'ana@gmail.com', hd: undefined }), 'cid', Date.now()); });
  ok('Google: cuenta que no es ' + D + ' se rechaza', !!eDom && eDom.extra && eDom.extra.kind === 'dominio');
  ok('Google: dominio parecido se rechaza', !!falla(function () { validarGoogle(con({ email: 'ana@gip.cl.evil.com', hd: 'gip.cl.evil.com' }), 'cid', Date.now()); }));

  /* 2. Biblioteca y lista de estructura. */
  const lib = filasBiblioteca(function () { return Utilities.getUuid(); });
  ok('Biblioteca: ' + TIPOS_PROYECTO.length + ' tipos de proyecto con sus niveles', lib.filter(function (x) { return x.tipo === 'niveles'; }).length === TIPOS_PROYECTO.length);
  const cop = copiarCatalogo(lib.filter(function (x) { return x.ambito === 'gip' || x.ambito === 'tipo:Salud'; }), 'P', function () { return Utilities.getUuid(); });
  const parts = {};
  cop.forEach(function (x) { if (x.tipo === 'partida') parts[x.id] = 1; });
  ok('Biblioteca: al copiar, las frases apuntan a las partidas nuevas', cop.filter(function (x) { return x.tipo === 'frase'; }).every(function (x) { return parts[x.partida]; }) && cop.some(function (x) { return x.nombre === 'Gases clínicos'; }));
  const niv3 = ['Torre', 'Piso', 'Unidad'], tips = ['Depto', 'Área común'];
  let L = leerListaUbicaciones('Torre;Piso;Unidad;Tipología;Recintos\nTorre A;5;501-504;depto\nTorre A;5;503;Depto\nTorre A;1;Hall;Área común;Hall de acceso|Conserjería\nTorre A;;101\nTorre B;2;201;Oficina', niv3, tips);
  ok('Estructura: rango 501-504 y tipología sin importar mayúsculas', L.hojas.filter(function (x) { return x.ruta[1] === '5' && x.tipologia === 'Depto'; }).length === 4, JSON.stringify(L));
  ok('Estructura: repetida avisa', L.avisos.length === 1);
  ok('Estructura: nivel faltante y tipología desconocida dan error', L.errores.length === 2, JSON.stringify(L.errores));
  ok('Estructura: recintos propios', L.hojas.some(function (x) { return x.recintos === 'Hall de acceso|Conserjería'; }));
  L = leerListaUbicaciones('Nave 1;Andén 1-8\nNave 1\nExteriores;Portería', ['Nave', 'Sector'], []);
  ok('Estructura: proyecto de 2 niveles con rango «Andén 1-8»', L.hojas.length === 10 && L.hojas[7].ruta[1] === 'Andén 8', JSON.stringify(L.hojas.map(function (h) { return h.ruta.join('/'); })));
  L = leerListaUbicaciones('Torre;3;301-302;Depto\nTorre;1;Hall', niv3, tips);
  ok('Estructura: un edificio llamado igual que el nivel no se confunde con encabezado', L.hojas.length === 3, JSON.stringify(L));
  L = leerListaUbicaciones('Subterráneo;-1;B01-B12', niv3, tips);
  ok('Estructura: rango con letra B01-B12', L.hojas.map(function (x) { return x.ruta[2]; }).join(',') === 'B01,B02,B03,B04,B05,B06,B07,B08,B09,B10,B11,B12');

  /* 3. Recorrido completo sobre una planilla temporal. */
  const tmp = DriveApp.getRootFolder().createFolder('ITO Recepciones · pruebas (se borra sola)');
  const ss = SpreadsheetApp.create('ITO Recepciones · pruebas (se borra sola)');
  DriveApp.getFileById(ss.getId()).moveTo(tmp);
  try {
    PRUEBA.ss = ss;
    PRUEBA.props = { SPREADSHEET_ID: ss.getId(), CARPETA_FOTOS: subcarpeta(tmp, 'Fotos').getId(), CARPETA_INFORMES: subcarpeta(tmp, 'Informes').getId(), CARPETA_RESPALDOS: subcarpeta(tmp, 'Respaldos').getId(), V: '0', EPOCA: 'prueba', REV: '0', CLIENT_ID: 'cid', ADMIN_EMAILS: 'jefe.prueba' + D };
    ENC = {}; LIBRO = null;
    prepararHojas(ss);
    CTX = contexto();
    sembrarBiblioteca();
    guardarFilas('Usuarios', [
      { correo: 'jefe.prueba' + D, nombre: 'Jefe Prueba', perfil: 'admin', estado: 'activo' },
      { correo: 'adm.prueba' + D, nombre: 'Adm Prueba', perfil: 'usuario', estado: 'activo' },
      { correo: 'ito.prueba' + D, nombre: 'ITO Prueba', perfil: 'usuario', estado: 'activo' },
      { correo: 'lector.prueba' + D, nombre: 'Lector Prueba', perfil: 'lectura', estado: 'activo' }
    ], 'pruebas');
    const tJ = crearSesion('jefe.prueba' + D, 'pruebas'), tA = crearSesion('adm.prueba' + D, 'pruebas');
    const tI = crearSesion('ito.prueba' + D, 'pruebas'), tL = crearSesion('lector.prueba' + D, 'pruebas');
    terminar();
    const llamar = function (p) { return JSON.parse(doPost({ postData: { contents: JSON.stringify(p) } }).getContent()); };
    const corto = function (r) { return JSON.stringify(r).slice(0, 300); };

    let r = llamar({ action: 'sync', since: 0 });
    ok('Sin token no se puede leer', !r.ok && r.kind === 'sesion', corto(r));
    r = llamar({ action: 'sync', token: 'x'.repeat(60), since: 0 });
    ok('Token inventado no se puede leer', !r.ok && r.kind === 'sesion', corto(r));
    r = llamar({ action: 'proyecto_crear', token: 'x'.repeat(60), proyecto: { id: Utilities.getUuid(), codigo: 'ZZ-X', nombre: 'X', tipo: 'Salud' } });
    ok('Token inventado no puede escribir', !r.ok && r.kind === 'sesion', corto(r));

    const P1 = Utilities.getUuid(), P2 = Utilities.getUuid();
    r = llamar({ action: 'proyecto_crear', token: tA.token, proyecto: { id: P1, codigo: 'ZZ-SALUD', nombre: 'Clínica de prueba', tipo: 'Salud' } });
    ok('Solo el administrador general crea proyectos', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'proyecto_crear', token: tJ.token, proyecto: { id: P1, codigo: 'zz salud', nombre: 'Clínica de prueba', tipo: 'Salud', inicio: '01-03-2027' }, admin: { correo: 'adm.prueba' + D }, avisar: true });
    ok('Administrador general crea un proyecto de Salud', r.ok && r.filas.Proyectos[0].codigo === 'ZZ-SALUD' && r.filas.Proyectos[0].niveles === 'Edificio|Piso|Servicio|Recinto' && r.filas.Proyectos[0].inicio === '2027-03-01', corto(r));
    ok('El proyecto recibe su catálogo desde la Biblioteca GIP', r.ok && r.filas.Catalogos.length > 50 && r.filas.Catalogos.every(function (c) { return c.ambito === P1; }) && r.filas.Catalogos.some(function (c) { return c.nombre === 'Pabellones' && c.tipo === 'tipologia'; }));
    ok('Se nombra al administrador del proyecto', r.ok && r.filas.Participantes.length === 1 && r.filas.Participantes[0].rol === 'admin');
    ok('Se avisa por correo al administrador del proyecto', PRUEBA.correos.length === 1);
    r = llamar({ action: 'proyecto_crear', token: tJ.token, proyecto: { id: P1, codigo: 'ZZ-SALUD', nombre: 'Clínica de prueba', tipo: 'Salud' } });
    ok('Reenviar el mismo proyecto no lo duplica', r.ok && r.repetido === true);
    r = llamar({ action: 'proyecto_crear', token: tJ.token, proyecto: { id: Utilities.getUuid(), codigo: 'ZZ-SALUD', nombre: 'Otra', tipo: 'Salud' } });
    ok('Código de proyecto repetido se rechaza', !r.ok);
    r = llamar({ action: 'proyecto_crear', token: tJ.token, proyecto: { id: P2, codigo: 'ZZ-NAVE', nombre: 'Centro de distribución de prueba', tipo: 'Industrial y logística' } });
    ok('Proyecto industrial con 3 niveles (Nave, Sector, Recinto)', r.ok && r.filas.Proyectos[0].niveles === 'Nave|Sector|Recinto', corto(r));

    r = llamar({ action: 'sync', token: tA.token, since: 0, epoca: 'prueba' });
    ok('El administrador del proyecto ve solo su proyecto', r.ok && r.proyectos.length === 1 && r.proyectos[0] === P1, corto(r));
    ok('No recibe la Biblioteca GIP, solo el catálogo de su proyecto', r.ok && r.tablas.Catalogos.every(function (c) { return c.ambito === P1; }));
    const v1 = r.v;

    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: 'ito.prueba' + D, rol: 'ito' }, avisar: true });
    ok('El administrador del proyecto agrega una ITO residente', r.ok && r.filas.Participantes[0].rol === 'ito', corto(r));
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: 'nueva.prueba' + D, nombre: 'Nueva Persona', rol: 'lectura' } });
    ok('Agregar a alguien sin cuenta le crea la cuenta', r.ok && r.filas.Usuarios && r.filas.Usuarios[0].perfil === 'usuario' && r.filas.Usuarios[0].estado === 'activo', corto(r));
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: 'alguien@gmail.com', rol: 'ito' } });
    ok('No se agregan correos fuera de ' + D, !r.ok);
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P2, correo: 'ito.prueba' + D, rol: 'ito' } });
    ok('No puede dar acceso en un proyecto que no administra', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'participante_guardar', token: tI.token, participante: { proyecto: P1, correo: 'otro.prueba' + D, rol: 'ito' } });
    ok('Una ITO residente no puede dar accesos', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: 'adm.prueba' + D, rol: 'ito' } });
    ok('El último administrador del proyecto no puede quitarse a sí mismo', !r.ok, corto(r));

    r = llamar({ action: 'sync', token: tI.token, since: 0, epoca: 'prueba' });
    ok('La ITO residente ve solo el proyecto donde participa', r.ok && r.proyectos.length === 1 && r.tablas.Participantes.length === 3, corto(r));
    r = llamar({ action: 'sync', token: tL.token, since: 0, epoca: 'prueba' });
    ok('Lectura general ve todos los proyectos', r.ok && r.proyectos.length === 2, corto(r));
    r = llamar({ action: 'ubicaciones_cargar', token: tL.token, proyecto: P1, texto: 'Edificio A;1;Urgencia' });
    ok('Lectura no puede cargar estructura', !r.ok && r.kind === 'permiso', corto(r));

    const lista = 'Edificio;Piso;Servicio;Tipología\nEdificio A;1;Urgencia;Urgencia\nEdificio A;2;Pabellones;Pabellones;Pabellón 1|Pabellón 2|Recuperación';
    r = llamar({ action: 'ubicaciones_cargar', token: tA.token, proyecto: P1, texto: lista, probar: true });
    ok('Estructura: revisar sin guardar (crea niveles intermedios)', r.ok && r.prueba && r.nuevas === 5, corto(r));
    r = llamar({ action: 'ubicaciones_cargar', token: tA.token, proyecto: P1, texto: lista });
    const urg = r.ok && r.filas.Ubicaciones.filter(function (x) { return x.nombre === 'Urgencia'; })[0];
    const pab = r.ok && r.filas.Ubicaciones.filter(function (x) { return x.nombre === 'Pabellones'; })[0];
    ok('Estructura: cargar con tipología y recintos propios', r.ok && r.filas.Ubicaciones.length === 5 && urg && urg.tipologia && urg.nivel === 3 && pab.recintos === 'Pabellón 1|Pabellón 2|Recuperación', corto(r));
    r = llamar({ action: 'ubicaciones_cargar', token: tA.token, proyecto: P1, texto: lista });
    ok('Estructura: cargar lo mismo otra vez no cambia nada', r.ok && r.nuevas === 0 && r.actualizadas === 0 && r.filas.Ubicaciones.length === 0, corto(r));
    r = llamar({ action: 'ubicaciones_cargar', token: tA.token, proyecto: P1, texto: 'Edificio A;1;Urgencia', reemplazar: true });
    ok('Estructura: reemplazar desactiva lo que falta', r.ok && r.desactivadas === 2 && r.nuevas === 0, corto(r));
    r = llamar({ action: 'ubicaciones_cargar', token: tJ.token, proyecto: P2, texto: 'Nave 1;Andén 1-8\nExteriores;Portería;Exteriores' });
    ok('Estructura industrial de 2 niveles', r.ok && r.nuevas === 11, corto(r));
    r = llamar({ action: 'sync', token: tI.token, since: v1, epoca: 'prueba', proyectos: [P1] });
    ok('La ITO recibe la estructura de su proyecto y no la del otro', r.ok && r.tablas.Ubicaciones && r.tablas.Ubicaciones.every(function (x) { return x.proyecto === P1; }), corto(r));

    r = llamar({ action: 'proyecto_guardar', token: tA.token, proyecto: { id: P1, niveles: 'Edificio|Piso|Recinto' } });
    ok('No se cambia la cantidad de niveles con estructura cargada', !r.ok, corto(r));
    r = llamar({ action: 'proyecto_guardar', token: tA.token, proyecto: { id: P1, niveles: 'Torre|Nivel|Servicio clínico|Recinto', mandante: 'Mandante de prueba' } });
    ok('Sí se pueden renombrar los niveles', r.ok && r.filas.Proyectos[0].niveles === 'Torre|Nivel|Servicio clínico|Recinto', corto(r));
    r = llamar({ action: 'proyecto_guardar', token: tA.token, proyecto: { id: P2, nombre: 'X' } });
    ok('No edita proyectos que no administra', !r.ok && r.kind === 'permiso');

    const idPar = Utilities.getUuid();
    r = llamar({ action: 'catalogo_guardar', token: tA.token, items: [{ id: idPar, ambito: P1, tipo: 'partida', nombre: 'Señalética clínica', orden: 700 }, { id: Utilities.getUuid(), ambito: P1, tipo: 'frase', nombre: 'Señal faltante', partida: idPar, orden: 10 }] });
    ok('El administrador del proyecto edita su catálogo (partida + frase)', r.ok && r.filas.Catalogos.length === 2, corto(r));
    r = llamar({ action: 'catalogo_guardar', token: tA.token, items: [{ id: Utilities.getUuid(), ambito: 'gip', tipo: 'partida', nombre: 'X' }] });
    ok('Solo el administrador general edita la Biblioteca GIP', !r.ok && r.kind === 'permiso', corto(r));
    const partGip = leerTabla('Catalogos').filter(function (c) { return c.ambito === 'gip' && c.tipo === 'partida'; })[0];
    r = llamar({ action: 'catalogo_guardar', token: tA.token, items: [{ id: Utilities.getUuid(), ambito: P1, tipo: 'frase', nombre: 'Cruzada', partida: partGip.id }] });
    ok('Una frase no puede colgar de una partida de otro catálogo', !r.ok, corto(r));
    const idForm = Utilities.getUuid();
    r = llamar({ action: 'catalogo_guardar', token: tJ.token, items: [{ id: idForm, ambito: 'tipo:Hotelería', tipo: 'partida', nombre: '=HYPERLINK("x")', orden: 999 }] });
    const releida = leerTabla('Catalogos').filter(function (x) { return x.id === idForm; })[0];
    ok('Biblioteca: texto con «=» se guarda como texto, no como fórmula', r.ok && releida && releida.nombre === '=HYPERLINK("x")', JSON.stringify(releida));

    /* 4. Etapa 2: visitas, observaciones con correlativo, fotos y unidades revisadas. */
    const V1 = Utilities.getUuid(), O1 = Utilities.getUuid(), O2 = Utilities.getUuid(), F1 = Utilities.getUuid();
    r = llamar({ action: 'visita_guardar', token: tL.token, visita: { id: V1, proyecto: P1, tipo: 'R0 · Primera revisión', fecha: '2026-12-04' } });
    ok('Lectura no crea visitas', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'visita_guardar', token: tI.token, visita: { id: V1, proyecto: P1, tipo: 'R0 · Primera revisión', fecha: '04-12-2026' } });
    ok('La ITO crea una visita y el servidor la numera', r.ok && r.filas.Recepciones[0].n_visita === 1 && r.filas.Recepciones[0].fecha === '2026-12-04' && r.filas.Recepciones[0].estado === 'abierta' && r.filas.Recepciones[0].ito === 'ito.prueba' + D, corto(r));
    r = llamar({ action: 'visita_guardar', token: tI.token, visita: { id: V1, proyecto: P1, tipo: 'R0 · Primera revisión', fecha: '2026-12-04' } });
    ok('Reenviar la visita no la duplica ni cambia su número', r.ok && r.filas.Recepciones[0].n_visita === 1 && leerTabla('Recepciones').length === 1, corto(r));
    const obsP = function (id, extra) {
      return Object.assign({ id: id, proyecto: P1, recepcion: V1, ubicacion: urg.id, recinto: 'Box 1', partida: 'Pinturas', descripcion: 'Retape visible', severidad: 'Menor', plazo: '2026-12-19', capturada_en: iso(new Date()), nuevo: true }, extra || {});
    };
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O1, { recepcion: Utilities.getUuid() }) });
    ok('Observación cuya visita aún no llega: se reintenta después', !r.ok && r.kind === 'espera', corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O1) });
    const o1 = r.ok && r.filas.Observaciones[0];
    ok('Primera observación: OBS-ZZ-SALUD-0001, abierta y con la ubicación en texto', !!o1 && o1.correlativo === 'OBS-ZZ-SALUD-0001' && o1.estado === 'Abierta' && o1.ubicacion_txt === 'Edificio A · Nivel 1 · Urgencia · Box 1', corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O1) });
    ok('Reenviar la misma observación no la duplica', r.ok && r.filas.Observaciones[0].correlativo === 'OBS-ZZ-SALUD-0001' && leerTabla('Observaciones').length === 1, corto(r));
    r = llamar({ action: 'obs_guardar', token: tA.token, obs: obsP(O2, { severidad: 'Crítica', partida: 'Gases clínicos', descripcion: 'Toma de oxígeno sin rotular' }) });
    ok('Otra persona registra la segunda: OBS-ZZ-SALUD-0002', r.ok && r.filas.Observaciones[0].correlativo === 'OBS-ZZ-SALUD-0002' && r.filas.Proyectos[0].n_obs === 2, corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O2, { nuevo: false, descripcion: 'Cambio ajeno' }) });
    ok('La ITO no edita la observación de otra persona', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O1, { nuevo: false, severidad: 'Mayor', descripcion: 'Retape visible en muro norte' }) });
    ok('Su autora la edita mientras la visita está abierta (el correlativo no cambia)', r.ok && r.filas.Observaciones[0].severidad === 'Mayor' && r.filas.Observaciones[0].correlativo === 'OBS-ZZ-SALUD-0001', corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(Utilities.getUuid(), { descripcion: '  ' }) });
    ok('Observación sin descripción se rechaza', !r.ok && !r.kind, corto(r));
    const ubP2 = leerTabla('Ubicaciones').filter(function (x) { return x.proyecto === P2; })[0];
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(Utilities.getUuid(), { ubicacion: ubP2.id }) });
    ok('Una ubicación de otro proyecto se rechaza', !r.ok, corto(r));
    const jpg = Utilities.base64Encode(Utilities.newBlob('foto de prueba').getBytes());
    r = llamar({ action: 'foto_subir', token: tI.token, foto: { id: F1, observacion: Utilities.getUuid(), orden: 1 }, grande: jpg, informe: jpg, mini: jpg });
    ok('Foto cuya observación aún no llega: se reintenta después', !r.ok && r.kind === 'espera', corto(r));
    r = llamar({ action: 'foto_subir', token: tL.token, foto: { id: F1, observacion: O1, orden: 1 }, grande: jpg, informe: jpg, mini: jpg });
    ok('Lectura no sube fotos', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'foto_subir', token: tI.token, foto: { id: F1, observacion: O1, orden: 1, ancho: 1600, alto: 1200, bytes: 14 }, grande: jpg, informe: jpg, mini: 'no es base64!' });
    ok('Foto dañada se rechaza sin dejar la fila', !r.ok && leerTabla('Fotos').length === 0, corto(r));
    r = llamar({ action: 'foto_subir', token: tI.token, foto: { id: F1, observacion: O1, orden: 1, ancho: 1600, alto: 1200, bytes: 14 }, grande: jpg, informe: jpg, mini: jpg });
    const f1 = r.ok && r.filas.Fotos[0];
    ok('Foto subida: queda en Fotos con sus 3 archivos en Drive', !!f1 && f1.archivo && f1.archivo_informe && f1.miniatura && f1.tipo === 'hallazgo' && f1.observacion === O1, corto(r));
    r = llamar({ action: 'foto_subir', token: tI.token, foto: { id: F1, observacion: O1, orden: 1 }, grande: jpg, informe: jpg, mini: jpg });
    ok('Reenviar la foto no la duplica', r.ok && r.repetida === true && leerTabla('Fotos').length === 1, corto(r));
    r = llamar({ action: 'foto_ver', token: tL.token, ids: [F1] });
    ok('Lectura ve la miniatura', r.ok && r.datos[F1] === jpg, corto(r));
    r = llamar({ action: 'foto_ver', token: tL.token, ids: [F1], tam: 'informe' });
    ok('Y la foto del tamaño del informe', r.ok && r.datos[F1] === jpg, corto(r));
    const RV = Utilities.getUuid();
    r = llamar({ action: 'revision_guardar', token: tI.token, revision: { id: RV, recepcion: V1, ubicacion: urg.id, estado: 'revisada' } });
    ok('La ITO marca una unidad como revisada', r.ok && r.filas.Revisiones[0].estado === 'revisada', corto(r));
    r = llamar({ action: 'revision_guardar', token: tA.token, revision: { id: Utilities.getUuid(), recepcion: V1, ubicacion: urg.id, estado: 'revisada' } });
    ok('Marcarla desde otro teléfono no la duplica', r.ok && r.filas.Revisiones[0].id === RV && !!r.reemplaza && leerTabla('Revisiones').length === 1, corto(r));
    r = llamar({ action: 'obs_anular', token: tI.token, id: O1, motivo: '' });
    ok('Anular pide motivo', !r.ok, corto(r));
    r = llamar({ action: 'obs_anular', token: tI.token, id: O2, motivo: 'No corresponde' });
    ok('La ITO no anula la observación de otra persona', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'visita_guardar', token: tI.token, visita: { id: V1, estado: 'cerrada' } });
    ok('La ITO a cargo cierra su visita', r.ok && r.filas.Recepciones[0].estado === 'cerrada' && r.filas.Recepciones[0].cerrada_por === 'ito.prueba' + D, corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(Utilities.getUuid(), { capturada_en: iso(new Date(Date.now() + 60000)) }) });
    ok('Con la visita cerrada no entran observaciones nuevas', !r.ok, corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(Utilities.getUuid(), { capturada_en: iso(new Date(Date.now() - 3600000)) }) });
    ok('Pero sí las capturadas sin señal antes del cierre', r.ok && r.filas.Observaciones[0].correlativo === 'OBS-ZZ-SALUD-0003', corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O1, { nuevo: false, descripcion: 'Otro cambio' }) });
    ok('Con la visita cerrada la ITO ya no edita', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'visita_guardar', token: tI.token, visita: { id: V1, estado: 'abierta' } });
    ok('Solo el administrador del proyecto reabre una visita', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'obs_anular', token: tA.token, id: O1, motivo: 'Duplicada' });
    ok('El administrador anula con motivo aunque la visita esté cerrada', r.ok && r.filas.Observaciones[0].estado === 'Anulada' && r.filas.Observaciones[0].motivo_anulacion === 'Duplicada', corto(r));
    r = llamar({ action: 'visita_guardar', token: tA.token, visita: { id: V1, estado: 'abierta' } });
    ok('El administrador reabre la visita', r.ok && r.filas.Recepciones[0].estado === 'abierta', corto(r));
    const V2 = Utilities.getUuid();
    r = llamar({ action: 'visita_guardar', token: tA.token, visita: { id: V2, proyecto: P1, tipo: 'R1 · Segunda revisión' } });
    ok('La segunda visita recibe el n.º 2', r.ok && r.filas.Recepciones[0].n_visita === 2, corto(r));
    r = llamar({ action: 'sync', token: tI.token, since: 0, epoca: 'prueba' });
    ok('La ITO recibe visitas, observaciones, fotos y revisiones de su proyecto', r.ok && r.tablas.Recepciones.length === 2 && r.tablas.Observaciones.length === 3 && r.tablas.Fotos.length === 1 && r.tablas.Revisiones.length === 1, corto(r));

    /* 5. Borrar sin dejar registro (solo el administrador del proyecto). */
    const O3 = leerTabla('Observaciones').filter(function (x) { return x.correlativo === 'OBS-ZZ-SALUD-0003'; })[0].id;
    const deO1 = function (x) { return x.id === O1 || x.id === F1; };
    ok('Antes de borrar, el Registro tiene la observación y su foto', leerTabla('Registro').some(function (x) { return x.id === O1; }) && leerTabla('Registro').some(function (x) { return x.id === F1; }));
    r = llamar({ action: 'obs_borrar', token: tI.token, id: O1 });
    ok('La ITO no borra observaciones (puede anularlas)', !r.ok && r.kind === 'permiso' && !!buscar('Observaciones', O1), corto(r));
    const epocaAntes = prop('EPOCA');
    r = llamar({ action: 'obs_borrar', token: tA.token, id: O1 });
    ok('El administrador del proyecto borra una observación anulada con su foto', r.ok && !buscar('Observaciones', O1) && !leerTabla('Fotos').length, corto(r));
    ok('Sus archivos quedan en la papelera de Drive', DriveApp.getFileById(f1.archivo).isTrashed() && DriveApp.getFileById(f1.archivo_informe).isTrashed() && DriveApp.getFileById(f1.miniatura).isTrashed());
    ok('Y no queda ninguna línea suya en el Registro (tampoco del borrado)', !leerTabla('Registro').some(deO1) && !leerTabla('Registro').some(function (x) { return /borra/.test(x.accion); }));
    ok('Cambia la época: los teléfonos recargan todo', prop('EPOCA') !== epocaAntes);
    r = llamar({ action: 'sync', token: tI.token, since: 3, epoca: epocaAntes, proyectos: [P1] });
    ok('Al recargar, la observación y su foto ya no vienen', r.ok && r.reinicio === true && !(r.tablas.Observaciones || []).some(deO1) && !(r.tablas.Fotos || []).length && r.tablas.Observaciones.length === 2, corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O1, { nuevo: false, descripcion: 'Cambio sin señal' }) });
    ok('Un teléfono que tenía cambios de ella los descarta (borrado)', !r.ok && r.kind === 'borrado' && !buscar('Observaciones', O1), corto(r));
    r = llamar({ action: 'foto_subir', token: tI.token, foto: { id: Utilities.getUuid(), observacion: O1, orden: 2 }, grande: jpg, informe: jpg, mini: jpg });
    ok('Una foto pendiente de ella también se descarta', !r.ok && r.kind === 'borrado' && !leerTabla('Fotos').length, corto(r));
    r = llamar({ action: 'obs_anular', token: tI.token, id: O1, motivo: 'x' });
    ok('Y una anulación pendiente', !r.ok && r.kind === 'borrado', corto(r));
    r = llamar({ action: 'obs_borrar', token: tA.token, id: O1 });
    ok('Borrar dos veces no da error', r.ok && r.ya === true, corto(r));
    r = llamar({ action: 'obs_borrar', token: tA.token, id: O3 });
    ok('Al borrar la última (0003) su número queda libre', r.ok && buscar('Proyectos', P1).n_obs === 2, corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(Utilities.getUuid()) });
    ok('La siguiente vuelve a ser la 0003', r.ok && r.filas.Observaciones[0].correlativo === 'OBS-ZZ-SALUD-0003', corto(r));
    const O5 = Utilities.getUuid(), RV2 = Utilities.getUuid();
    r = llamar({ action: 'obs_guardar', token: tA.token, obs: obsP(O5, { recepcion: V2 }) });
    r = llamar({ action: 'revision_guardar', token: tA.token, revision: { id: RV2, recepcion: V2, ubicacion: urg.id, estado: 'revisada' } });
    r = llamar({ action: 'visita_borrar', token: tI.token, id: V2 });
    ok('La ITO no borra visitas', !r.ok && r.kind === 'permiso' && !!buscar('Recepciones', V2), corto(r));
    r = llamar({ action: 'visita_borrar', token: tA.token, id: V2 });
    ok('El administrador borra una visita con sus observaciones y unidades revisadas', r.ok && r.observaciones === 1 && !buscar('Recepciones', V2) && !buscar('Observaciones', O5) && !buscar('Revisiones', RV2) && !!buscar('Recepciones', V1), corto(r));
    ok('Su número de visita y el de su observación quedan libres', buscar('Proyectos', P1).n_vis === 1 && buscar('Proyectos', P1).n_obs === 3);
    ok('Y no queda nada suyo en el Registro', !leerTabla('Registro').some(function (x) { return x.id === V2 || x.id === O5 || x.id === RV2; }));
    r = llamar({ action: 'visita_guardar', token: tA.token, visita: { id: V2, estado: 'cerrada' } });
    ok('Un cierre pendiente de la visita borrada se descarta', !r.ok && r.kind === 'borrado' && !buscar('Recepciones', V2), corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(Utilities.getUuid(), { recepcion: V2 }) });
    ok('Una observación nueva capturada sin señal en esa visita se descarta', !r.ok && r.kind === 'borrado', corto(r));
    r = llamar({ action: 'revision_guardar', token: tI.token, revision: { id: Utilities.getUuid(), recepcion: V2, ubicacion: urg.id, estado: 'revisada' } });
    ok('Y una unidad revisada pendiente', !r.ok && r.kind === 'borrado', corto(r));
    r = llamar({ action: 'visita_guardar', token: tA.token, visita: { id: Utilities.getUuid(), proyecto: P1, tipo: 'R1 · Segunda revisión' } });
    ok('La visita siguiente vuelve a ser la n.º 2', r.ok && r.filas.Recepciones[0].n_visita === 2, corto(r));

    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: 'ito.prueba' + D, rol: 'ito', estado: 'inactivo' } });
    r = llamar({ action: 'sync', token: tI.token, since: v1, epoca: 'prueba', proyectos: [P1] });
    ok('Al quitar a la ITO del proyecto, deja de verlo', r.ok && r.proyectos.length === 0, corto(r));

    r = llamar({ action: 'usuario_guardar', token: tJ.token, usuario: { correo: 'jefe.prueba' + D, perfil: 'usuario' } });
    ok('No se puede quitar al último administrador general', !r.ok, corto(r));
    r = llamar({ action: 'usuario_guardar', token: tA.token, usuario: { correo: 'ito.prueba' + D, perfil: 'admin' } });
    ok('Solo el administrador general cambia perfiles globales', !r.ok && r.kind === 'permiso');
    r = llamar({ action: 'sesiones_revocar', token: tJ.token, correo: 'lector.prueba' + D });
    r = llamar({ action: 'sync', token: tL.token, since: 0 });
    ok('Sesión cerrada por el administrador ya no lee', !r.ok && r.kind === 'sesion', corto(r));
    r = llamar({ action: 'usuario_guardar', token: tJ.token, usuario: { correo: 'adm.prueba' + D, estado: 'inactivo' } });
    r = llamar({ action: 'sync', token: tA.token, since: 0 });
    ok('Cuenta desactivada ya no lee', !r.ok && r.kind === 'sesion', corto(r));

    const tJ2 = crearSesion('jefe.prueba' + D, 'pruebas 2'); terminar();
    llamar({ action: 'salir', token: tJ2.token });
    r = llamar({ action: 'sync', token: tJ2.token, since: 0 });
    ok('Después de salir, el token no sirve', !r.ok && r.kind === 'sesion');
    r = llamar({ action: 'sync', token: tJ.token, since: 0 });
    ok('La otra sesión sigue activa y el administrador general recibe la Biblioteca', r.ok && r.tablas.Catalogos.some(function (c) { return c.ambito === 'gip'; }));

    const reg = leerTabla('Registro');
    ok('Registro anota con correo y hora', reg.some(function (x) { return x.accion === 'proyecto creado' && x.correo === 'jefe.prueba' + D; }) && reg.some(function (x) { return x.accion === 'participante agregado'; }));
    CTX = contexto(); actualizarResumen(true);
    ok('La hoja Resumen se reescribe sin errores', true);
  } catch (e) {
    ok('Recorrido completo', false, e && e.stack || e);
  } finally {
    PRUEBA = null; ENC = {}; LIBRO = null; MEMO = {};
    try { tmp.setTrashed(true); } catch (e) { /* se puede borrar a mano */ }
    try { DriveApp.getFileById(ss.getId()).setTrashed(true); } catch (e) { /* idem */ }
  }

  const malas = res.filter(function (x) { return x.charAt(0) === '✗'; }).length;
  Logger.log(res.join('\n'));
  Logger.log(malas ? malas + ' prueba(s) fallaron.' : 'Todas las pruebas pasaron (' + res.length + ').');
  if (malas) throw new Error(malas + ' prueba(s) fallaron. Revise el registro de ejecución.');
  return res;
}
