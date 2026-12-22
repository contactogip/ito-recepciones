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

const PERFILES = ['admin', 'lectura', 'usuario', 'externo'];     // «externo»: correo que no es @gip.cl; solo lectura en los proyectos donde lo invitan (salvo EXTERNOS_ITO)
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

/**
 * Deja como tipos de visita los de la Biblioteca GIP (TIPOS_VISITA: R0, R1, R2, RF y Recepción Provisoria) en la
 * Biblioteca y en todos los proyectos. Ejecútela una vez desde el editor después de actualizar el código.
 * Los demás tipos quedan quitados (activo = no) y las visitas ya creadas conservan el suyo. Si se repite, no duplica.
 */
function actualizarTiposVisita() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    CTX = contexto();
    const n = aplicarTiposVisita('actualización de tipos de visita');
    if (n) registrar('actualización', 'tipos de visita', 'Catalogos', '', TIPOS_VISITA.join(', ') + ' · ' + n + ' fila(s)');
    terminar();
    Logger.log(n ? 'Tipos de visita actualizados: ' + n + ' fila(s) del catálogo.' : 'Los tipos de visita ya estaban al día.');
    return n;
  } finally { lock.releaseLock(); }
}

function aplicarTiposVisita(quien) {
  const cat = leerTabla('Catalogos').filter(function (c) { return c.tipo === 'recepcion'; });
  const ambitos = { gip: 1 };
  leerTabla('Proyectos').forEach(function (p) { ambitos[p.id] = 1; });
  cat.forEach(function (c) { ambitos[c.ambito] = 1; });
  const filas = [];
  Object.keys(ambitos).forEach(function (a) {
    /* La plantilla de cada tipo de proyecto ya no trae tipos propios: los da la Base GIP. */
    const lista = a.indexOf('tipo:') === 0 ? [] : TIPOS_VISITA, deA = cat.filter(function (c) { return c.ambito === a; }), usados = {};
    lista.forEach(function (nombre, i) {
      const k = claveTexto(nombre), orden = 100 + (i + 1) * 10;   // el mismo orden que la copia desde la Biblioteca
      const x = deA.filter(function (c) { return !usados[c.id] && claveTexto(c.nombre) === k; }).sort(function (p, q) { return (p.activo === 'no') - (q.activo === 'no'); })[0];
      if (x) {
        usados[x.id] = 1;
        if (x.nombre !== nombre || x.activo === 'no' || Number(x.orden) !== orden) filas.push({ id: x.id, nombre: nombre, orden: orden, activo: 'si' });
      } else {
        filas.push({ id: Utilities.getUuid(), ambito: a, tipo: 'recepcion', nombre: nombre, partida: '', valor: '', orden: orden, activo: 'si' });
      }
    });
    deA.forEach(function (c) { if (!usados[c.id] && c.activo !== 'no') filas.push({ id: c.id, activo: 'no' }); });
  });
  if (filas.length) guardarFilas('Catalogos', filas, quien);
  return filas.length;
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

/**
 * Perfil de la persona en un proyecto: «admin», «ito», «lectura» o null si no participa.
 * Una persona externa (correo que no es @gip.cl) solo puede tener «lectura», y solo donde la invitaron; la excepción
 * son los correos externos de la propiedad EXTERNOS_ITO, que pueden ser «ito» donde el administrador del proyecto
 * los nombre así (nunca administrador).
 */
function rolEn(u, proyectoId) {
  const externo = esExterno(u);
  if (!externo && u.perfil === 'admin') return 'admin';
  const p = participantes().filter(function (x) { return x.proyecto === proyectoId && x.correo === u.correo && x.estado === 'activo'; })[0];
  if (p) return externo ? (p.rol === 'ito' && esItoExterno(u.correo) ? 'ito' : 'lectura') : p.rol;
  return !externo && u.perfil === 'lectura' ? 'lectura' : null;
}
function esExterno(u) { return !u || u.perfil === 'externo' || !esCorreoGip(u.correo); }
/** Correos externos autorizados por GIP para ser ITO residente (propiedad del script EXTERNOS_ITO, separados por coma, espacio o línea). */
function itoExternos() {
  return String(prop('EXTERNOS_ITO') || '').split(/[\s,;]+/).map(normCorreo).filter(function (c) { return esCorreo(c) && !esCorreoGip(c); });
}
function esItoExterno(correo) { return itoExternos().indexOf(normCorreo(correo)) >= 0; }
/** Lo que la app necesita saber de EXTERNOS_ITO: el equipo GIP, la lista (para el formulario de participantes); un externo, solo si es él. */
function itoExternosPara(u) {
  if (!esExterno(u)) return itoExternos();
  return esItoExterno(u.correo) ? [u.correo] : [];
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
  obs_verificar:        { escribe: true, fn: accObsVerificar },
  obs_borrar:           { escribe: true, fn: accObsBorrar },
  visita_borrar:        { escribe: true, fn: accVisitaBorrar },
  revision_guardar:     { escribe: true, fn: accRevisionGuardar },
  foto_subir:           { fn: accFotoSubir },        // crea los archivos sin candado y toma el candado solo para anotar la fila
  foto_ver:             { fn: accFotoVer },
  informe_generar:      { fn: accInformeGenerar },     // toma el candado solo para el correlativo y para anotar el resultado
  informe_descargar:    { fn: accInformeDescargar },
  informe_borrar:       { escribe: true, fn: accInformeBorrar },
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
    registrar(g.correo, 'ingreso rechazado', 'Usuarios', g.correo, (u ? 'Cuenta ' + u.estado : 'Sin alta') + (g.externo ? ' · externo' : ''));
    return {
      ok: false, kind: 'sin_acceso', correo: g.correo, nombre: g.nombre, externo: g.externo,
      pendiente: !!(u && u.estado === 'pendiente'),
      msg: u && u.estado === 'inactivo' ? 'Su cuenta está desactivada. Consulte al administrador.'
        : g.externo ? 'Este correo no está invitado a ningún proyecto. Pídale al administrador del proyecto que lo agregue como participante.'
        : 'Su cuenta aún no tiene acceso. Solicítelo al administrador.'
    };
  }
  /* Un correo que no es @gip.cl siempre es «externo», aunque alguien haya editado la planilla a mano. */
  if (g.externo && u.perfil !== 'externo') u = guardarFilas('Usuarios', [{ correo: u.correo, perfil: 'externo' }], u.correo)[0];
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
  if (g.externo) fallar('Las personas externas a GIP no piden acceso: las invita el administrador del proyecto.', { kind: 'externo' });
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

/**
 * Verifica el token de Google: firma (vía tokeninfo), destinatario, emisor, vigencia y correo verificado.
 * Un correo @gip.cl debe venir de la cuenta de Google de GIP (hd = gip.cl). Cualquier otro correo es «externo»:
 * solo entra si un administrador de proyecto lo invitó, y solo con perfil de lectura.
 */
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
  const correo = normCorreo(t.email), deGip = esCorreoGip(correo);
  if (!esCorreo(correo)) { contarFallo(); fallar('El ingreso con Google no trae un correo válido.'); }
  if (deGip && t.hd !== DOMINIO) { contarFallo(); fallar('Las cuentas @' + DOMINIO + ' deben ingresar con la cuenta de Google de GIP.', { kind: 'dominio' }); }
  return { correo: correo, nombre: String(t.name || '').slice(0, 80), externo: !deGip };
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
  return Object.assign({}, u, { hash: h }, esCorreoGip(u.correo) ? {} : { perfil: 'externo' });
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
  if (!reinicio && since > 0 && since === m.v) return { ok: true, v: m.v, epoca: m.epoca, same: true, itoExternos: itoExternosPara(u) };

  const proyectos = tablaPequena('Proyectos');
  const vis = proyectos.filter(function (x) { return rolEn(u, x.id); }).map(function (x) { return x.id; });
  const visSet = {}, nuevosSet = {};
  vis.forEach(function (id) { visSet[id] = 1; });
  const conocidos = since > 0 && Array.isArray(p.proyectos) ? p.proyectos.map(String) : [];
  const nuevos = since > 0 ? vis.filter(function (id) { return conocidos.indexOf(id) < 0; }) : [];
  nuevos.forEach(function (id) { nuevosSet[id] = 1; });
  const pasa = function (x, campo) { return x.v > since || !!nuevosSet[x[campo]]; };

  /* Una persona externa ve, de las demás, solo al equipo GIP de sus proyectos (no a otros externos). */
  const externo = esExterno(u);
  let quienes = null;
  if (externo) {
    quienes = {}; quienes[u.correo] = 1;
    participantes().forEach(function (x) { if (visSet[x.proyecto] && x.estado === 'activo' && esCorreoGip(x.correo)) quienes[x.correo] = 1; });
  }
  const tablas = {};
  SINCRONIZA.forEach(function (n) {
    /* Si a la planilla le falta una hoja nueva (se actualizó el código sin volver a ejecutar setup()), se omite. */
    if (!libro().getSheetByName(n)) return;
    let filas;
    if (n === 'Usuarios') {
      filas = tablaPequena(n).filter(function (x) { return quienes ? quienes[x.correo] && (x.v > since || nuevos.length) : x.v > since; }).map(function (x) { return usuarioPublico(x, u); }).filter(Boolean);
    } else if (n === 'Proyectos') {
      filas = proyectos.filter(function (x) { return visSet[x.id] && pasa(x, 'id'); });
    } else if (n === 'Catalogos') {
      /* La Biblioteca GIP solo la recibe el administrador general. */
      filas = filasDesde(n, nuevos.length ? 0 : since).filter(function (x) {
        return esIdProyecto(x.ambito) ? visSet[x.ambito] && pasa(x, 'ambito') : u.perfil === 'admin' && x.v > since;
      });
    } else {
      const base = PEQUENAS[n] ? tablaPequena(n) : filasDesde(n, nuevos.length ? 0 : since);
      filas = base.filter(function (x) { return visSet[x.proyecto] && pasa(x, 'proyecto') && (n !== 'Participantes' || !externo || esCorreoGip(x.correo) || x.correo === u.correo); });
    }
    if (filas.length) tablas[n] = filas.map(function (x) { return salida(n, x); });
  });
  return { ok: true, v: m.v, epoca: m.epoca, reinicio: reinicio, proyectos: vis, yo: usuarioPublico(usuario(u.correo), u), tablas: tablas, itoExternos: itoExternosPara(u), hora: iso(new Date()) };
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

/**
 * El administrador del proyecto da o quita acceso a una persona en su proyecto. Las de GIP (@gip.cl) pueden
 * ser administrador, ITO o lectura; las externas (mandante, asesores…), solo lectura, salvo las autorizadas en
 * EXTERNOS_ITO, que pueden ser también ITO residente.
 */
function accParticipanteGuardar(p, u) {
  const x = p.participante || {}, pr = proyectoExistente(x.proyecto);
  exigirRol(u, pr.id, ['admin']);
  const correo = normCorreo(x.correo);
  if (!esCorreo(correo)) fallar('Escriba un correo válido.');
  if (ROLES_PROYECTO.indexOf(x.rol) < 0) fallar('Elija el perfil en el proyecto.');
  const estado = x.estado === 'inactivo' ? 'inactivo' : 'activo';
  const externo = !esCorreoGip(correo);
  if (externo && x.rol !== 'lectura') {
    if (!esItoExterno(correo)) fallar('Las personas externas a GIP solo pueden tener perfil de lectura. Para que ' + correo + ' sea ITO residente, el administrador general debe autorizar ese correo.');
    if (x.rol !== 'ito') fallar('Una persona externa a GIP puede ser ITO residente o lectura, pero no administrador del proyecto.');
  }
  if (externo && estado === 'activo' && !usuario(correo) && !txt(x.nombre, 80)) fallar('Escriba el nombre de la persona.');
  const prev = participantes().filter(function (y) { return y.proyecto === pr.id && y.correo === correo; })[0];
  if (prev && prev.rol === 'admin' && prev.estado === 'activo' && (x.rol !== 'admin' || estado !== 'activo') && u.perfil !== 'admin') {
    const otros = participantes().filter(function (y) { return y.proyecto === pr.id && y.rol === 'admin' && y.estado === 'activo' && y.correo !== correo; });
    if (!otros.length) fallar('El proyecto debe tener al menos un administrador. Nombre a otra persona antes de cambiar este perfil.');
  }
  const out = agregarParticipante(pr.id, correo, x.nombre, x.rol, estado, u.correo, x.organizacion);
  const txtRol = { admin: 'administrador del proyecto', ito: externo ? 'ITO residente (externo)' : 'ITO residente', lectura: externo ? 'lectura (externo)' : 'lectura' }[x.rol];
  registrar(u.correo, estado === 'activo' ? (prev ? 'participante editado' : 'participante agregado') : 'participante quitado', 'Participantes', correo, pr.codigo + ' · ' + txtRol);
  if (p.avisar && estado === 'activo' && !(prev && prev.estado === 'activo')) avisarAcceso(correo, pr, x.rol, u);
  return { ok: true, filas: salidaTablas(out) };
}

/**
 * Agrega o actualiza un participante. Si la persona no tiene cuenta en la app, se le crea: perfil «usuario»
 * si es de GIP, «externo» si no (su organización queda en «cargo»).
 */
function agregarParticipante(proyectoId, correo, nombre, rol, estado, quien, organizacion) {
  const out = {};
  const usr = usuario(correo), nom = txt(nombre, 80), org = txt(organizacion, 80), externo = !esCorreoGip(correo);
  if (!usr) {
    out.Usuarios = guardarFilas('Usuarios', [{ correo: correo, nombre: nom, cargo: org, perfil: externo ? 'externo' : 'usuario', estado: 'activo', notas: '' }], quien);
  } else if (externo && usr.perfil !== 'externo') {
    out.Usuarios = guardarFilas('Usuarios', [{ correo: correo, perfil: 'externo' }], quien);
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
  if (!esCorreoGip(correo)) {
    const ito = rol === 'ito' && esItoExterno(correo);
    enviarAviso(correo, 'Invitación al proyecto ' + pr.codigo + ' · ' + pr.nombre + ' · GIP',
      (quien.nombre || quien.correo) + ', de GIP Gestión Integral de Proyectos, ' + (ito
        ? 'lo agregó como ITO residente del proyecto ' + pr.codigo + ' · ' + pr.nombre + ' en ITO Recepciones: podrá crear visitas, registrar observaciones con fotos (también sin señal), verificar levantamientos y generar informes PDF y Excel.\n\n'
        : 'lo invitó a consultar el proyecto ' + pr.codigo + ' · ' + pr.nombre + ' en ITO Recepciones: observaciones de recepción, fotos, avance e informes PDF. Su acceso es de solo lectura.\n\n') +
      'Para entrar:\n1. Abra ' + appUrl() + '\n2. Toque «Acceder con Google» y elija la cuenta de este mismo correo: ' + correo + '\n\n' +
      'Si este correo aún no es una cuenta de Google, puede crearla gratis sin cambiar de correo: entre a https://accounts.google.com/signup ' +
      'y elija «Usar mi dirección de correo electrónico actual».\n\nEn el teléfono, puede instalar la app en la pantalla de inicio.');
    return;
  }
  const txtRol = { admin: 'administrador del proyecto', ito: 'ITO residente', lectura: 'consulta (solo lectura)' }[rol];
  enviarAviso(correo, 'Acceso al proyecto ' + pr.codigo + ' · ' + APP,
    (quien.nombre || quien.correo) + ' le dio acceso al proyecto ' + pr.codigo + ' · ' + pr.nombre + ' como ' + txtRol + '.\n\n' +
    'Entre con su cuenta @' + DOMINIO + ' en ' + appUrl() + '\n\nEn el teléfono, puede instalar la app en la pantalla de inicio.');
}

/* ---------- personas (administrador general) ---------- */

function accUsuarioGuardar(p, u) {
  const x = p.usuario || {}, correo = normCorreo(x.correo);
  if (!esCorreo(correo)) fallar('Escriba un correo válido.');
  const prev = usuario(correo), externo = !esCorreoGip(correo);
  const perfil = externo ? 'externo' : PERFILES.indexOf(x.perfil) >= 0 ? x.perfil : (prev ? prev.perfil : 'usuario');
  if (externo && x.perfil && x.perfil !== 'externo') fallar('Las personas externas a GIP solo pueden tener perfil de lectura en los proyectos donde las inviten.');
  if (!externo && perfil === 'externo') fallar('El perfil externo es solo para correos que no son @' + DOMINIO + '.');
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
    if (prev && prev.estado === 'Cerrada' && rol !== 'admin' && cambiaAlgo(prev, datos)) fallar('La observación ' + prev.correlativo + ' ya está levantada (cerrada). Para cambiarla, primero hay que reabrirla.', { kind: 'permiso' });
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

/*
 * Verificación en una revisión siguiente (R0 → R1 → R2 → RF): en una visita posterior y abierta, la ITO revisa las
 * observaciones que siguen pendientes de visitas anteriores. Las que se levantaron se cierran («Levantada»: estado
 * Cerrada, con la visita donde se verificó en recepcion_verif). Las demás siguen pendientes con su mismo número y
 * pasan solas al listado de la visita nueva. Cualquier ITO del proyecto o el administrador puede levantarlas.
 * p: { id, levantada: true|false, recepcion, comentario }. levantada = false deshace (reabre): quien la levantó
 * mientras esa visita sigue abierta, o el administrador siempre.
 */
function accObsVerificar(p, u) {
  const prev = buscar('Observaciones', String(p.id || ''));
  if (!prev && fueBorrado(p.id)) yaBorrado('esta observación');
  if (!prev) fallar('La observación aún no llega al servidor. Se reintentará.', { kind: 'espera' });
  const pr = proyectoExistente(prev.proyecto);
  const rol = exigirRol(u, pr.id, ['admin', 'ito']);
  const salidaObs = function (rs) { return { ok: true, filas: { Observaciones: rs.map(function (r) { return salida('Observaciones', r); }) } }; };
  if (prev.estado === 'Anulada') fallar('La observación ' + prev.correlativo + ' está anulada.');
  if (p.levantada === false || p.levantada === 'no') {
    if (prev.estado !== 'Cerrada') return salidaObs([prev]);
    const vc = buscar('Recepciones', prev.recepcion_verif);
    if (rol !== 'admin' && !(prev.cerrada_por === u.correo && vc && vc.estado === 'abierta')) {
      fallar('Solo quien la marcó como levantada (con esa visita abierta) o el administrador del proyecto pueden reabrirla.', { kind: 'permiso' });
    }
    const res = guardarFilas('Observaciones', [{ id: prev.id, estado: 'Abierta', cerrada_por: '', cerrada_en: '', recepcion_verif: '' }], u.correo);
    /* Las fotos del levantamiento se quitan (quedan en Drive y en el registro, pero ya no se muestran). */
    const lev = leerTabla('Fotos').filter(function (f) { return f.observacion === prev.id && f.tipo === 'levantamiento' && f.estado !== 'quitada'; });
    const fs = lev.length ? guardarFilas('Fotos', lev.map(function (f) { return { id: f.id, estado: 'quitada' }; }), u.correo) : [];
    registrar(u.correo, 'observación reabierta', 'Observaciones', prev.id, prev.correlativo + (vc ? ' · visita ' + vc.n_visita : ''));
    const out = salidaObs(res);
    if (fs.length) out.filas.Fotos = fs.map(function (f) { return salida('Fotos', f); });
    return out;
  }
  const vis = buscar('Recepciones', String(p.recepcion || ''));
  if (!vis && fueBorrado(p.recepcion)) yaBorrado('la visita donde se verificó');
  if (!vis) fallar('La visita aún no llega al servidor. Se reintentará.', { kind: 'espera' });
  if (vis.proyecto !== pr.id) fallar('La visita es de otro proyecto.');
  if (prev.estado === 'Cerrada') {
    if (prev.recepcion_verif === vis.id) return salidaObs([prev]);
    fallar('La observación ' + prev.correlativo + ' ya se levantó en otra visita.');
  }
  const va = buscar('Recepciones', prev.recepcion);
  if (!va || !(Number(va.n_visita) < Number(vis.n_visita))) fallar('Una observación se levanta en una visita posterior a la que la registró.');
  if (vis.estado !== 'abierta') fallar('La visita ' + vis.n_visita + ' ya está cerrada. Pídale al administrador del proyecto que la reabra.');
  const comentario = txt(p.comentario, 300);
  const cambio = { id: prev.id, estado: 'Cerrada', cerrada_por: u.correo, cerrada_en: iso(new Date()), recepcion_verif: vis.id };
  if (comentario) cambio.ultimo_comentario = comentario;
  const res = guardarFilas('Observaciones', [cambio], u.correo);
  registrar(u.correo, 'observación levantada', 'Observaciones', prev.id, prev.correlativo + ' · visita ' + vis.n_visita + (comentario ? ' · ' + comentario : ''));
  return salidaObs(res);
}

/* ---------- borrar sin dejar registro (el administrador del proyecto, o la ITO lo suyo con la visita abierta) ---------- */

/*
 * Anular deja la observación tachada, con su historia. Borrar la quita por completo (para pruebas y errores).
 * El administrador del proyecto borra cualquier observación o visita. La ITO residente borra sus propias observaciones
 * mientras la visita sigue abierta, y una visita que ella creó si sigue abierta y todo lo registrado en ella es suyo.
 *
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
function yaBorrado(que) { fallar('Se borró ' + que + '. Se quita de este teléfono.', { kind: 'borrado' }); }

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

/** Quita del Registro los levantamientos y reaperturas hechos en una visita: «OBS-‹código›-… · visita N» en el detalle. */
function quitarRegistroDeVerificaciones(codigo, nVisita) {
  if (!nVisita || !codigo) return;
  const sh = hoja('Registro'), last = sh.getLastRow();
  if (last < 2) return;
  const acc = { 'observación levantada': 1, 'observación reabierta': 1 }, re = new RegExp('· visita ' + Number(nVisita) + '( ·|$)'), nums = [];
  sh.getRange(2, 3, last - 1, 4).getValues().forEach(function (r, i) { if (acc[String(r[0])] && String(r[3]).indexOf('OBS-' + codigo + '-') === 0 && re.test(String(r[3]))) nums.push(i + 2); });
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

/** Si los últimos n.º de observación, de visita o de informe quedaron sin uso, se liberan. Nunca sube un contador. */
function liberarNumeros(pid, quien) {
  const pr = proyectoFresco(pid);
  let maxObs = 0, maxVis = 0;
  leerTabla('Observaciones').forEach(function (o) {
    const m = o.proyecto === pid && String(o.correlativo).match(/-(\d+)$/);
    if (m) maxObs = Math.max(maxObs, Number(m[1]));
  });
  leerTabla('Recepciones').forEach(function (v) { if (v.proyecto === pid) maxVis = Math.max(maxVis, Number(v.n_visita) || 0); });
  let maxInf = 0;
  leerTabla('Informes').forEach(function (r) {
    const m = r.proyecto === pid && String(r.correlativo).match(/-(\d+)$/);
    if (m) maxInf = Math.max(maxInf, Number(m[1]));
  });
  const f = { id: pid };
  if (maxObs < (Number(pr.n_obs) || 0)) f.n_obs = maxObs;
  if (maxVis < (Number(pr.n_vis) || 0)) f.n_vis = maxVis;
  if (maxInf < (Number(pr.n_inf) || 0)) f.n_inf = maxInf;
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
  const rol = rolEn(u, prev.proyecto);
  if (rol !== 'admin') {
    const vis = buscar('Recepciones', prev.recepcion);
    if (rol !== 'ito' || prev.creado_por !== u.correo || !vis || vis.estado !== 'abierta') {
      fallar('La ITO solo borra sus propias observaciones mientras la visita sigue abierta. El administrador del proyecto puede borrar siempre.', { kind: 'permiso' });
    }
  }
  const ids = borrarObservaciones([prev]);
  cerrarBorrado(prev.proyecto, u, ids, [prev.id]);
  return { ok: true, borrados: ids };
}

/** Borra una visita con todas sus observaciones, fotos y unidades revisadas, sin dejar registro. */
function accVisitaBorrar(p, u) {
  const id = String(p.id || '');
  const vis = buscar('Recepciones', id);
  if (!vis) { if (fueBorrado(id)) return { ok: true, ya: true }; fallar('La visita no está en el servidor.'); }
  const rol = rolEn(u, vis.proyecto);
  const todas = leerTabla('Observaciones');
  const obs = todas.filter(function (o) { return o.recepcion === id; });
  const revs = leerTabla('Revisiones').filter(function (r) { return r.recepcion === id; });
  /* Observaciones de visitas anteriores que se levantaron en esta: vuelven a quedar pendientes. */
  const levantadas = todas.filter(function (o) { return o.recepcion !== id && o.recepcion_verif === id && o.estado === 'Cerrada'; });
  if (rol !== 'admin') {
    const ajeno = obs.concat(revs).some(function (x) { return x.creado_por !== u.correo; }) || levantadas.some(function (o) { return o.cerrada_por !== u.correo; });
    if (rol !== 'ito' || vis.creado_por !== u.correo || vis.estado !== 'abierta' || ajeno) {
      fallar('La ITO solo borra una visita que ella creó, mientras sigue abierta y si todo lo registrado en ella es suyo. El administrador del proyecto puede borrar cualquier visita.', { kind: 'permiso' });
    }
  }
  let ids = borrarObservaciones(obs).concat(revs.map(function (r) { return r.id; }), [id]);
  if (levantadas.length) {
    const set = {};
    levantadas.forEach(function (o) { set[o.id] = 1; });
    const fotosLev = leerTabla('Fotos').filter(function (f) { return set[f.observacion] && f.tipo === 'levantamiento'; });
    fotosLev.forEach(function (f) { [f.archivo, f.archivo_informe, f.miniatura].forEach(function (a) { if (a) { try { botar(DriveApp.getFileById(a)); } catch (e) { /* ya no estaba */ } } }); cDel('FM_' + f.id); });
    quitarFilas('Fotos', fotosLev.map(function (f) { return f._fila; }));
    ids = ids.concat(fotosLev.map(function (f) { return f.id; }));
    guardarFilas('Observaciones', levantadas.map(function (o) { return { id: o.id, estado: 'Abierta', cerrada_por: '', cerrada_en: '', recepcion_verif: '' }; }), u.correo);
  }
  quitarRegistroDeVerificaciones(proyectoExistente(vis.proyecto).codigo, vis.n_visita);
  quitarFilas('Revisiones', revs.map(function (r) { return r._fila; }));
  quitarFilas('Recepciones', [vis._fila]);
  cerrarBorrado(vis.proyecto, u, ids, [id].concat(obs.map(function (o) { return o.id; })));
  return { ok: true, borrados: ids, observaciones: obs.length, reabiertas: levantadas.length };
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
    /* Mientras se creaban los archivos, alguien pudo borrar la observación. */
    if (!buscar('Observaciones', ob.id)) { archivos.forEach(botar); return { ok: false, kind: 'borrado', msg: 'Se borró la observación de esta foto. Se quita de este teléfono.' }; }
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

/* ================================================================ informes PDF */

/*
 * El informe se arma en el servidor: compartido.js calcula las cifras (las mismas del dashboard de la app)
 * y el HTML; Google lo convierte a PDF, que queda en Drive › Informes › ‹código› con su correlativo
 * INF-‹código›-0001. El correlativo se reserva con el candado; lo lento (leer fotos y convertir) va sin candado.
 * Si algo falla, se quita la fila y el número vuelve a quedar libre.
 * Tipos: recinto (una unidad, de una visita o de todas), consolidado (con o sin fotos) y resumen (solo cifras).
 * El consolidado y el resumen admiten un sector (por ejemplo, un piso).
 * Las fotos van en su tamaño miniatura (480 px): el informe pone varias observaciones por hoja y así pesa poco.
 */
const INFORME_FOTOS_MAX = 150;       // más fotos que esto: una sola foto por observación

function carpetaInformes(pr) {
  if (pr.carpeta_informes) { try { return DriveApp.getFolderById(pr.carpeta_informes); } catch (e) { /* se vuelve a crear */ } }
  return subcarpeta(DriveApp.getFolderById(prop('CARPETA_INFORMES')), pr.codigo);
}

/** Todo lo del proyecto que necesita el informe. */
function tablasProyecto(pr) {
  const de = function (n) { return leerTabla(n).filter(function (x) { return x.proyecto === pr.id; }); };
  return {
    proyecto: pr, ubicaciones: de('Ubicaciones'), visitas: de('Recepciones'), obs: de('Observaciones'), fotos: de('Fotos'),
    revisiones: de('Revisiones'), empresas: tablaPequena('Empresas').filter(function (e) { return e.proyecto === pr.id; }),
    catalogos: leerTabla('Catalogos').filter(function (c) { return c.ambito === pr.id; }), usuarios: usuarios(), hoy: hoyTexto()
  };
}

/**
 * Fotos del informe, leídas de Drive (tamaño miniatura, 480 px, con su sello y marcas): { b64: { id: base64 } para el
 * PDF, blobs: { id: Blob } para el Excel }. Cada foto se lee una sola vez aunque vaya en los dos.
 * Con más de INFORME_FOTOS_MAX fotos, una sola foto por observación (en el PDF y en el Excel por separado).
 */
function fotosInforme(t, inf) {
  const recortar = function (lista, k, kd) {
    if (lista.length <= INFORME_FOTOS_MAX || !inf.detalle) return lista;
    const out = [];
    inf.detalle.forEach(function (g) { g.obs.forEach(function (o) { o[k] = (o[k] || []).slice(0, 1); o[kd] = (o[kd] || []).slice(0, 1); out.push.apply(out, o[k]); }); });
    return out;
  };
  inf.fotos = recortar(inf.fotos, 'fotos', 'dims');
  inf.fotosExcel = recortar(inf.fotosExcel || [], 'xfotos', 'xdims');
  const porId = {}, b64 = {}, blobs = {}, enPdf = {};
  t.fotos.forEach(function (f) { porId[f.id] = f; });
  inf.fotos.forEach(function (id) { enPdf[id] = true; });
  inf.fotos.concat(inf.fotosExcel).forEach(function (id) {
    const f = porId[id];
    if (!f || blobs[id]) return;
    const fid = f.miniatura || f.archivo_informe;
    try {
      blobs[id] = DriveApp.getFileById(fid).getBlob();
      if (enPdf[id]) b64[id] = Utilities.base64Encode(blobs[id].getBytes());
    } catch (e) { /* la foto ya no está en Drive */ }
  });
  return { b64: b64, blobs: blobs };
}

function accInformeGenerar(p, u) {
  const x = p.informe || {}, id = String(x.id || '');
  if (!esId(id)) fallar('Falta el id del informe.');
  const ya = buscar('Informes', id);
  if (ya && ya.estado === 'lista') return { ok: true, repetido: true, filas: { Informes: [salida('Informes', ya)] } };
  if (ya) fallar('Ese informe se está generando. Espere un momento.', { kind: 'espera' });
  const pr = proyectoExistente(x.proyecto);
  exigirRol(u, pr.id, ['admin', 'ito']);
  const t = tablasProyecto(pr);
  const quien = usuario(u.correo), emitido = iso(new Date());
  const op = { tipo: String(x.tipo || ''), recepcion: String(x.recepcion || ''), ubicacion: String(x.ubicacion || ''), fotos: x.fotos === 'si' ? 'si' : 'no', xlsxFotos: x.xlsxFotos === 'si' ? 'si' : 'no', grupo: String(x.grupo || ''), hoy: t.hoy, emitido: emitido, emisor: quien && quien.nombre || u.correo };
  /* Una app abierta desde antes del 07-12-2026 todavía ofrece «Informe de visita» y «Por empresa»: se le pide actualizarse. */
  if (!TIPOS_INFORME[op.tipo]) {
    fallar('Su app está desactualizada: el «Informe de visita» ahora es «Informe del recinto». Cierre la app por completo y vuelva a abrirla (en el computador, recargue la página) y genere el informe de nuevo.', { kind: 'actualizar' });
  }
  /* Primero se arma sin número: si falta algo, no se gasta un correlativo. */
  const inf = armarInforme(t, op);
  if (inf.error) fallar(inf.error);

  const lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, kind: 'busy', msg: 'El servidor está ocupado. Intente de nuevo en unos segundos.' }; }
  try {
    const n = (Number(proyectoFresco(pr.id).n_inf) || 0) + 1;
    inf.correlativo = 'INF-' + pr.codigo + '-' + String(n).padStart(4, '0');
    guardarFilas('Proyectos', [{ id: pr.id, n_inf: n }], u.correo);
    guardarFilas('Informes', [{
      id: id, correlativo: inf.correlativo, proyecto: pr.id, recepcion: op.tipo === 'recinto' ? op.recepcion : '', alcance: op.tipo,
      empresa: '', estado: 'generando', progreso: 0, pdf: '', xlsx: '', enviado_a: '', enviado_en: '',
      detalle: JSON.stringify({ titulo: inf.titulo, grupo: op.grupo, ubicacion: op.tipo === 'recinto' ? op.ubicacion : '', conFotos: inf.conFotos, xlsxFotos: inf.xlsxFotos })
    }], u.correo);
    terminar();
  } finally { lock.releaseLock(); }

  let archivo = null, falla = null, excel = null, fallaExcel = '', fotos = { b64: {}, blobs: {} }, nFotosExcel = 0;
  try {
    fotos = fotosInforme(t, inf);
    const html = htmlInforme(inf, fotos.b64, 'data:image/png;base64,' + LOGO_INFORME);
    const pdf = Utilities.newBlob(html, 'text/html', 'informe.html').getAs('application/pdf').setName(nombreInforme(inf));
    archivo = carpetaInformes(pr).createFile(pdf);
  } catch (e) { falla = e; }
  /* El informe del recinto y el consolidado llevan además un Excel para la constructora (con fotos si se pidió). Si fallara, el PDF sigue. */
  if (!falla && llevaExcel(inf.tipo)) {
    try {
      const bx = blobExcel(inf, fotos.blobs);
      nFotosExcel = bx.fotos;
      excel = carpetaInformes(pr).createFile(bx.blob);
    } catch (e) { fallaExcel = String(e && e.message || e); }
  }

  try { lock.waitLock(60000); } catch (e) { /* se intenta igual: la fila es de esta solicitud */ }
  try {
    const fila = buscar('Informes', id);
    if (falla || !archivo) {
      if (archivo) botar(archivo);
      if (excel) botar(excel);
      if (fila) quitarFilas('Informes', [fila._fila]);
      liberarNumeros(pr.id, u.correo);
      terminar();
      fallar('No se pudo generar el informe: ' + (falla && falla.message || falla) + '. Intente de nuevo; si se repite, elija un sector más chico.');
    }
    const res = guardarFilas('Informes', [{
      id: id, estado: 'lista', progreso: 100, pdf: archivo.getId(), xlsx: excel ? excel.getId() : '',
      detalle: JSON.stringify({ titulo: inf.titulo, grupo: op.grupo, ubicacion: op.tipo === 'recinto' ? op.ubicacion : '', conFotos: inf.conFotos, obs: inf.resumen.obs, levantadas: inf.resumen.levantadas || 0, unidades: inf.resumen.unidades, fotos: inf.fotos.length, bytes: archivo.getSize(), nombre: archivo.getName(),
        xlsxBytes: excel ? excel.getSize() : 0, xlsxNombre: excel ? excel.getName() : '', xlsxError: fallaExcel, xlsxFotos: !!inf.xlsxFotos, xlsxFotosN: excel ? nFotosExcel : 0 })
    }], u.correo);
    registrar(u.correo, 'informe generado', 'Informes', id, inf.correlativo + ' · ' + inf.titulo);
    terminar();
    return { ok: true, filas: { Informes: res.map(function (r) { return salida('Informes', r); }), Proyectos: [salida('Proyectos', proyectoFresco(pr.id))] } };
  } finally { lock.releaseLock(); }
}

/**
 * El Excel del informe como archivo: { blob, fotos }. Las partes de texto y el logo salen de partesXlsx (compartido.js);
 * las fotos son los archivos de Drive tal cual (JPEG). Se comprime con Utilities.zip: así un Excel con cientos de fotos
 * no pasa byte a byte por JavaScript.
 */
function blobExcel(inf, blobsFotos) {
  const ok = {};
  Object.keys(blobsFotos || {}).forEach(function (id) { ok[id] = true; });
  let n = 0;
  const partes = partesXlsx(inf, LOGO_INFORME, ok).map(function (p) {
    if (p.foto) { n++; return blobsFotos[p.foto].copyBlob().setName(p.ruta); }
    if (p.base64 != null) return Utilities.newBlob(Utilities.base64Decode(p.base64), 'image/png', p.ruta);
    return Utilities.newBlob(p.texto, 'application/xml', p.ruta);
  });
  return { blob: Utilities.zip(partes, nombreExcel(inf)).setContentType(XLSX_MIME), fotos: n };
}

/** Entrega el PDF o el Excel (base64) a quien participa en el proyecto, incluido el perfil de lectura. formato: 'pdf' (por defecto) o 'xlsx'. */
function accInformeDescargar(p, u) {
  const r = buscar('Informes', String(p.id || ''));
  if (!r) fallar('El informe no existe.');
  exigirRol(u, r.proyecto, ['admin', 'ito', 'lectura']);
  if (r.estado !== 'lista' || !r.pdf) fallar('El informe aún no está listo.');
  const xlsx = p.formato === 'xlsx';
  if (xlsx && !r.xlsx) fallar('Este informe no tiene Excel (solo lo llevan el informe del recinto y el consolidado generados desde el 11-12-2026).');
  let f;
  try { f = DriveApp.getFileById(xlsx ? r.xlsx : r.pdf); } catch (e) { fallar('El archivo del informe ya no está en Drive.'); }
  return { ok: true, nombre: f.getName(), tipo: xlsx ? XLSX_MIME : 'application/pdf', datos: Utilities.base64Encode(f.getBlob().getBytes()) };
}

/** Borra un informe (fila, PDF y Excel), sin dejar registro. Solo el administrador del proyecto. */
function accInformeBorrar(p, u) {
  const id = String(p.id || ''), r = buscar('Informes', id);
  if (!r) { if (fueBorrado(id)) return { ok: true, ya: true }; fallar('El informe no está en el servidor.'); }
  if (rolEn(u, r.proyecto) !== 'admin') fallar('Solo el administrador del proyecto borra informes.', { kind: 'permiso' });
  [r.pdf, r.xlsx].filter(Boolean).forEach(function (fid) { try { botar(DriveApp.getFileById(fid)); } catch (e) { /* ya no estaba */ } });
  quitarFilas('Informes', [r._fila]);
  cerrarBorrado(r.proyecto, u, [id], [id]);
  return { ok: true };
}

/* Logo GIP (PNG en escala de grises, 420 px) para el encabezado del informe. */
const LOGO_INFORME = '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';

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
function esCorreo(s) { return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(s || '')) && String(s).length <= 120; }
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
  const gExt = validarGoogle(con({ email: 'Ana@Gmail.com', hd: undefined }), 'cid', Date.now());
  ok('Google: una cuenta que no es ' + D + ' se acepta como externa', gExt.externo === true && gExt.correo === 'ana@gmail.com');
  const eDom = falla(function () { validarGoogle(con({ email: 'ana' + D, hd: undefined }), 'cid', Date.now()); });
  ok('Google: un correo ' + D + ' que no viene de la cuenta de GIP se rechaza', !!eDom && eDom.extra && eDom.extra.kind === 'dominio');
  ok('Google: dominio parecido queda como externo, no como GIP', validarGoogle(con({ email: 'ana@gip.cl.evil.com', hd: 'gip.cl.evil.com' }), 'cid', Date.now()).externo === true);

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
    const tiposDe = function (amb) { return leerTabla('Catalogos').filter(function (c) { return c.ambito === amb && c.tipo === 'recepcion' && c.activo !== 'no'; }).sort(function (x, y) { return x.orden - y.orden; }).map(function (c) { return c.nombre; }).join('|'); };
    ok('Sus tipos de visita son R0, R1, R2, RF y Recepción Provisoria', tiposDe(P1) === TIPOS_VISITA.join('|'), tiposDe(P1));
    const rec1 = leerTabla('Catalogos').filter(function (c) { return c.ambito === P1 && c.nombre === 'Revisión 1 (R1)'; })[0];
    guardarFilas('Catalogos', [{ id: Utilities.getUuid(), ambito: P1, tipo: 'recepcion', nombre: 'Pre-entrega de unidades', partida: '', valor: '', orden: 5, activo: 'si' },
      { id: rec1.id, nombre: 'revision 1 (r1)', activo: 'no' }, { id: Utilities.getUuid(), ambito: 'tipo:Salud', tipo: 'recepcion', nombre: 'Recepción de recintos clínicos', partida: '', valor: '', orden: 10, activo: 'si' }], 'prueba');
    const nTipos = aplicarTiposVisita('prueba');
    ok('Actualizar tipos de visita: quita los antiguos y repone los de GIP sin duplicar', nTipos === 3 && tiposDe(P1) === TIPOS_VISITA.join('|') && tiposDe('gip') === TIPOS_VISITA.join('|') && tiposDe('tipo:Salud') === '' &&
      buscar('Catalogos', rec1.id).nombre === 'Revisión 1 (R1)' && aplicarTiposVisita('prueba') === 0, nTipos + ' · ' + tiposDe(P1));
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

    /* 5. Borrar sin dejar registro (el administrador del proyecto; la ITO lo suyo con la visita abierta). */
    const O3 = leerTabla('Observaciones').filter(function (x) { return x.correlativo === 'OBS-ZZ-SALUD-0003'; })[0].id;
    const deO1 = function (x) { return x.id === O1 || x.id === F1; };
    ok('Antes de borrar, el Registro tiene la observación y su foto', leerTabla('Registro').some(function (x) { return x.id === O1; }) && leerTabla('Registro').some(function (x) { return x.id === F1; }));
    r = llamar({ action: 'obs_borrar', token: tI.token, id: O2 });
    ok('La ITO no borra la observación de otra persona', !r.ok && r.kind === 'permiso' && !!buscar('Observaciones', O2), corto(r));
    r = llamar({ action: 'obs_borrar', token: tL.token, id: O1 });
    ok('Lectura no borra observaciones', !r.ok && r.kind === 'permiso' && !!buscar('Observaciones', O1), corto(r));
    r = llamar({ action: 'visita_guardar', token: tA.token, visita: { id: V1, estado: 'cerrada' } });
    r = llamar({ action: 'obs_borrar', token: tI.token, id: O1 });
    ok('Con la visita cerrada la ITO ya no borra la suya', !r.ok && r.kind === 'permiso' && !!buscar('Observaciones', O1), corto(r));
    r = llamar({ action: 'visita_guardar', token: tA.token, visita: { id: V1, estado: 'abierta' } });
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
    r = llamar({ action: 'obs_borrar', token: tI.token, id: O3 });
    ok('La ITO borra su propia observación con la visita abierta', r.ok && !buscar('Observaciones', O3), corto(r));
    ok('Al borrar la última (0003) su número queda libre', buscar('Proyectos', P1).n_obs === 2);
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(Utilities.getUuid()) });
    ok('La siguiente vuelve a ser la 0003', r.ok && r.filas.Observaciones[0].correlativo === 'OBS-ZZ-SALUD-0003', corto(r));
    const O5 = Utilities.getUuid(), RV2 = Utilities.getUuid();
    r = llamar({ action: 'obs_guardar', token: tA.token, obs: obsP(O5, { recepcion: V2 }) });
    r = llamar({ action: 'revision_guardar', token: tA.token, revision: { id: RV2, recepcion: V2, ubicacion: urg.id, estado: 'revisada' } });
    r = llamar({ action: 'visita_borrar', token: tI.token, id: V2 });
    ok('La ITO no borra una visita creada por otra persona', !r.ok && r.kind === 'permiso' && !!buscar('Recepciones', V2), corto(r));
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
    const V3 = Utilities.getUuid(), O6 = Utilities.getUuid(), O7 = Utilities.getUuid(), RV3 = Utilities.getUuid();
    r = llamar({ action: 'visita_guardar', token: tI.token, visita: { id: V3, proyecto: P1, tipo: 'R1 · Segunda revisión', fecha: '2026-12-05' } });
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O6, { recepcion: V3 }) });
    r = llamar({ action: 'revision_guardar', token: tI.token, revision: { id: RV3, recepcion: V3, ubicacion: urg.id, estado: 'revisada' } });
    r = llamar({ action: 'obs_guardar', token: tA.token, obs: obsP(O7, { recepcion: V3 }) });
    ok('La ITO arma su visita 2 (con una observación del administrador)', r.ok && buscar('Recepciones', V3).n_visita === 2 && buscar('Proyectos', P1).n_obs === 5, corto(r));
    r = llamar({ action: 'visita_borrar', token: tI.token, id: V3 });
    ok('La ITO no borra su visita si tiene una observación de otra persona', !r.ok && r.kind === 'permiso' && !!buscar('Recepciones', V3) && !!buscar('Observaciones', O6), corto(r));
    r = llamar({ action: 'obs_borrar', token: tA.token, id: O7 });
    r = llamar({ action: 'visita_guardar', token: tI.token, visita: { id: V3, estado: 'cerrada' } });
    r = llamar({ action: 'visita_borrar', token: tI.token, id: V3 });
    ok('Ni cuando ya está cerrada', !r.ok && r.kind === 'permiso' && !!buscar('Recepciones', V3), corto(r));
    r = llamar({ action: 'visita_guardar', token: tA.token, visita: { id: V3, estado: 'abierta' } });
    r = llamar({ action: 'visita_borrar', token: tL.token, id: V3 });
    ok('Lectura no borra visitas', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'visita_borrar', token: tI.token, id: V3 });
    ok('Abierta y con todo suyo, la ITO borra su visita sin dejar registro', r.ok && r.observaciones === 1 && !buscar('Recepciones', V3) && !buscar('Observaciones', O6) && !buscar('Revisiones', RV3) && !leerTabla('Registro').some(function (x) { return x.id === V3 || x.id === O6 || x.id === O7 || x.id === RV3; }), corto(r));
    ok('Y los números vuelven a quedar libres', buscar('Proyectos', P1).n_vis === 1 && buscar('Proyectos', P1).n_obs === 3);
    r = llamar({ action: 'visita_guardar', token: tA.token, visita: { id: Utilities.getUuid(), proyecto: P1, tipo: 'R1 · Segunda revisión' } });
    ok('La visita siguiente vuelve a ser la n.º 2', r.ok && r.filas.Recepciones[0].n_visita === 2, corto(r));

    /* 6. Informes PDF: del recinto, consolidado (con o sin fotos) y resumen. */
    const I1 = Utilities.getUuid(), I2 = Utilities.getUuid(), I3 = Utilities.getUuid(), I4 = Utilities.getUuid();
    /* Lee un Excel de Drive: si empieza como ZIP, sus partes y el texto de sus XML. */
    const leerXlsx = function (fid) {
      if (!fid) return { pk: false, nombres: [], xml: '', hoja1: '', dibujo: '' };
      const b = DriveApp.getFileById(fid).getBlob(), by = b.getBytes(), partes = Utilities.unzip(b.copyBlob().setContentType('application/zip'));
      const de = function (n) { const x = partes.filter(function (q) { return q.getName() === n; })[0]; return x ? x.getDataAsString() : ''; };
      return { pk: by[0] === 80 && by[1] === 75, nombres: partes.map(function (q) { return q.getName(); }), hoja1: de('xl/worksheets/sheet1.xml'), dibujo: de('xl/drawings/drawing1.xml'),
        xml: partes.filter(function (q) { return /\.(xml|rels)$/.test(q.getName()); }).map(function (q) { return q.getName() + '\n' + q.getDataAsString(); }).join('\n') };
    };
    r = llamar({ action: 'informe_generar', token: tL.token, informe: { id: I1, proyecto: P1, tipo: 'recinto', recepcion: V1, ubicacion: urg.id } });
    ok('Lectura no genera informes', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'informe_generar', token: tI.token, informe: { id: I1, proyecto: P1, tipo: 'recinto', recepcion: Utilities.getUuid(), ubicacion: urg.id } });
    ok('Informe de una visita que no existe: error, sin gastar número', !r.ok && !buscar('Proyectos', P1).n_inf && !leerTabla('Informes').length, corto(r));
    r = llamar({ action: 'informe_generar', token: tI.token, informe: { id: I1, proyecto: P1, tipo: 'recinto', recepcion: V1 } });
    ok('Sin elegir el recinto: error, sin gastar número', !r.ok && /recinto/.test(r.msg) && !buscar('Proyectos', P1).n_inf, corto(r));
    r = llamar({ action: 'informe_generar', token: tI.token, informe: { id: I1, proyecto: P1, tipo: 'empresa', empresa: 'sin' } });
    ok('El informe por empresa ya no existe', !r.ok && !buscar('Proyectos', P1).n_inf, corto(r));
    r = llamar({ action: 'informe_generar', token: tI.token, informe: { id: I1, proyecto: P1, tipo: 'visita', recepcion: V1 } });
    ok('Una app antigua que pide el «Informe de visita» recibe el aviso de actualizarse, sin gastar número', !r.ok && r.kind === 'actualizar' && /desactualizada/.test(r.msg) && /Informe del recinto/.test(r.msg) && !buscar('Proyectos', P1).n_inf, corto(r));
    r = llamar({ action: 'informe_generar', token: tI.token, informe: { id: I1, proyecto: P1, tipo: 'recinto', recepcion: V1, ubicacion: urg.id } });
    const inf1 = r.ok && r.filas.Informes[0], det1 = inf1 ? JSON.parse(inf1.detalle) : {};
    ok('La ITO genera el informe del recinto: INF-ZZ-SALUD-0001, con su PDF en Drive', !!inf1 && inf1.correlativo === 'INF-ZZ-SALUD-0001' && inf1.estado === 'lista' && inf1.alcance === 'recinto' && inf1.recepcion === V1 && !!inf1.pdf && DriveApp.getFileById(inf1.pdf).getMimeType() === 'application/pdf', corto(r));
    ok('Trae las 2 observaciones vigentes del recinto en esa visita, con fotos', det1.obs === 2 && det1.unidades === 1 && det1.conFotos === true && det1.ubicacion === urg.id && det1.titulo.indexOf('Informe del recinto · ') === 0, inf1 && inf1.detalle);
    const xls1 = inf1 && inf1.xlsx ? DriveApp.getFileById(inf1.xlsx) : null, X1 = leerXlsx(inf1 && inf1.xlsx), txt1 = X1.xml;
    const corrRec = leerTabla('Observaciones').filter(function (o) { return o.recepcion === V1 && o.ubicacion === urg.id && o.estado !== 'Anulada'; }).map(function (o) { return o.correlativo; });
    ok('Junto al PDF queda el Excel del recinto en Drive (mismo número, .xlsx)', !!xls1 && xls1.getMimeType() === XLSX_MIME && /^INF-ZZ-SALUD-0001 Recinto .*\.xlsx$/.test(xls1.getName()) && X1.pk && det1.xlsxBytes > 0 && !det1.xlsxError, inf1 && inf1.detalle);
    ok('El Excel trae sus 2 observaciones, el título y las columnas para la constructora con la lista de estados', X1.nombres.indexOf('xl/worksheets/sheet1.xml') >= 0 && X1.nombres.indexOf('[Content_Types].xml') >= 0 && corrRec.length === 2 && corrRec.every(function (c) { return X1.hoja1.indexOf('>' + c + '<') > 0; }) &&
      txt1.indexOf('INF-ZZ-SALUD-0001') > 0 && X1.hoja1.indexOf('Estado constructora') > 0 && X1.hoja1.indexOf('Descripción') > 0 && X1.hoja1.indexOf('"Pendiente,En proceso,Terminada"') > 0 && X1.nombres.indexOf('xl/media/image1.png') >= 0, corrRec.join(',') + ' · ' + X1.nombres.join(','));
    ok('Sin pedir fotos, el Excel no lleva la columna «Fotos» ni fotos', X1.hoja1.indexOf('>Fotos<') < 0 && !X1.nombres.some(function (n) { return /media\/foto/.test(n); }) && det1.xlsxFotos === false && det1.xlsxFotosN === 0, X1.nombres.join(','));
    r = llamar({ action: 'informe_generar', token: tI.token, informe: { id: I1, proyecto: P1, tipo: 'recinto', recepcion: V1, ubicacion: urg.id } });
    ok('Reenviar el mismo pedido no crea otro informe', r.ok && r.repetido === true && leerTabla('Informes').length === 1, corto(r));
    r = llamar({ action: 'informe_descargar', token: tL.token, id: I1 });
    ok('Lectura descarga el PDF', r.ok && Utilities.newBlob(Utilities.base64Decode(r.datos)).getDataAsString().indexOf('%PDF') === 0 && r.nombre.indexOf('INF-ZZ-SALUD-0001 Recinto ') === 0, corto(r));
    r = llamar({ action: 'informe_descargar', token: tL.token, id: I1, formato: 'xlsx' });
    ok('Lectura descarga el Excel', r.ok && r.tipo === XLSX_MIME && Utilities.newBlob(Utilities.base64Decode(r.datos)).getDataAsString().indexOf('PK') === 0 && /\.xlsx$/.test(r.nombre), corto(r));
    const emitidas = leerTabla('Observaciones').filter(function (o) { return o.proyecto === P1 && o.estado !== 'Anulada'; }).length;
    r = llamar({ action: 'informe_generar', token: tA.token, informe: { id: I2, proyecto: P1, tipo: 'consolidado', fotos: 'no' } });
    const det2 = r.ok ? JSON.parse(r.filas.Informes[0].detalle) : {};
    ok('Consolidado sin fotos: INF-ZZ-SALUD-0002, con todas las observaciones emitidas', r.ok && r.filas.Informes[0].correlativo === 'INF-ZZ-SALUD-0002' && det2.conFotos === false && det2.obs === emitidas, corto(r) + ' · ' + emitidas);
    const txt2 = leerXlsx(r.ok && r.filas.Informes[0].xlsx).xml;
    ok('El consolidado también trae su Excel, con una fila por observación emitida', txt2.split('<t xml:space="preserve">OBS-ZZ-SALUD-').length - 1 === emitidas && txt2.indexOf('Datos del informe') > 0, emitidas + ' · ' + (txt2.split('<t xml:space="preserve">OBS-ZZ-SALUD-').length - 1));
    r = llamar({ action: 'informe_generar', token: tA.token, informe: { id: I3, proyecto: P1, tipo: 'consolidado', fotos: 'si' } });
    const det3 = r.ok ? JSON.parse(r.filas.Informes[0].detalle) : {};
    ok('Consolidado con fotos: INF-ZZ-SALUD-0003', r.ok && det3.conFotos === true && det3.obs === emitidas && r.filas.Informes[0].correlativo === 'INF-ZZ-SALUD-0003', corto(r));
    r = llamar({ action: 'informe_generar', token: tA.token, informe: { id: I4, proyecto: P1, tipo: 'resumen', grupo: urg.padre } });
    ok('Resumen ejecutivo de un sector', r.ok && r.filas.Informes[0].alcance === 'resumen' && r.filas.Informes[0].correlativo === 'INF-ZZ-SALUD-0004', corto(r));
    ok('El resumen ejecutivo no lleva Excel', r.ok && !r.filas.Informes[0].xlsx, corto(r));
    r = llamar({ action: 'informe_descargar', token: tA.token, id: I4, formato: 'xlsx' });
    ok('Pedir el Excel de un resumen dice que no tiene', !r.ok && /no tiene Excel/.test(r.msg), corto(r));
    r = llamar({ action: 'informe_borrar', token: tI.token, id: I4 });
    ok('La ITO no borra informes', !r.ok && r.kind === 'permiso', corto(r));
    const pdf4 = buscar('Informes', I4).pdf;
    r = llamar({ action: 'informe_borrar', token: tA.token, id: I4 });
    ok('El administrador borra el último informe: el PDF va a la papelera y el número queda libre', r.ok && !buscar('Informes', I4) && DriveApp.getFileById(pdf4).isTrashed() && buscar('Proyectos', P1).n_inf === 3, corto(r));
    const I4b = Utilities.getUuid();
    r = llamar({ action: 'informe_generar', token: tA.token, informe: { id: I4b, proyecto: P1, tipo: 'consolidado', fotos: 'no' } });
    const fila4b = r.ok ? r.filas.Informes[0] : {};
    r = llamar({ action: 'informe_borrar', token: tA.token, id: I4b });
    ok('Al borrar un informe con Excel, el PDF y el Excel van a la papelera y el número queda libre', r.ok && !!fila4b.xlsx && DriveApp.getFileById(fila4b.pdf).isTrashed() && DriveApp.getFileById(fila4b.xlsx).isTrashed() && buscar('Proyectos', P1).n_inf === 3, corto(r));
    /* Excel con fotos: columna «Fotos», hasta 2 por observación, cada una anclada dentro de su celda (se ocultan con el filtro). */
    const IX5 = Utilities.getUuid(), IX6 = Utilities.getUuid(), FX = [Utilities.getUuid(), Utilities.getUuid()];
    const oFx = leerTabla('Observaciones').filter(function (o) { return o.recepcion === V1 && o.ubicacion === urg.id && o.estado !== 'Anulada'; })[0];
    FX.forEach(function (fid, k) { llamar({ action: 'foto_subir', token: tA.token, foto: { id: fid, observacion: oFx.id, orden: 1 + k, ancho: k ? 1200 : 1600, alto: k ? 1600 : 1200 }, grande: jpg, informe: jpg, mini: jpg }); });
    ok('(Preparación) dos fotos, una horizontal y una vertical, en una observación del recinto', FX.every(function (fid) { const f = buscar('Fotos', fid); return f && f.estado === 'subida'; }));
    r = llamar({ action: 'informe_generar', token: tI.token, informe: { id: IX5, proyecto: P1, tipo: 'recinto', recepcion: V1, ubicacion: urg.id, xlsxFotos: 'si' } });
    const det5x = r.ok ? JSON.parse(r.filas.Informes[0].detalle) : {}, X5x = leerXlsx(r.ok && r.filas.Informes[0].xlsx);
    const fotos5x = X5x.nombres.filter(function (n) { return /^xl\/media\/foto\d+\.jpeg$/.test(n); }).length;
    ok('Recinto con «Excel con fotos»: lleva las mismas fotos del PDF, en la columna «Fotos»', r.ok && det5x.xlsxFotos === true && det5x.fotos > 0 && det5x.xlsxFotosN === det5x.fotos && fotos5x === det5x.fotos && X5x.hoja1.indexOf('>Fotos<') > 0 && X5x.xml.indexOf('image/jpeg') > 0, corto(r) + ' · ' + JSON.stringify(det5x) + ' · ' + fotos5x);
    const anclas5x = X5x.dibujo.split('<xdr:twoCellAnchor editAs="twoCell">').slice(1);
    const enSuCeldax = anclas5x.every(function (a) {
      const de = a.match(/<xdr:from><xdr:col>(\d+)<\/xdr:col><xdr:colOff>\d+<\/xdr:colOff><xdr:row>(\d+)<\/xdr:row>/), a2 = a.match(/<xdr:to><xdr:col>(\d+)<\/xdr:col><xdr:colOff>\d+<\/xdr:colOff><xdr:row>(\d+)<\/xdr:row>/);
      return de && a2 && de[1] === a2[1] && de[2] === a2[2] && de[1] === '6';
    });
    ok('Cada foto va dentro de su celda (mover y cambiar tamaño con las celdas), así al filtrar por partida se oculta con su fila', anclas5x.length === det5x.fotos && enSuCeldax && /<row r="6" ht="121.5" customHeight="1">/.test(X5x.hoja1), anclas5x.length + ' · ' + X5x.dibujo.slice(0, 600));
    r = llamar({ action: 'informe_generar', token: tA.token, informe: { id: IX6, proyecto: P1, tipo: 'consolidado', fotos: 'no', xlsxFotos: 'si' } });
    const det6x = r.ok ? JSON.parse(r.filas.Informes[0].detalle) : {}, X6x = leerXlsx(r.ok && r.filas.Informes[0].xlsx);
    const conFotox = leerTabla('Fotos').filter(function (f) { return f.proyecto === P1 && f.estado === 'subida' && (f.tipo || 'hallazgo') === 'hallazgo' && leerTabla('Observaciones').some(function (o) { return o.id === f.observacion && o.estado !== 'Anulada'; }); });
    ok('Consolidado sin fotos en el PDF pero con fotos en el Excel', r.ok && det6x.conFotos === false && det6x.fotos === 0 && det6x.xlsxFotos === true && det6x.xlsxFotosN > 0 && det6x.xlsxFotosN === Math.min(conFotox.length, det6x.xlsxFotosN) &&
      X6x.nombres.filter(function (n) { return /media\/foto/.test(n); }).length === det6x.xlsxFotosN && X6x.hoja1.split('<t xml:space="preserve">OBS-ZZ-SALUD-').length - 1 === emitidas, corto(r) + ' · ' + JSON.stringify(det6x));
    r = llamar({ action: 'informe_generar', token: tA.token, informe: { id: Utilities.getUuid(), proyecto: P1, tipo: 'resumen', xlsxFotos: 'si' } });
    ok('El resumen sigue sin Excel aunque se pidan fotos', r.ok && !r.filas.Informes[0].xlsx, corto(r));
    const IX7 = r.ok ? r.filas.Informes[0].id : '';
    [IX7, IX6, IX5].forEach(function (id) { if (id) llamar({ action: 'informe_borrar', token: tA.token, id: id }); });
    const filasFx = FX.map(function (fid) { return buscar('Fotos', fid); }).filter(Boolean);
    filasFx.forEach(function (f) { [f.archivo, f.archivo_informe, f.miniatura].filter(Boolean).forEach(function (a) { try { botar(DriveApp.getFileById(a)); } catch (e) { /* ya no está */ } }); });
    quitarFilas('Fotos', filasFx.map(function (f) { return f._fila; }));
    terminar();
    ok('Al borrarlos, los números quedan libres', buscar('Proyectos', P1).n_inf === 3 && leerTabla('Informes').length === 3);
    r = llamar({ action: 'sync', token: tI.token, since: 0, epoca: 'x' });
    ok('Los informes llegan a la app al sincronizar', r.ok && (r.tablas.Informes || []).length === 3, corto(r));

    /* 6b. Revisión siguiente (R0 → R1): lo pendiente de visitas anteriores se levanta o pasa al listado de la nueva. */
    const VR1 = Utilities.getUuid(), O9 = Utilities.getUuid(), FL = Utilities.getUuid(), I5 = Utilities.getUuid(), nVis0 = Number(buscar('Proyectos', P1).n_vis) || 0;
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O9, { descripcion: 'Junta sin sello' }) });
    r = llamar({ action: 'visita_guardar', token: tI.token, visita: { id: VR1, proyecto: P1, tipo: 'Revisión 1 (R1)', fecha: '2026-12-09' } });
    ok('La ITO abre una visita R1, posterior a la R0', r.ok && Number(buscar('Recepciones', VR1).n_visita) === nVis0 + 1 && nVis0 >= 1, corto(r));
    r = llamar({ action: 'obs_verificar', token: tL.token, id: O2, levantada: true, recepcion: VR1 });
    ok('Lectura no levanta observaciones', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'obs_verificar', token: tI.token, id: O2, levantada: true, recepcion: V1 });
    ok('No se levanta en la misma visita donde se registró', !r.ok && buscar('Observaciones', O2).estado === 'Abierta', corto(r));
    r = llamar({ action: 'obs_verificar', token: tI.token, id: O2, levantada: true, recepcion: Utilities.getUuid() });
    ok('Si la visita aún no llega, se reintenta', !r.ok && r.kind === 'espera', corto(r));
    r = llamar({ action: 'obs_verificar', token: tI.token, id: O2, levantada: true, recepcion: VR1, comentario: 'Rotulada' });
    const o2l = buscar('Observaciones', O2);
    ok('Una ITO levanta en R1 la observación de otra persona en R0: queda cerrada, con quién, cuándo y en qué visita, y el mismo número', r.ok && o2l.estado === 'Cerrada' && o2l.recepcion_verif === VR1 && o2l.cerrada_por === 'ito.prueba' + D && !!o2l.cerrada_en && o2l.ultimo_comentario === 'Rotulada' && o2l.correlativo === 'OBS-ZZ-SALUD-0002', corto(r));
    r = llamar({ action: 'obs_verificar', token: tI.token, id: O2, levantada: true, recepcion: VR1 });
    ok('Reenviar el levantamiento no cambia nada', r.ok && String(buscar('Observaciones', O2).cerrada_en) === String(o2l.cerrada_en), corto(r));
    r = llamar({ action: 'obs_verificar', token: tA.token, id: O9, levantada: true, recepcion: VR1 });
    ok('El administrador también levanta', r.ok && buscar('Observaciones', O9).estado === 'Cerrada', corto(r));
    r = llamar({ action: 'obs_guardar', token: tI.token, obs: obsP(O9, { descripcion: 'Otra cosa', nuevo: false }) });
    ok('Levantada, su autora ya no la edita (primero hay que reabrirla)', !r.ok && r.kind === 'permiso' && buscar('Observaciones', O9).descripcion === 'Junta sin sello', corto(r));
    r = llamar({ action: 'obs_verificar', token: tI.token, id: O9, levantada: false });
    ok('La ITO no deshace lo que levantó otra persona', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'obs_verificar', token: tA.token, id: O9, levantada: false });
    ok('El administrador la reabre: vuelve a quedar pendiente', r.ok && buscar('Observaciones', O9).estado === 'Abierta' && !buscar('Observaciones', O9).recepcion_verif, corto(r));
    r = llamar({ action: 'obs_verificar', token: tI.token, id: O9, levantada: true, recepcion: VR1 });
    const jpgL = Utilities.base64Encode(Utilities.newBlob('foto del levantamiento').getBytes());
    r = llamar({ action: 'foto_subir', token: tI.token, foto: { id: FL, observacion: O9, tipo: 'levantamiento', orden: 1, ancho: 1600, alto: 1200 }, grande: jpgL, informe: jpgL, mini: jpgL });
    ok('La ITO agrega la foto del levantamiento', r.ok && buscar('Fotos', FL).tipo === 'levantamiento', corto(r));
    const tS = tablasProyecto(buscar('Proyectos', P1)), S = resumenTablero(tS).seguimiento;
    const sR0 = S.filas.filter(function (x) { return x.corto === 'R0'; })[0], sR1 = S.filas.filter(function (x) { return x.corto === 'R1'; })[0];
    ok('Seguimiento por revisión: R0 y después R1 (los nombres antiguos de los tipos cuentan en la misma revisión)', !!sR0 && !!sR1 && S.filas.indexOf(sR0) < S.filas.indexOf(sR1) && sR0.tipo === 'Revisión 0 (R0)' && sR1.visitas === 2, JSON.stringify(S));
    ok('En R1 venían las pendientes de R0, se levantaron 2 y el resto pasa a la siguiente, con el % levantado', !!sR0 && !!sR1 && sR0.vienen === 0 && sR0.levantadas === 0 && sR0.pendientes === sR0.nuevas &&
      sR1.vienen === sR0.pendientes && sR1.levantadas === 2 && sR1.pendientes === sR1.vienen + sR1.nuevas - 2 && S.levantadas === 2 && S.pendientes === S.emitidas - 2 &&
      S.pc === (S.emitidas === 2 ? 100 : Math.min(99, Math.round(200 / S.emitidas))), JSON.stringify(S));
    const infS = armarInforme(tS, { tipo: 'consolidado', fotos: 'no', hoy: tS.hoy }), obsS = [].concat.apply([], infS.detalle.map(function (g) { return g.obs; }));
    const recO2 = obsS.filter(function (o) { return o.correlativo === 'OBS-ZZ-SALUD-0002'; })[0];
    ok('Consolidado: cada observación dice en qué revisión se emitió y en cuál se levantó', !!recO2 && recO2.recorrido === 'Emitida en R0 · Levantada en R1' && obsS.some(function (o) { return o.recorrido === 'Pendiente desde R0'; }), JSON.stringify(obsS.map(function (o) { return o.recorrido; })));
    const infSF = armarInforme(tS, { tipo: 'consolidado', fotos: 'si', hoy: tS.hoy }), recO2F = [].concat.apply([], infSF.detalle.map(function (g) { return g.obs; })).filter(function (o) { return o.correlativo === 'OBS-ZZ-SALUD-0002'; })[0];
    ok('Con fotos, también con el número de visita', !!recO2F && recO2F.recorrido === 'Emitida en R0 (Visita 1) · Levantada en R1 (Visita ' + (nVis0 + 1) + ')', recO2F && recO2F.recorrido);
    const hS = htmlInforme(infS, {}, ''), hR = htmlInforme(armarInforme(tS, { tipo: 'resumen', hoy: tS.hoy }), {}, ''), hRec = htmlInforme(armarInforme(tS, { tipo: 'recinto', recepcion: VR1, ubicacion: urg.id, hoy: tS.hoy }), {}, '');
    ok('El consolidado y el resumen ejecutivo traen el seguimiento por revisión (el informe del recinto no)', hS.indexOf('Seguimiento por revisión') > 0 && hS.indexOf('Levantada en R1') > 0 && hR.indexOf('Seguimiento por revisión') > 0 && hRec.indexOf('Seguimiento por revisión') < 0);
    r = llamar({ action: 'informe_generar', token: tI.token, informe: { id: I5, proyecto: P1, tipo: 'recinto', recepcion: VR1, ubicacion: urg.id } });
    const det5 = r.ok ? JSON.parse(r.filas.Informes[0].detalle) : {};
    const siguen = leerTabla('Observaciones').filter(function (o) { return o.ubicacion === urg.id && o.recepcion !== VR1 && o.estado === 'Abierta'; }).length;
    ok('Informe del recinto de R1: las que siguen pendientes de antes y, aparte, las 2 levantadas en R1', r.ok && det5.obs === siguen && det5.levantadas === 2, r.ok ? r.filas.Informes[0].detalle : corto(r));
    r = llamar({ action: 'informe_borrar', token: tA.token, id: I5 });
    r = llamar({ action: 'obs_verificar', token: tI.token, id: O9, levantada: false });
    ok('Quien la levantó la deshace con la visita abierta; su foto se quita', r.ok && buscar('Observaciones', O9).estado === 'Abierta' && buscar('Fotos', FL).estado === 'quitada' && (r.filas.Fotos || []).length === 1, corto(r));
    r = llamar({ action: 'visita_guardar', token: tI.token, visita: { id: VR1, estado: 'cerrada' } });
    r = llamar({ action: 'obs_verificar', token: tI.token, id: O9, levantada: true, recepcion: VR1 });
    ok('Con la visita R1 cerrada ya no se levanta en ella', !r.ok && buscar('Observaciones', O9).estado === 'Abierta', corto(r));
    r = llamar({ action: 'obs_verificar', token: tI.token, id: O2, levantada: false });
    ok('Ni se deshace lo levantado en ella', !r.ok && r.kind === 'permiso' && buscar('Observaciones', O2).estado === 'Cerrada', corto(r));
    r = llamar({ action: 'visita_borrar', token: tA.token, id: VR1 });
    terminar(); CTX = contexto();
    ok('Al borrar la visita R1, lo levantado en ella vuelve a quedar pendiente y sus levantamientos salen del registro', r.ok && r.reabiertas === 1 && buscar('Observaciones', O2).estado === 'Abierta' && !buscar('Observaciones', O2).recepcion_verif &&
      !leerTabla('Registro').some(function (x) { return (x.id === O2 || x.id === O9) && /levantada|reabierta/.test(x.accion); }) && leerTabla('Registro').some(function (x) { return x.id === O2 && x.accion === 'observación creada'; }) && Number(buscar('Proyectos', P1).n_vis) === nVis0, corto(r));
    r = llamar({ action: 'obs_borrar', token: tA.token, id: O9 });

    /* 7. Personas externas (mandante, asesores…): solo lectura y solo donde las invitan. */
    const EXT = 'mandante.prueba@inmobiliaria-prueba.cl', EXT2 = 'otro.externo@asesor-prueba.cl';
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: EXT, nombre: 'Paula Mandante', organizacion: 'Inmobiliaria Prueba SpA', rol: 'ito' } });
    ok('Una persona externa no puede ser ITO', !r.ok && !usuario(EXT), corto(r));
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: EXT, rol: 'lectura' } });
    ok('A una persona externa nueva se le pide el nombre', !r.ok && !usuario(EXT), corto(r));
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: EXT, nombre: 'Paula Mandante', organizacion: 'Inmobiliaria Prueba SpA', rol: 'lectura' } });
    const uExt = usuario(EXT);
    ok('El administrador del proyecto invita a una persona externa con perfil de lectura', r.ok && !!uExt && uExt.perfil === 'externo' && uExt.cargo === 'Inmobiliaria Prueba SpA', corto(r));
    llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: EXT2, nombre: 'Otro Externo', rol: 'lectura' } });
    const tX = crearSesion(EXT, 'pruebas'); terminar();
    r = llamar({ action: 'sync', token: tX.token, since: 0, epoca: 'x' });
    ok('La persona externa ve solo su proyecto, sin la Biblioteca GIP', r.ok && r.proyectos.length === 1 && r.proyectos[0] === P1 && !(r.tablas.Catalogos || []).some(function (c) { return !esIdProyecto(c.ambito); }), corto(r));
    ok('Ve las observaciones y los informes del proyecto', r.ok && (r.tablas.Observaciones || []).length > 0 && (r.tablas.Informes || []).length === 3, corto(r));
    ok('De las demás personas ve solo al equipo GIP del proyecto, no a otros externos', r.ok && r.tablas.Usuarios.every(function (x) { return esCorreoGip(x.correo) || x.correo === EXT; }) &&
      r.tablas.Usuarios.some(function (x) { return x.correo === 'ito.prueba' + D; }) && !(r.tablas.Participantes || []).some(function (x) { return x.correo === EXT2; }), corto(r));
    r = llamar({ action: 'informe_descargar', token: tX.token, id: I1 });
    ok('Descarga los informes PDF', r.ok && !!r.datos, corto(r));
    r = llamar({ action: 'informe_generar', token: tX.token, informe: { id: Utilities.getUuid(), proyecto: P1, tipo: 'resumen' } });
    ok('Pero no genera informes', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'obs_guardar', token: tX.token, obs: obsP(Utilities.getUuid()) });
    ok('Ni registra observaciones', !r.ok && r.kind === 'permiso', corto(r));
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: EXT, rol: 'admin' } });
    ok('No se le puede subir el perfil en el proyecto', !r.ok, corto(r));
    r = llamar({ action: 'usuario_guardar', token: tJ.token, usuario: { correo: EXT, perfil: 'lectura' } });
    ok('Ni darle lectura en todos los proyectos', !r.ok && usuario(EXT).perfil === 'externo', corto(r));
    r = llamar({ action: 'usuario_guardar', token: tJ.token, usuario: { correo: 'ito.prueba' + D, perfil: 'externo' } });
    ok('El perfil externo no se puede dar a una cuenta ' + D, !r.ok, corto(r));
    guardarFilas('Usuarios', [{ correo: EXT, perfil: 'admin' }], 'pruebas'); terminar();
    r = llamar({ action: 'respaldos', token: tX.token });
    const r2 = llamar({ action: 'obs_anular', token: tX.token, id: O2, motivo: 'x' });
    ok('Aunque se edite la planilla a mano, una cuenta externa no es administrador ni anula', !r.ok && r.kind === 'permiso' && !r2.ok && r2.kind === 'permiso', corto(r) + corto(r2));
    guardarFilas('Usuarios', [{ correo: EXT, perfil: 'externo' }], 'pruebas'); terminar();

    /* 7b. Excepción: correos externos autorizados por GIP (propiedad EXTERNOS_ITO) pueden ser ITO residente, nunca administrador. */
    const EXT3 = 'ito.externa@constructora-prueba.cl', VE = Utilities.getUuid(), OE = Utilities.getUuid();
    PRUEBA.props.EXTERNOS_ITO = 'otra.persona@ejemplo-prueba.cl, ITO.Externa@constructora-prueba.cl ; ' + 'ito.prueba' + D;
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: EXT3, nombre: 'Karen Externa', organizacion: 'Constructora Prueba', rol: 'admin' } });
    ok('Un correo externo autorizado no puede ser administrador del proyecto', !r.ok && !usuario(EXT3), corto(r));
    const nCor = PRUEBA.correos.length;
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: EXT3, nombre: 'Karen Externa', organizacion: 'Constructora Prueba', rol: 'ito' }, avisar: true });
    ok('Pero sí ITO residente: queda con perfil general externo y se le avisa por correo', r.ok && !!usuario(EXT3) && usuario(EXT3).perfil === 'externo' && PRUEBA.correos.length === nCor + 1 && /Invitación/.test(PRUEBA.correos[nCor].asunto), corto(r));
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: EXT, rol: 'ito' } });
    ok('Los demás externos siguen solo con lectura (el mensaje dice cómo autorizarlos)', !r.ok && /administrador general/.test(r.msg || ''), corto(r));
    const tE = crearSesion(EXT3, 'pruebas'); terminar();
    r = llamar({ action: 'sync', token: tE.token, since: 0, epoca: 'x' });
    ok('La ITO externa ve su proyecto; la app sabe que es ITO (en la lista va solo ella)', r.ok && r.proyectos.length === 1 && JSON.stringify(r.itoExternos) === JSON.stringify([EXT3]) &&
      r.tablas.Usuarios.every(function (x) { return esCorreoGip(x.correo) || x.correo === EXT3; }), corto(r));
    const vE = r.v;
    r = llamar({ action: 'sync', token: tE.token, since: vE, epoca: r.epoca, proyectos: [P1] });
    ok('También cuando no hay cambios', r.ok && r.same && JSON.stringify(r.itoExternos) === JSON.stringify([EXT3]), corto(r));
    r = llamar({ action: 'sync', token: tA.token, since: 0, epoca: 'x' });
    ok('El equipo GIP recibe la lista de externos autorizados (sin correos @gip.cl), para el formulario de participantes', r.ok && r.itoExternos.length === 2 && r.itoExternos.indexOf(EXT3) >= 0, corto(r));
    r = llamar({ action: 'visita_guardar', token: tE.token, visita: { id: VE, proyecto: P1, tipo: 'R0 · Primera revisión', fecha: '2026-12-17' } });
    const rOE = r.ok ? llamar({ action: 'obs_guardar', token: tE.token, obs: obsP(OE, { recepcion: VE }) }) : r;
    ok('La ITO externa crea una visita y registra observaciones', r.ok && rOE.ok && rOE.filas.Observaciones[0].creado_por === EXT3, corto(r) + corto(rOE));
    PRUEBA.props.EXTERNOS_ITO = '';
    r = llamar({ action: 'obs_guardar', token: tE.token, obs: obsP(Utilities.getUuid(), { recepcion: VE }) });
    ok('Si se quita la autorización, vuelve a ser solo lectura aunque siga nombrada ITO', !r.ok && r.kind === 'permiso', corto(r));
    PRUEBA.props.EXTERNOS_ITO = EXT3;
    r = llamar({ action: 'visita_borrar', token: tE.token, id: VE });
    ok('Borra su propia visita abierta, como cualquier ITO', r.ok && !buscar('Recepciones', VE) && !buscar('Observaciones', OE), corto(r));
    r = llamar({ action: 'participante_guardar', token: tA.token, participante: { proyecto: P1, correo: EXT3, rol: 'lectura', estado: 'inactivo' } });
    delete PRUEBA.props.EXTERNOS_ITO; terminar();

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
