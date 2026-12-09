/**
 * GIP · ITO Recepciones — compartido.js
 *
 * Este mismo archivo se usa en dos lugares:
 *   - en la app (index.html lo carga como compartido.js), y
 *   - en el servidor de Apps Script, como un segundo archivo llamado «Compartido».
 * Si cambia algo aquí, copie el archivo completo en los dos lados.
 *
 * Contiene la Biblioteca GIP inicial (plantillas por tipo de proyecto) y la lectura de la
 * lista de ubicaciones que pega el administrador del proyecto.
 */

/* ======================================================================= Biblioteca GIP */

/*
 * Plantillas iniciales. Al ejecutar setup() se copian a la hoja Catalogos como «Biblioteca GIP».
 * Desde ahí el administrador general las edita en la app (Ajustes → Biblioteca GIP).
 * Al crear un proyecto, se copia la base más la plantilla de su tipo, y el administrador del
 * proyecto la ajusta sin afectar a otros proyectos.
 */
var BIBLIOTECA = {
  base: {
    partidas: [
      ['Cerámicos y porcelanatos', ['Palmetas sopladas', 'Fragüe incompleto', 'Palmeta quebrada o trizada', 'Desnivel entre palmetas', 'Cantería irregular', 'Falta sello en encuentro con artefacto']],
      ['Pinturas', ['Retape visible', 'Mancha en muro', 'Fisura en muro', 'Falta mano de pintura', 'Pintura en quincallería o artefacto', 'Encuentro muro-cielo irregular']],
      ['Ventanas y aluminios', ['Silicona perimetral incompleta', 'Cierre no ajusta', 'Vidrio rayado', 'Rodamiento duro o defectuoso', 'Burlete suelto', 'Falta tapa de drenaje']],
      ['Puertas y quincallería', ['Puerta roza con marco o piso', 'Quincallería suelta', 'Cerradura no funciona', 'Falta tope de puerta', 'Golpe en hoja de puerta', 'Barniz o pintura con defectos']],
      ['Pisos', ['Piso suelto o con ruido', 'Falta junta de dilatación', 'Rayas en piso', 'Desnivel de piso', 'Mancha en piso']],
      ['Cielos y tabiques', ['Fisura en cielo', 'Junta de placa visible', 'Mancha de humedad', 'Tabique golpeado']],
      ['Guardapolvos y molduras', ['Guardapolvo despegado', 'Unión de moldura visible', 'Clavo o tornillo a la vista']],
      ['Artefactos sanitarios y grifería', ['Filtración en grifería', 'Artefacto suelto', 'Falta sello de silicona', 'Descarga del WC no funciona', 'Llave de paso no opera', 'Flexible con filtración']],
      ['Instalación eléctrica', ['Enchufe sin energía', 'Tapa de enchufe o interruptor suelta', 'Interruptor no funciona', 'Tablero sin rotular', 'Automático se desconecta']],
      ['Iluminación', ['Luminaria no enciende', 'Difusor faltante o dañado', 'Luminaria desalineada']],
      ['Instalación sanitaria', ['Desagüe lento', 'Filtración en sifón', 'Falta tapa de registro', 'Mal olor en desagüe']],
      ['Climatización y ventilación', ['Equipo no enciende', 'Rejilla suelta', 'Extractor no funciona', 'Ruido o vibración en equipo']],
      ['Corrientes débiles', ['Punto de datos sin señal', 'Citófono no funciona', 'Falta tapa']],
      ['Seguridad contra incendio', ['Falta extintor', 'Gabinete de red húmeda incompleto', 'Falta señalética de evacuación', 'Detector dañado o sin tapa']],
      ['Impermeabilización', ['Filtración visible', 'Sello de junta deficiente']],
      ['Aseo', ['Restos de mortero o pintura', 'Vidrios sucios', 'Retiro de escombros pendiente']]
    ],
    otros: 'Otros',
    /* Tipos de visita de GIP: los mismos en todos los tipos de proyecto. */
    recepciones: ['Revisión 0 (R0)', 'Revisión 1 (R1)', 'Revisión 2 (R2)', 'Revisión Final (RF)', 'Recepción Provisoria'],
    plazos: [['Crítica', 48], ['Mayor', 168], ['Menor', 360]]
  },
  tipos: {
    'Habitacional': {
      niveles: ['Torre', 'Piso', 'Unidad', 'Recinto'],
      partidas: [
        ['Muebles de cocina', ['Puerta de mueble desalineada', 'Bisagra suelta o desregulada', 'Cubierta rayada o saltada', 'Falta sello cubierta-muro', 'Cajón no desliza bien']],
        ['Closets y muebles de baño', ['Puerta de closet descuadrada', 'Riel o rodamiento defectuoso', 'Falta repisa o barra', 'Mueble suelto']],
        ['Gas', ['Falta rotulación', 'Llave de gas no opera', 'Ventilación obstruida']],
        ['Barandas y terrazas', ['Baranda suelta', 'Aposamiento en terraza', 'Falta sello de baranda']]
      ],
      tipologias: [
        ['Depto', ['Acceso', 'Living-comedor', 'Cocina', 'Logia', 'Baño principal', 'Baño secundario', 'Dormitorio principal', 'Dormitorio 2', 'Dormitorio 3', 'Pasillo', 'Terraza']],
        ['Local', ['Salón', 'Baño', 'Bodega interior', 'Fachada']],
        ['Bodega', ['Interior', 'Puerta']],
        ['Estacionamiento', ['Superficie', 'Demarcación']],
        ['Área común', ['Hall de acceso', 'Pasillo', 'Escalera', 'Ascensor', 'Sala multiuso', 'Quincho', 'Piscina', 'Gimnasio', 'Sala de basura', 'Fachada', 'Cubierta']]
      ]
    },
    'Oficinas y habilitaciones': {
      niveles: ['Edificio', 'Piso', 'Zona', 'Recinto'],
      partidas: [
        ['Tabiquería vidriada', ['Silicona irregular en junta', 'Vidrio rayado o con manchas', 'Puerta vidriada descuadrada', 'Film o grabado dañado']],
        ['Cielo modular', ['Palmeta manchada o quebrada', 'Perfil desnivelado', 'Palmeta faltante o mal calzada']],
        ['Piso técnico y alfombra modular', ['Palmeta suelta o desnivelada', 'Alfombra con manchas', 'Junta visible entre palmetas']],
        ['Mobiliario', ['Cubierta dañada', 'Cajonera no cierra', 'Mueble suelto o desnivelado']]
      ],
      tipologias: [
        ['Planta de oficinas', ['Planta libre', 'Oficinas cerradas', 'Salas de reuniones', 'Kitchenette', 'Baños', 'Sala técnica', 'Hall de ascensores']],
        ['Núcleo', ['Escaleras', 'Ascensores', 'Shafts', 'Baños comunes']],
        ['Áreas comunes', ['Hall de acceso', 'Recepción', 'Fachada', 'Cubierta', 'Estacionamientos']]
      ]
    },
    'Salud': {
      niveles: ['Edificio', 'Piso', 'Servicio', 'Recinto'],
      partidas: [
        ['Gases clínicos', ['Toma sin rotular', 'Fuga en toma o red', 'Alarma de gases no opera', 'Falta certificado de prueba']],
        ['Clima y presión de salas', ['Presión diferencial fuera de rango', 'Rejilla o difusor sucio', 'Equipo con ruido o vibración']],
        ['Terminaciones sanitarias', ['Falta curva sanitaria', 'Junta sin sellar', 'Superficie no lavable o porosa', 'Encuentro piso-muro abierto']],
        ['Protección radiológica', ['Falta señalética de radiación', 'Puerta plomada no cierra bien', 'Falta certificado de blindaje']],
        ['Equipamiento clínico fijo', ['Columna o brazo clínico suelto', 'Riel de cortina mal fijado', 'Lavamanos clínico no opera']]
      ],
      tipologias: [
        ['Urgencia', ['Box de atención', 'Box de reanimación', 'Estación de enfermería', 'Sala de procedimientos', 'Sala de espera', 'Baño de pacientes']],
        ['Pabellones', ['Pabellón', 'Lavado quirúrgico', 'Recuperación', 'Bodega estéril', 'Pasillo limpio']],
        ['Hospitalización', ['Habitación', 'Baño de pacientes', 'Estación de enfermería', 'Sala de aseo', 'Bodega de ropa']],
        ['Imagenología', ['Sala de equipo', 'Sala de comando', 'Vestidor', 'Sala de informes']],
        ['Consultas', ['Consulta', 'Sala de espera', 'Baños']]
      ]
    },
    'Industrial y logística': {
      niveles: ['Nave', 'Sector', 'Recinto'],
      partidas: [
        ['Estructura metálica', ['Pintura dañada o con óxido', 'Perno o conexión faltante', 'Soldadura incompleta', 'Arriostramiento suelto']],
        ['Cubierta y revestimientos', ['Filtración en cubierta', 'Plancha suelta o dañada', 'Falta tapajunta u hojalatería', 'Canaleta obstruida']],
        ['Pavimento industrial', ['Fisura en losa', 'Junta sin sello', 'Planeidad fuera de tolerancia', 'Desgaste o desprendimiento superficial']],
        ['Andenes y portones', ['Nivelador no opera', 'Portón roza o no cierra', 'Sello de andén dañado', 'Faltan topes de andén']],
        ['Red de rociadores', ['Rociador dañado o pintado', 'Válvula sin rotular', 'Falta prueba de presión']]
      ],
      tipologias: [
        ['Nave de almacenamiento', ['Zona de almacenaje', 'Andenes', 'Pasillos', 'Sala de baterías']],
        ['Oficinas y servicios', ['Oficinas', 'Baños y camarines', 'Comedor', 'Sala eléctrica', 'Sala de bombas']],
        ['Exteriores', ['Patio de maniobras', 'Portería', 'Cierre perimetral', 'Estacionamientos', 'Áreas verdes']]
      ]
    },
    'Comercial y retail': {
      niveles: ['Edificio', 'Nivel', 'Local', 'Recinto'],
      partidas: [
        ['Fachadas y vitrinas', ['Vidrio rayado o trizado', 'Sello incompleto', 'Perfil dañado']],
        ['Señalética comercial', ['Letrero faltante', 'Letrero mal ubicado', 'Iluminación de letrero no opera']],
        ['Cortinas metálicas', ['Cortina no sube o no baja', 'Motor con ruido']]
      ],
      tipologias: [
        ['Local comercial', ['Sala de ventas', 'Bodega', 'Baño', 'Fachada']],
        ['Supermercado', ['Sala de ventas', 'Bodegas', 'Cámaras de frío', 'Baños', 'Andén']],
        ['Áreas comunes', ['Pasillos', 'Baños públicos', 'Patio de comidas', 'Estacionamientos', 'Fachada']]
      ]
    },
    'Hotelería': {
      niveles: ['Edificio', 'Piso', 'Habitación o área', 'Recinto'],
      partidas: [
        ['Mobiliario y equipamiento de habitación', ['Mueble dañado', 'Cerradura electrónica no opera', 'Cortina o blackout defectuoso']],
        ['Barandas y terrazas', ['Baranda suelta', 'Aposamiento en terraza', 'Falta sello de baranda']],
        ['Cocina industrial', ['Equipo no opera', 'Campana con fuga o ruido', 'Falta sello sanitario']]
      ],
      tipologias: [
        ['Habitación', ['Acceso', 'Dormitorio', 'Baño', 'Closet', 'Terraza']],
        ['Áreas públicas', ['Lobby', 'Recepción', 'Restaurante', 'Salones', 'Baños públicos']],
        ['Servicios', ['Cocina', 'Lavandería', 'Bodegas', 'Sala de basura']]
      ]
    },
    'Educacional': {
      niveles: ['Edificio', 'Piso', 'Sala o área', 'Recinto'],
      partidas: [
        ['Patios y áreas exteriores', ['Pavimento dañado', 'Drenaje deficiente', 'Juego o equipamiento suelto']],
        ['Mobiliario fijo', ['Mueble suelto', 'Pizarra mal fijada']]
      ],
      tipologias: [
        ['Sala de clases', ['Sala', 'Bodega de sala']],
        ['Laboratorio', ['Laboratorio', 'Bodega de reactivos']],
        ['Servicios higiénicos', ['Baños', 'Camarines']],
        ['Áreas comunes', ['Hall', 'Pasillos', 'Patio cubierto', 'Casino', 'Gimnasio', 'Biblioteca']]
      ]
    },
    'Obras civiles e infraestructura': {
      niveles: ['Sector', 'Tramo', 'Elemento'],
      partidas: [
        ['Hormigones', ['Nido de piedra', 'Fisura', 'Armadura a la vista', 'Falta de recubrimiento']],
        ['Pavimentos y calzadas', ['Fisura o grieta', 'Bache o desprendimiento', 'Junta sin sellar', 'Pendiente deficiente']],
        ['Obras de drenaje', ['Cámara sin tapa', 'Tubería obstruida', 'Pendiente deficiente']],
        ['Señalización y demarcación', ['Demarcación incompleta', 'Señal faltante o mal ubicada']],
        ['Barreras y defensas', ['Defensa suelta', 'Elemento faltante']]
      ],
      tipologias: [
        ['Tramo vial', ['Calzada', 'Veredas', 'Soleras', 'Sumideros', 'Señalización']],
        ['Estructura', ['Fundaciones', 'Muros', 'Losa', 'Barandas', 'Juntas de dilatación']]
      ]
    },
    'Otro': {
      niveles: ['Sector', 'Área', 'Recinto'],
      partidas: [],
      tipologias: []
    }
  }
};

var TIPOS_PROYECTO = Object.keys(BIBLIOTECA.tipos);

/**
 * Filas de la Biblioteca GIP inicial para la hoja Catalogos.
 * ambito «gip» = común a todos los tipos; ambito «tipo:‹Tipo›» = propio de ese tipo.
 * Clases: partida, frase (partida = id de su partida), tipologia (valor = recintos separados por «|»),
 * recepcion (tipo de recepción), plazo (nombre = severidad, valor = horas), niveles (valor = nombres separados por «|»).
 */
function filasBiblioteca(nuevoId) {
  var filas = [];
  var fila = function (ambito, tipo, nombre, partida, valor, orden) {
    var f = { id: nuevoId(), ambito: ambito, tipo: tipo, nombre: nombre, partida: partida || '', valor: valor == null ? '' : String(valor), orden: orden, activo: 'si' };
    filas.push(f);
    return f;
  };
  var partidas = function (ambito, lista, desde) {
    lista.forEach(function (p, i) {
      var pp = fila(ambito, 'partida', p[0], '', '', desde + (i + 1) * 10);
      p[1].forEach(function (fr, j) { fila(ambito, 'frase', fr, pp.id, '', (j + 1) * 10); });
    });
  };
  var b = BIBLIOTECA.base;
  partidas('gip', b.partidas, 0);
  fila('gip', 'partida', b.otros, '', '', 9990);
  b.recepciones.forEach(function (r, i) { fila('gip', 'recepcion', r, '', '', 100 + (i + 1) * 10); });
  b.plazos.forEach(function (p, i) { fila('gip', 'plazo', p[0], '', p[1], (i + 1) * 10); });
  TIPOS_PROYECTO.forEach(function (t) {
    var x = BIBLIOTECA.tipos[t], a = 'tipo:' + t;
    fila(a, 'niveles', t, '', x.niveles.join('|'), 10);
    partidas(a, x.partidas, 5000);
    x.tipologias.forEach(function (tp, i) { fila(a, 'tipologia', tp[0], '', tp[1].join('|'), (i + 1) * 10); });
    (x.recepciones || []).forEach(function (r, i) { fila(a, 'recepcion', r, '', '', (i + 1) * 10); });
  });
  return filas;
}

/**
 * Copia filas de la biblioteca (base + tipo) a un proyecto, con ids nuevos.
 * Las frases quedan apuntando a las partidas nuevas. No copia «niveles» ni lo quitado.
 */
function copiarCatalogo(origen, ambitoDestino, nuevoId) {
  var mapa = {}, out = [];
  origen.filter(function (x) { return x.activo !== 'no' && x.tipo !== 'niveles' && x.tipo !== 'frase'; }).forEach(function (x) {
    var id = nuevoId();
    mapa[x.id] = id;
    out.push({ id: id, ambito: ambitoDestino, tipo: x.tipo, nombre: x.nombre, partida: '', valor: x.valor, orden: x.orden, activo: 'si' });
  });
  origen.filter(function (x) { return x.activo !== 'no' && x.tipo === 'frase' && mapa[x.partida]; }).forEach(function (x) {
    out.push({ id: nuevoId(), ambito: ambitoDestino, tipo: 'frase', nombre: x.nombre, partida: mapa[x.partida], valor: '', orden: x.orden, activo: 'si' });
  });
  return out;
}

/* ======================================================================= estructura del proyecto */

/**
 * Lee la lista de ubicaciones pegada por el administrador del proyecto.
 * Cada línea: una columna por nivel (los niveles del proyecto, sin el de recintos), luego la tipología
 * y luego los recintos propios separados por «|». Se puede copiar desde Excel (tabulaciones) o usar «;».
 * En el último nivel escrito se aceptan rangos: «501-504», «B01-B12», «Box 1-12».
 *
 * niveles: nombres de los niveles del árbol (por ejemplo ['Torre', 'Piso', 'Unidad']).
 * tipologias: nombres de las tipologías del proyecto.
 * Devuelve { hojas: [{ ruta: [...], tipologia, recintos, linea }], errores: [...], avisos: [...] }.
 */
function leerListaUbicaciones(texto, niveles, tipologias) {
  var prof = niveles.length, tip = {}, hojas = [], errores = [], avisos = [], vistos = {}, primera = true;
  (tipologias || []).forEach(function (t) { tip[claveTexto(t)] = t; });
  var lineas = String(texto || '').replace(/\r/g, '').split('\n');
  for (var i = 0; i < lineas.length; i++) {
    var n = i + 1, s = lineas[i].replace(/\s+$/, '');
    if (!s.trim() || s.trim().charAt(0) === '#') continue;
    var sep = s.indexOf('\t') >= 0 ? '\t' : (s.indexOf(';') >= 0 ? ';' : ',');
    var c = s.split(sep).map(function (x) { return x.trim(); });
    /* La primera línea es encabezado solo si repite los nombres de los niveles (por ejemplo «Torre;Piso;Unidad»). */
    var esEncabezado = primera && claveTexto(c[0]) === claveTexto(niveles[0]) && (prof < 2 || claveTexto(c[1]) === claveTexto(niveles[1]));
    primera = false;
    if (esEncabezado) continue;
    var ruta = [], hueco = -1, mal = false;
    for (var k = 0; k < prof; k++) {
      var v = c[k] || '';
      if (!v) { if (hueco < 0) hueco = k; continue; }
      if (hueco >= 0) { errores.push('Línea ' + n + ': falta «' + niveles[hueco] + '» antes de «' + v + '».'); mal = true; break; }
      ruta.push(v.slice(0, 60));
    }
    if (mal) continue;
    if (!ruta.length) { errores.push('Línea ' + n + ': falta «' + niveles[0] + '».'); continue; }
    var tipTxt = c[prof] || '', tipNombre = '';
    if (tipTxt) {
      tipNombre = tip[claveTexto(tipTxt)] || '';
      if (!tipNombre) {
        errores.push('Línea ' + n + ': no existe la tipología «' + tipTxt + '».' + ((tipologias || []).length ? ' Las del proyecto son: ' + tipologias.join(', ') + '.' : ' El proyecto aún no tiene tipologías.'));
        continue;
      }
    }
    var recintos = limpiarLista(c.slice(prof + 1).join('|'));
    var ult = ruta[ruta.length - 1], nombres = [ult];
    var m = ult.match(/^(.*?)(\d+)\s*-\s*(?:\1)?(\d+)$/);
    if (m) {
      var a = parseInt(m[2], 10), b = parseInt(m[3], 10);
      if (b < a || b - a > 300) { errores.push('Línea ' + n + ': el rango «' + ult + '» no es válido.'); continue; }
      nombres = [];
      for (var q = a; q <= b; q++) nombres.push(m[1] + String(q).padStart(m[2].length, '0'));
    }
    for (var j = 0; j < nombres.length; j++) {
      var r = ruta.slice(0, -1).concat([nombres[j]]);
      var key = claveRuta(r);
      if (vistos[key]) { avisos.push('Línea ' + n + ': «' + r.join(' · ') + '» ya venía en la línea ' + vistos[key] + '. Se usa una sola vez.'); continue; }
      vistos[key] = n;
      hojas.push({ ruta: r, tipologia: tipNombre, recintos: recintos, linea: n });
    }
  }
  if (hojas.length > 5000) errores.push('La lista tiene más de 5.000 ubicaciones. Cárguela por partes.');
  return { hojas: hojas, errores: errores, avisos: avisos };
}

/**
 * Texto de una ubicación: «Edificio Carrera · Piso 5 · 504 · Baño».
 * ruta: nodos desde la raíz ({ nombre, nivel }); niveles: nombres de los niveles del proyecto.
 * Un nombre que es solo un número se muestra con el nombre de su nivel («Piso 5»), salvo en el
 * último nivel del árbol (las unidades: «504»).
 */
function textoUbicacion(ruta, niveles, recinto) {
  var arbol = niveles.length - 1;
  var partes = ruta.map(function (n) {
    var nombre = String(n.nombre || '');
    return /^-?\d+$/.test(nombre) && Number(n.nivel) < arbol ? niveles[Number(n.nivel) - 1] + ' ' + nombre : nombre;
  });
  if (recinto) partes.push(recinto);
  return partes.join(' · ');
}

/** Nombre corto de un tipo de visita: «Revisión 0 (R0)» → «R0» (y los antiguos «R0 · Primera revisión» → «R0»). */
function tipoCorto(t) {
  var s = String(t || ''), m = s.match(/\(([A-Za-z0-9]{1,4})\)\s*$/);
  if (m) return m[1];
  var i = s.indexOf(' · ');
  return i > 0 && i <= 12 ? s.slice(0, i) : s;
}

/**
 * Dónde se trabajó en una visita, a partir de las ubicaciones de sus observaciones y unidades revisadas (ids):
 * «Piso 3 · 305», «Piso 3 · 305, 306 y 307», «Piso 3 · 5 unidades», «Piso 3 y Piso 4 · 6 unidades», «3 pisos · 9 unidades».
 * Si el proyecto tiene un solo elemento en el primer nivel (un solo edificio), no se nombra. '' si aún no hay nada.
 */
function lugarVisita(ids, ubicaciones, niveles) {
  var porId = {}, raices = 0, arbol = niveles.length - 1;
  ubicaciones.forEach(function (u) { porId[u.id] = u; if (!u.padre && u.activa !== 'no') raices++; });
  var nom = function (n) {
    var s = String(n.nombre || '');
    return /^-?\d+$/.test(s) && Number(n.nivel) < arbol && niveles[Number(n.nivel) - 1] ? niveles[Number(n.nivel) - 1] + ' ' + s : s;
  };
  var ruta = function (id) {
    var r = [], y = porId[id], g = 0;
    while (y && g++ < 12) { r.unshift(y); y = porId[y.padre]; }
    if (raices <= 1 && r.length > 1) r.shift();
    return r;
  };
  var txt = function (r) { return r.map(nom).join(' · '); };
  var y = function (l) { return l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l.join(''); };
  var vistos = {}, items = [];
  var conHijos = {};
  ubicaciones.forEach(function (u) { if (u.padre && u.activa !== 'no') conHijos[u.padre] = 1; });
  ids.forEach(function (id) {
    if (!id || vistos[id] || !porId[id]) return;
    vistos[id] = 1;
    var r = ruta(id), u = r[r.length - 1];
    /* Una observación en un nivel con hijos (el piso) es su espacio común: va en el grupo de ese mismo nivel. */
    var g = conHijos[u.id] || r.length === 1 ? r : r.slice(0, -1);
    items.push({ r: r, g: g, gk: g[g.length - 1].id, u: g === r ? 'espacio común' : nom(u) });
  });
  if (!items.length) return '';
  if (items.length === 1) return txt(items[0].r);
  items.sort(function (a, b) { return txt(a.r).localeCompare(txt(b.r), 'es', { numeric: true }); });
  var grupos = [], visto = {};
  items.forEach(function (x) { if (!visto[x.gk]) { visto[x.gk] = 1; grupos.push(x); } });
  var n = items.length, unidades = n + ' unidades';
  if (grupos.length === 1) return txt(items[0].g) + ' · ' + (n <= 3 ? y(items.map(function (x) { return x.u; })) : unidades);
  if (grupos.length === 2) return y(grupos.map(function (x) { return txt(x.g); })) + ' · ' + unidades;
  var gn = function (x) { return x.g[x.g.length - 1]; };
  var nv = niveles[Number(gn(grupos[0]).nivel) - 1] || '';
  var mismo = nv && grupos.every(function (x) { return gn(x).nivel === gn(grupos[0]).nivel; });
  var plural = function (w) { w = w.toLowerCase(); return /[aeiouáéíóú]$/.test(w) ? w + 's' : w + 'es'; };
  return grupos.length + ' ' + (mismo ? plural(nv) : 'sectores') + ' · ' + unidades;
}

/** Ids de las ubicaciones donde se trabajó en una visita: observaciones no anuladas, unidades marcadas «Revisada» y observaciones levantadas en ella. */
function ubicacionesDeVisita(visId, obs, revisiones) {
  return obs.filter(function (o) { return o.recepcion === visId && o.estado !== 'Anulada'; }).map(function (o) { return o.ubicacion; })
    .concat((revisiones || []).filter(function (r) { return r.recepcion === visId && r.estado === 'revisada'; }).map(function (r) { return r.ubicacion; }))
    .concat(obs.filter(function (o) { return o.recepcion_verif === visId && o.estado === 'Cerrada'; }).map(function (o) { return o.ubicacion; }));
}

/* ---------- revisiones en orden cronológico (R0 → R1 → R2 → RF) ---------- */

/** Posición cronológica de una visita: su número; las que aún no llegan al servidor van al final, por su creación. */
function ordenVisita(v) { return v && Number(v.n_visita) ? Number(v.n_visita) : 1e6 + (Date.parse(v && v.creado_en) || 0) / 1e13; }

/**
 * Listado de una unidad en una visita V:
 *  - nuevas: registradas en V (no anuladas).
 *  - vienen: de visitas anteriores, que seguían pendientes al llegar a V y no se levantaron en V. Mantienen su número
 *    y pasan solas al listado de V.
 *  - levantadas: de visitas anteriores, levantadas (cerradas) en V.
 * Una que se levantó en una visita posterior a V cuenta en V como pendiente: lo era en ese momento.
 */
function listadoUnidad(V, ubicacion, obs, visitas) {
  var por = {}, pos = ordenVisita(V), out = { nuevas: [], vienen: [], levantadas: [] };
  visitas.forEach(function (v) { por[v.id] = v; });
  obs.forEach(function (o) {
    if (o.ubicacion !== ubicacion || o.estado === 'Anulada') return;
    if (o.recepcion === V.id) { out.nuevas.push(o); return; }
    var va = por[o.recepcion];
    if (!va || ordenVisita(va) >= pos) return;
    if (o.estado === 'Cerrada') {
      if (o.recepcion_verif === V.id) { out.levantadas.push(o); return; }
      var vc = por[o.recepcion_verif];
      if (!vc || ordenVisita(vc) < pos) return;        // ya estaba levantada antes de V
    }
    out.vienen.push(o);
  });
  var cmp = function (a, b) { return String(a.correlativo || '~' + a.capturada_en).localeCompare(String(b.correlativo || '~' + b.capturada_en)); };
  out.nuevas.sort(cmp); out.vienen.sort(cmp); out.levantadas.sort(cmp);
  return out;
}

/** «Viene de R0 (Visita 1)». */
function origenObs(o, visitas) {
  var va = visitas.filter(function (v) { return v.id === o.recepcion; })[0];
  return va ? 'Viene de ' + tipoCorto(va.tipo) + (va.n_visita ? ' (Visita ' + va.n_visita + ')' : '') : '';
}

/** Estado para mostrar: «Levantada en R1 (Visita 3)» en vez de «Cerrada». */
function estadoObsTexto(o, visitas) {
  if (o.estado !== 'Cerrada') return o.estado || 'Abierta';
  var vc = visitas.filter(function (v) { return v.id === o.recepcion_verif; })[0];
  return 'Levantada' + (vc ? ' en ' + tipoCorto(vc.tipo) + (vc.n_visita ? ' (Visita ' + vc.n_visita + ')' : '') : '');
}

/**
 * Recorrido de una observación por las revisiones: «Emitida en R0 · Levantada en R1» o «Pendiente desde R0».
 * largo: con el número de visita («Emitida en R0 (Visita 1) · Levantada en R1 (Visita 3)»).
 */
function recorridoObs(o, visitas, largo) {
  var por = function (id) { return id ? visitas.filter(function (v) { return v.id === id; })[0] : null; };
  var txt = function (v) { return tipoCorto(v.tipo) + (largo && v.n_visita ? ' (Visita ' + v.n_visita + ')' : ''); };
  var va = por(o.recepcion);
  if (o.estado === 'Anulada') return 'Anulada';
  if (o.estado === 'Cerrada') {
    var vc = por(o.recepcion_verif);
    return (va ? 'Emitida en ' + txt(va) + ' · ' : '') + (vc ? 'Levantada en ' + txt(vc) : 'Cerrada');
  }
  return (va ? 'Pendiente desde ' + txt(va) : 'Pendiente') + (o.estado === 'Informada' ? ' · por verificar' : '');
}

/** Orden de una revisión por su código: R0, R1, R2… RF y después las demás (Recepción Provisoria…). */
function rangoRevision(corto) {
  var s = String(corto || ''), m = s.match(/^R(\d+)$/i);
  if (m) return Number(m[1]);
  if (/^RF$/i.test(s)) return 500;
  var i = TIPOS_VISITA.map(function (x) { return claveTexto(tipoCorto(x)); }).indexOf(claveTexto(s));
  return 1000 + (i < 0 ? 99 : i);
}

/**
 * Seguimiento por revisión (R0 → R1 → R2 → RF…): en cada una, las observaciones que venían pendientes de antes, las
 * nuevas, las levantadas y las que quedan pendientes y pasan a la siguiente, con el % levantado acumulado.
 * Las visitas se agrupan por su código (R0, R1…): un nombre antiguo («R0 · Primera revisión») cuenta en la misma.
 * Anuladas no cuentan. enGrupo(ubicación) acota a un sector; grupo: su id (para contar solo las visitas que trabajaron en él).
 */
function seguimientoRevisiones(t, enGrupo, grupo) {
  var claveDe = function (tp) { return claveTexto(tipoCorto(tp)); };
  var revs = {}, lista = [], porId = {};
  var rev = function (tp) {
    var k = claveDe(tp);
    if (!revs[k]) {
      var oficial = TIPOS_VISITA.filter(function (x) { return claveDe(x) === k; })[0] || tp;
      revs[k] = { tipo: oficial, corto: tipoCorto(oficial), rango: rangoRevision(tipoCorto(oficial)), visitas: 0, vienen: 0, nuevas: 0, levantadas: 0, pendientes: 0, pc: 0 };
      lista.push(revs[k]);
    }
    return revs[k];
  };
  t.visitas.forEach(function (v) {
    porId[v.id] = v;
    if (grupo && !ubicacionesDeVisita(v.id, t.obs, t.revisiones).some(enGrupo)) return;
    rev(v.tipo).visitas++;
  });
  var obs = t.obs.filter(function (o) { return o.estado !== 'Anulada' && porId[o.recepcion] && enGrupo(o.ubicacion); });
  obs.forEach(function (o) { rev(porId[o.recepcion].tipo); if (o.estado === 'Cerrada' && porId[o.recepcion_verif]) rev(porId[o.recepcion_verif].tipo); });
  lista.sort(function (a, b) { return (a.rango - b.rango) || a.corto.localeCompare(b.corto, 'es'); });
  lista.forEach(function (x, i) { x.i = i; });
  obs.forEach(function (o) {
    var e = revs[claveDe(porId[o.recepcion].tipo)];
    e.nuevas++;
    if (o.estado !== 'Cerrada') return;
    var vc = porId[o.recepcion_verif], c = vc ? revs[claveDe(vc.tipo)] : e;
    if (c.i < e.i) c = e;   // levantada en una revisión de código anterior al de la suya: cuenta en la suya
    c.levantadas++;
  });
  var pend = 0, emit = 0, lev = 0;
  var pc = function () { return !emit ? 0 : lev === emit ? 100 : Math.min(99, Math.round(lev * 100 / emit)); };
  lista = lista.filter(function (x) { return x.visitas || x.nuevas || x.levantadas; });
  lista.forEach(function (x) {
    x.vienen = pend; emit += x.nuevas; lev += x.levantadas; pend += x.nuevas - x.levantadas;
    x.pendientes = pend; x.pc = pc(); delete x.i; delete x.rango;
  });
  return { filas: lista, visitas: lista.reduce(function (n, x) { return n + x.visitas; }, 0), emitidas: emit, levantadas: lev, pendientes: pend, pc: pc() };
}

/** «Visita 3 · Piso 4 · 423»; mientras no tenga nada registrado, «Visita 3 · R1». */
function tituloDeVisita(v, lugar) { return (v.n_visita ? 'Visita ' + v.n_visita : 'Visita nueva') + ' · ' + (lugar || tipoCorto(v.tipo)); }

/** Tipos de visita de la Biblioteca GIP, en su orden. */
var TIPOS_VISITA = BIBLIOTECA.base.recepciones.slice();

function sinTildes(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function claveTexto(s) { return sinTildes(String(s == null ? '' : s)).toLowerCase().replace(/\s+/g, ' ').trim(); }
function claveRuta(r) { return r.map(claveTexto).join('|'); }
function limpiarLista(s) {
  var vistos = {};
  return String(s || '').split('|').map(function (x) { return x.trim().slice(0, 60); })
    .filter(function (x) { var k = claveTexto(x); if (!x || vistos[k]) return false; vistos[k] = 1; return true; }).join('|');
}

/* ======================================================================= Dashboard e informes */

/*
 * Lo usan la pantalla Reportes de la app, el servidor (para armar el PDF) y la demostración,
 * así las cifras del dashboard y las del informe son siempre las mismas.
 * Estados que no cuentan como vigentes: Anulada y Cerrada.
 */
var SEVERIDADES_INF = ['Crítica', 'Mayor', 'Menor'];
var NO_VIGENTES = { 'Anulada': 1, 'Cerrada': 1 };
var TIPOS_INFORME = {
  recinto: 'Informe del recinto',
  consolidado: 'Consolidado del proyecto',
  resumen: 'Resumen ejecutivo'
};
var INFORME_MAX_OBS = 300;      // con fotos: más que esto en el detalle, se pide elegir un sector (por ejemplo, un piso)
var INFORME_MAX_OBS_SIN_FOTOS = 3000;
var INFORME_MAX_FOTOS = 2;      // fotos por observación en el informe
/* Pixeles de color (PNG de 1×1) para dibujar las barras: el conversor a PDF de Google no pinta celdas vacías con fondo. */
var PIXEL_INF = {"pet": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mNQzK8EAAG+AQpEQYD2AAAAAElFTkSuQmCC", "pista": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mN48uQhAAVZAqoidvVdAAAAAElFTkSuQmCC", "Crítica": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mPYoiwBAAJ+APBy9+IZAAAAAElFTkSuQmCC", "Mayor": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mNYGMMOAAKmAQUAfB9IAAAAAElFTkSuQmCC", "Menor": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mNwD0kHAAHoAQPFkEmkAAAAAElFTkSuQmCC"};
var BARRA_PX = 250;

function esVigente(o) { return !NO_VIGENTES[o.estado]; }
function fechaCl(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : String(s || ''); }
function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/** Unidades (ubicaciones sin hijos) en el orden de la estructura. */
function hojasOrdenadas(ubics) {
  var hijos = {}, out = [];
  ubics.forEach(function (u) { if (u.activa === 'no') return; var k = u.padre || ''; (hijos[k] = hijos[k] || []).push(u); });
  Object.keys(hijos).forEach(function (k) {
    hijos[k].sort(function (a, b) { return (Number(a.orden) - Number(b.orden)) || String(a.nombre).localeCompare(String(b.nombre), 'es', { numeric: true }); });
  });
  var rec = function (padre, g) {
    (hijos[padre] || []).forEach(function (u) { if (hijos[u.id] && hijos[u.id].length && g < 8) rec(u.id, g + 1); else out.push(u); });
  };
  rec('', 0);
  return out;
}

/** ¿La ubicación está dentro de (o es) el nodo «grupo»? */
function dentroDeNodo(ubId, grupoId, porId) {
  var y = porId[ubId], g = 0;
  while (y && g++ < 12) { if (y.id === grupoId) return true; y = porId[y.padre]; }
  return false;
}

/**
 * Cifras del dashboard.
 * t: { proyecto, ubicaciones, visitas, obs, revisiones, empresas, catalogos, hoy }  (todo del mismo proyecto)
 * f: { obs: observaciones del alcance (si falta, todas), grupo: id de ubicación para acotar (opcional),
 *      tipo: tipo de visita para acotar (opcional) }
 */
function resumenTablero(t, f) {
  f = f || {};
  var porId = {}, nomEmp = {}, nomCat = {};
  t.ubicaciones.forEach(function (u) { porId[u.id] = u; });
  (t.empresas || []).forEach(function (e) { nomEmp[e.id] = e.nombre; });
  (t.catalogos || []).forEach(function (c) { nomCat[c.id] = c; });
  var enGrupo = function (ub) { return !f.grupo || dentroDeNodo(ub, f.grupo, porId); };
  var visitas = t.visitas.filter(function (v) { return !f.tipo || v.tipo === f.tipo; });
  var visId = {};
  visitas.forEach(function (v) { visId[v.id] = v; });
  var todas = t.obs.filter(function (o) { return visId[o.recepcion] && enGrupo(o.ubicacion); });
  var alc = (f.obs || t.obs).filter(function (o) { return visId[o.recepcion] && enGrupo(o.ubicacion); });
  var vig = alc.filter(esVigente), hoy = t.hoy || '';
  var cuenta = function (lst, clave) { var m = {}; lst.forEach(function (o) { var k = clave(o); m[k] = (m[k] || 0) + 1; }); return m; };

  /* Estado y severidad */
  var sev = cuenta(vig, function (o) { return o.severidad || 'Menor'; });
  var est = cuenta(alc, function (o) { return o.estado || 'Abierta'; });
  var vencidas = vig.filter(function (o) { return o.plazo && hoy && String(o.plazo) < hoy; }).length;
  var unidadesObs = {};
  vig.forEach(function (o) { unidadesObs[o.ubicacion] = 1; });

  /* Partidas y empresas */
  var porPartida = {};
  vig.forEach(function (o) { var k = o.partida || 'Sin partida', x = porPartida[k] || (porPartida[k] = { nombre: k, n: 0, criticas: 0 }); x.n++; if (o.severidad === 'Crítica') x.criticas++; });
  var partidas = Object.keys(porPartida).map(function (k) { return porPartida[k]; }).sort(function (a, b) { return (b.n - a.n) || a.nombre.localeCompare(b.nombre, 'es'); });
  if (partidas.length > 10) {
    var resto = partidas.slice(9), otras = { nombre: 'Otras (' + resto.length + ')', n: 0, criticas: 0, otras: true };
    resto.forEach(function (x) { otras.n += x.n; otras.criticas += x.criticas; });
    partidas = partidas.slice(0, 9).concat([otras]);
  }
  var porEmp = {};
  vig.forEach(function (o) {
    var k = o.empresa && nomEmp[o.empresa] ? o.empresa : '', x = porEmp[k] || (porEmp[k] = { id: k, nombre: k ? nomEmp[k] : 'Sin responsable asignado', n: 0, criticas: 0, vencidas: 0 });
    x.n++; if (o.severidad === 'Crítica') x.criticas++; if (o.plazo && hoy && String(o.plazo) < hoy) x.vencidas++;
  });
  var empresas = Object.keys(porEmp).map(function (k) { return porEmp[k]; }).sort(function (a, b) { return ((a.id ? 0 : 1) - (b.id ? 0 : 1)) || (b.n - a.n) || a.nombre.localeCompare(b.nombre, 'es'); });

  /* Avance de unidades por tipo de visita (R0, R1, R2, RF…), con las tipologías que ya se revisaron. */
  var orden = (t.catalogos || []).filter(function (c) { return c.tipo === 'recepcion'; }).sort(function (a, b) { return Number(a.orden) - Number(b.orden); }).map(function (c) { return c.nombre; });
  var usados = {};
  visitas.forEach(function (v) { usados[v.tipo] = 1; });
  var tipos = orden.filter(function (x) { return usados[x]; });
  Object.keys(usados).sort().forEach(function (x) { if (tipos.indexOf(x) < 0) tipos.push(x); });
  var marca = {};
  var marcar = function (ub, v) { (marca[ub] = marca[ub] || {})[v.tipo] = 1; };
  t.obs.forEach(function (o) { var v = visId[o.recepcion]; if (v && o.estado !== 'Anulada') marcar(o.ubicacion, v); });
  (t.revisiones || []).forEach(function (r) { var v = visId[r.recepcion]; if (v && r.estado === 'revisada') marcar(r.ubicacion, v); });
  t.obs.forEach(function (o) { var v = visId[o.recepcion_verif]; if (v && o.estado === 'Cerrada') marcar(o.ubicacion, v); });
  var hojas = hojasOrdenadas(t.ubicaciones).filter(function (u) { return enGrupo(u.id); });
  var tipsRev = {};
  hojas.forEach(function (u) { if (marca[u.id]) tipsRev[u.tipologia || ''] = 1; });
  var universo = Object.keys(tipsRev).length ? hojas.filter(function (u) { return tipsRev[u.tipologia || '']; }) : hojas;
  var nomTip = Object.keys(tipsRev).map(function (k) { return nomCat[k] ? nomCat[k].nombre : (k ? 'Otra' : 'Sin tipología'); });
  var grupos = [], gId = {};
  universo.forEach(function (u) {
    var k = u.padre || '';
    if (!gId[k]) { gId[k] = { id: k, nombre: porId[k] ? porId[k].nombre : '—', unidades: [] }; grupos.push(gId[k]); }
    gId[k].unidades.push(u);
  });
  var nivelesP = String(t.proyecto && t.proyecto.niveles || '').split('|').filter(Boolean);
  var nomGrupo = function (g) {
    var n = porId[g.id]; if (!n) return g.nombre;
    var nv = nivelesP[Number(n.nivel) - 1] || '';
    return /^-?\d+$/.test(String(n.nombre)) && nv ? nv + ' ' + n.nombre : n.nombre;
  };
  var pct = function (lst, tp) { var r = lst.filter(function (u) { return marca[u.id] && marca[u.id][tp]; }).length; return { revisadas: r, total: lst.length, pc: lst.length ? Math.round(r * 100 / lst.length) : 0 }; };
  var avance = {
    tipos: tipos.map(function (tp) { return { tipo: tp, corto: tipoCorto(tp), r: pct(universo, tp) }; }),
    total: universo.length, tipologias: nomTip,
    grupos: grupos.map(function (g) { return { nombre: nomGrupo(g), total: g.unidades.length, porTipo: tipos.map(function (tp) { return pct(g.unidades, tp); }) }; })
  };

  /* Evolución por visita: observaciones nuevas (no anuladas) y levantadas en cada visita, de la más antigua a la más nueva. */
  var nuevas = {}, levantadas = {};
  todas.forEach(function (o) { if (o.estado === 'Anulada') return; var x = nuevas[o.recepcion] || (nuevas[o.recepcion] = { n: 0, criticas: 0 }); x.n++; if (o.severidad === 'Crítica') x.criticas++; });
  t.obs.forEach(function (o) { if (o.estado === 'Cerrada' && o.recepcion_verif && enGrupo(o.ubicacion)) levantadas[o.recepcion_verif] = (levantadas[o.recepcion_verif] || 0) + 1; });
  var evolucion = visitas.filter(function (v) { return v.n_visita; }).sort(function (a, b) { return Number(a.n_visita) - Number(b.n_visita); }).map(function (v) {
    var x = nuevas[v.id] || { n: 0, criticas: 0 };
    var lugar = lugarVisita(ubicacionesDeVisita(v.id, t.obs, t.revisiones), t.ubicaciones, nivelesP);
    return { id: v.id, titulo: tituloDeVisita(v, lugar) + (lugar ? ' · ' + tipoCorto(v.tipo) : ''), fecha: v.fecha, n: x.n, criticas: x.criticas, levantadas: levantadas[v.id] || 0 };
  });

  return {
    n: { emitidas: alc.length - (est['Anulada'] || 0), cerradas: est['Cerrada'] || 0, vigentes: vig.length, criticas: sev['Crítica'] || 0, mayores: sev['Mayor'] || 0, menores: sev['Menor'] || 0, anuladas: est['Anulada'] || 0, vencidas: vencidas, unidades: Object.keys(unidadesObs).length, visitas: visitas.filter(function (v) { return v.n_visita; }).length },
    severidad: SEVERIDADES_INF.map(function (s) { return { nombre: s, n: sev[s] || 0 }; }),
    estados: Object.keys(est).sort().map(function (k) { return { nombre: k, n: est[k] }; }),
    partidas: partidas, empresas: empresas, avance: avance, evolucion: evolucion,
    /* De todo el proyecto (o del sector), aunque el dashboard esté acotado a un tipo de visita. */
    seguimiento: seguimientoRevisiones(t, enGrupo, f.grupo || '')
  };
}

/**
 * Nombre de una unidad para el informe del recinto: «Piso 4 (Depto 423)». Una observación puede quedar en un nivel
 * con hijos (por ejemplo, el piso): ahí es «Piso 4 (espacio común)». Si el proyecto tiene un solo elemento en el
 * primer nivel (un solo edificio), no se nombra.
 */
function nombreRecinto(id, ubicaciones, niveles) {
  var porId = {}, raices = 0, hijos = {}, arbol = niveles.length - 1;
  ubicaciones.forEach(function (u) { porId[u.id] = u; if (u.activa === 'no') return; if (!u.padre) raices++; else hijos[u.padre] = 1; });
  var r = [], y = porId[id], g = 0;
  while (y && g++ < 12) { r.unshift(y); y = porId[y.padre]; }
  if (!r.length) return 'Sin ubicación';
  if (raices <= 1 && r.length > 1) r.shift();
  var nom = function (n, conNivel) {
    var s = String(n.nombre || ''), nv = niveles[Number(n.nivel) - 1];
    return /^-?\d+$/.test(s) && nv && (conNivel || Number(n.nivel) < arbol) ? nv + ' ' + s : s;
  };
  var u = r[r.length - 1];
  if (hijos[u.id]) return r.map(function (n) { return nom(n); }).join(' · ') + ' (espacio común)';
  if (r.length === 1) return nom(u, true);
  return r.slice(0, -1).map(function (n) { return nom(n); }).join(' · ') + ' (' + nom(u, true) + ')';
}

/** Unidades que se pueden elegir para el informe del recinto (con observaciones vigentes o revisadas), en el orden de la estructura. */
function recintosInforme(t, recepcion) {
  var niv = String(t.proyecto && t.proyecto.niveles || '').split('|').filter(Boolean), n = {}, rev = {};
  var V = recepcion && t.visitas.filter(function (v) { return v.id === recepcion; })[0];
  if (V) {
    ubicacionesDeVisita(V.id, t.obs, t.revisiones).forEach(function (id) {
      if (id in n || id in rev) return;
      var L = listadoUnidad(V, id, t.obs, t.visitas), k = L.nuevas.length + L.vienen.length;
      if (k) n[id] = k; else rev[id] = 1;
    });
  } else {
    t.obs.forEach(function (o) { if (esVigente(o)) n[o.ubicacion] = (n[o.ubicacion] || 0) + 1; });
    (t.revisiones || []).forEach(function (r) { if (r.estado === 'revisada') rev[r.ubicacion] = 1; });
  }
  var orden = {}, k = 0, porId = {}, hijos = {};
  t.ubicaciones.forEach(function (u) { porId[u.id] = u; if (u.padre) (hijos[u.padre] = hijos[u.padre] || []).push(u); });
  Object.keys(hijos).forEach(function (p) { hijos[p].sort(function (a, b) { return (Number(a.orden) - Number(b.orden)) || String(a.nombre).localeCompare(String(b.nombre), 'es', { numeric: true }); }); });
  var raices = t.ubicaciones.filter(function (u) { return !u.padre; }).sort(function (a, b) { return (Number(a.orden) - Number(b.orden)) || String(a.nombre).localeCompare(String(b.nombre), 'es', { numeric: true }); });
  var rec = function (l, g) { l.forEach(function (u) { orden[u.id] = k++; if (g < 10) rec(hijos[u.id] || [], g + 1); }); };
  rec(raices, 0);
  return Object.keys(n).concat(Object.keys(rev).filter(function (id) { return !n[id]; })).filter(function (id) { return porId[id]; })
    .sort(function (a, b) { return (orden[a] != null ? orden[a] : 1e6) - (orden[b] != null ? orden[b] : 1e6); })
    .map(function (id) { return { id: id, nombre: nombreRecinto(id, t.ubicaciones, niv), n: n[id] || 0 }; });
}

/**
 * Arma el contenido de un informe (sin las fotos, solo sus id). t: tablas del proyecto (como en resumenTablero,
 * más fotos y usuarios). op: { tipo, recepcion, ubicacion, fotos ('si'|'no'), grupo, correlativo, emitido, emisor, hoy }.
 *  - recinto: las observaciones vigentes de una unidad (de una visita o de todas), numeradas y con fotos.
 *  - consolidado: dashboard y todas las observaciones emitidas a la fecha (no anuladas), con o sin fotos.
 *  - resumen: solo el dashboard.
 * Devuelve { error } si falta algo o el detalle es demasiado grande.
 */
function armarInforme(t, op) {
  var pr = t.proyecto, porId = {}, nomUsr = {};
  t.ubicaciones.forEach(function (u) { porId[u.id] = u; });
  (t.usuarios || []).forEach(function (u) { nomUsr[u.correo] = u.nombre || u.correo; });
  var niv = String(pr.niveles || '').split('|').filter(Boolean);
  var ruta = function (id) { var r = [], y = porId[id], g = 0; while (y && g++ < 12) { r.unshift(y); y = porId[y.padre]; } return r; };
  var tipo = TIPOS_INFORME[op.tipo] ? op.tipo : '';
  if (!tipo) return { error: 'Elija el tipo de informe.' };
  var conFotos = tipo === 'recinto' || (tipo === 'consolidado' && op.fotos === 'si');
  var alcance = [], obs = t.obs.slice(), vis = null, ub = null, nomRec = '', listaRec = null;
  if (tipo === 'recinto') {
    if (op.recepcion) {
      vis = t.visitas.filter(function (v) { return v.id === op.recepcion; })[0];
      if (!vis || !vis.n_visita) return { error: 'Elija una visita que ya esté en el servidor.' };
    }
    ub = porId[op.ubicacion];
    if (!ub) return { error: 'Elija el recinto.' };
    if (vis) {
      /* En una revisión (R1, R2…): las nuevas y las que vienen pendientes de antes; aparte, las levantadas en ella. */
      listaRec = listadoUnidad(vis, ub.id, t.obs, t.visitas);
      obs = listaRec.nuevas.concat(listaRec.vienen);
    } else {
      obs = obs.filter(function (o) { return o.ubicacion === ub.id && esVigente(o); });
    }
    nomRec = nombreRecinto(ub.id, t.ubicaciones, niv);
    alcance.push(['Recinto', nomRec]);
    alcance.push(['Ubicación', textoUbicacion(ruta(ub.id), niv, '')]);
    var tip = ub.tipologia && (t.catalogos || []).filter(function (c) { return c.id === ub.tipologia; })[0];
    if (tip) alcance.push(['Tipología', tip.nombre]);
    if (vis) {
      alcance.push(['Visita', 'Visita ' + vis.n_visita + ' · ' + vis.tipo + ' · ' + fechaCl(vis.fecha)]);
      alcance.push(['ITO a cargo', nomUsr[vis.ito] || vis.ito]);
      if (vis.asistentes) alcance.push(['Asistentes', vis.asistentes]);
      alcance.push(['Estado de la visita', vis.estado === 'cerrada' ? 'Cerrada' + (vis.cerrada_en ? ' el ' + fechaCl(String(vis.cerrada_en).slice(0, 10)) : '') : 'Abierta']);
    } else {
      alcance.push(['Incluye', 'Observaciones vigentes de todas las visitas']);
    }
  } else {
    alcance.push(['Incluye', tipo === 'resumen' ? 'Cifras del proyecto (sin el detalle de cada observación)' :
      'Todas las observaciones emitidas a la fecha (no anuladas), ' + (conFotos ? 'con sus fotos' : 'sin fotos')]);
    if (op.grupo) {
      if (!porId[op.grupo]) return { error: 'El sector elegido ya no existe.' };
      obs = obs.filter(function (o) { return dentroDeNodo(o.ubicacion, op.grupo, porId); });
      alcance.push(['Sector', textoUbicacion(ruta(op.grupo), niv, '')]);
    }
  }
  alcance.push(['Fecha de corte', fechaCl(op.hoy)]);
  var tablero = resumenTablero(t, { obs: obs, grupo: tipo === 'recinto' ? '' : (op.grupo || '') });

  /* Detalle: agrupado por unidad, en el orden de la estructura, y numerado (1, 2, 3…) en todo el informe. */
  var detalle = null, sinObs = [], fotosIds = [];
  if (tipo !== 'resumen') {
    var lista = tipo === 'recinto' ? obs : obs.filter(function (o) { return o.estado !== 'Anulada'; });
    var max = conFotos ? INFORME_MAX_OBS : INFORME_MAX_OBS_SIN_FOTOS;
    if (lista.length > max) return { error: 'El informe tendría ' + lista.length + ' observaciones (máximo ' + max + (conFotos ? ' con fotos' : '') + '). Elija un sector (por ejemplo, un piso)' + (conFotos ? ' o hágalo sin fotos.' : '.') };
    var orden = {};
    hojasOrdenadas(t.ubicaciones).forEach(function (u, i) { orden[u.id] = i; });
    var posNodo = function (id) {   // un nodo con hijos (espacio común de un piso) va antes de sus unidades
      if (orden[id] != null) return orden[id];
      var hs = t.ubicaciones.filter(function (u) { return dentroDeNodo(u.id, id, porId) && orden[u.id] != null; }).map(function (u) { return orden[u.id]; });
      return hs.length ? Math.min.apply(null, hs) - 0.5 : 1e6;
    };
    var fotosDe = {};
    if (conFotos) (t.fotos || []).forEach(function (f) { if (f.estado !== 'quitada' && f.archivo && (f.tipo || 'hallazgo') === 'hallazgo') (fotosDe[f.observacion] = fotosDe[f.observacion] || []).push(f); });
    var grupos = {};
    lista.forEach(function (o) { (grupos[o.ubicacion] = grupos[o.ubicacion] || []).push(o); });
    var sevOrden = { 'Crítica': 0, 'Mayor': 1, 'Menor': 2 }, num = 0;
    detalle = Object.keys(grupos).sort(function (a, b) { return (posNodo(a) - posNodo(b)) || a.localeCompare(b); }).map(function (u) {
      return {
        ubicacion: porId[u] ? nombreRecinto(u, t.ubicaciones, niv) : 'Sin ubicación',
        obs: grupos[u].sort(function (a, b) { return String(a.correlativo).localeCompare(String(b.correlativo)); }).map(function (o) {
          var fs = (fotosDe[o.id] || []).sort(function (a, b) { return ((a.tipo === 'hallazgo' ? 0 : 1) - (b.tipo === 'hallazgo' ? 0 : 1)) || (Number(a.orden) - Number(b.orden)); }).slice(0, INFORME_MAX_FOTOS);
          fs.forEach(function (f) { fotosIds.push(f.id); });
          var e = (t.empresas || []).filter(function (x) { return x.id === o.empresa; })[0];
          return {
            n: ++num, correlativo: o.correlativo, partida: o.partida, severidad: o.severidad, descripcion: o.descripcion, recinto: o.recinto,
            referencia: o.referencia, empresa: e ? e.nombre : '', plazo: o.plazo, vencida: !!(esVigente(o) && o.plazo && String(o.plazo) < op.hoy), estado: estadoObsTexto(o, t.visitas),
            origen: vis && o.recepcion !== vis.id ? origenObs(o, t.visitas) : '',
            /* En el consolidado: en qué revisión se emitió y en cuál se levantó (con fotos, también el número de visita). */
            recorrido: tipo === 'consolidado' ? recorridoObs(o, t.visitas, conFotos) : '',
            registro: (nomUsr[o.creado_por] || o.creado_por || '') + (o.capturada_en ? ' · ' + fechaCl(String(o.capturada_en).slice(0, 10)) : ''),
            fotos: fs.map(function (f) { return f.id; }), dims: fs.map(function (f) { return [Number(f.ancho) || 4, Number(f.alto) || 3]; }),
            sev: sevOrden[o.severidad] != null ? sevOrden[o.severidad] : 3
          };
        })
      };
    });
  }
  /* Levantadas en esta revisión: lista corta, sin fotos. */
  var levantadas = listaRec ? listaRec.levantadas.map(function (o) {
    return { correlativo: o.correlativo, recinto: o.recinto, descripcion: o.descripcion, severidad: o.severidad, origen: origenObs(o, t.visitas).replace(/^Viene de /, ''),
      cuando: o.cerrada_en ? fechaCl(String(o.cerrada_en).slice(0, 10)) : '', por: nomUsr[o.cerrada_por] || o.cerrada_por || '', comentario: o.ultimo_comentario || '' };
  }) : null;
  /* Las cifras de la revisión (nuevas, vienen, levantadas) solo si hay algo de visitas anteriores; si no (por ejemplo, R0), las de siempre. */
  var cifras = listaRec && (listaRec.vienen.length || listaRec.levantadas.length) ? { pendientes: obs.length, nuevas: listaRec.nuevas.length, vienen: listaRec.vienen.length, levantadas: listaRec.levantadas.length,
    criticas: obs.filter(function (o) { return o.severidad === 'Crítica' && o.estado !== 'Cerrada'; }).length } : null;
  var titulo = TIPOS_INFORME[tipo] + (tipo === 'recinto' ? ' · ' + nomRec + (vis ? ' · ' + tipoCorto(vis.tipo) : '') : '');
  return {
    tipo: tipo, titulo: titulo, tituloCorto: TIPOS_INFORME[tipo], correlativo: op.correlativo || '', emitido: op.emitido || '', emisor: op.emisor || '',
    conFotos: conFotos, recinto: nomRec,
    proyecto: { codigo: pr.codigo, nombre: pr.nombre, mandante: pr.mandante, contratista: pr.contratista, direccion: [pr.direccion, pr.comuna].filter(Boolean).join(', ') },
    alcance: alcance, tablero: tablero, detalle: detalle, sinObs: sinObs, fotos: fotosIds, levantadas: levantadas, cifras: cifras,
    resumen: { obs: detalle ? detalle.reduce(function (n, g) { return n + g.obs.length; }, 0) : tablero.n.vigentes, unidades: detalle ? detalle.length : tablero.n.unidades, fotos: fotosIds.length, levantadas: levantadas ? levantadas.length : 0 }
  };
}

/** «Informe del recinto · Piso 4 (Depto 423)» → «Recinto · Piso 4 (Depto 423)». */
function tituloCortoInforme(t) { return String(t || '').replace(/^Informe del recinto/, 'Recinto').replace(/^Informe (de |por )?/, ''); }

/** Nombre de archivo del informe (sin caracteres que Drive o los teléfonos cambien). */
function nombreInforme(inf) {
  var s = inf.correlativo + ' ' + tituloCortoInforme(inf.titulo).replace(/ · /g, ' ') + ' ' + (inf.emitido || '').slice(0, 10);
  return s.replace(/[^\wÁÉÍÓÚÑáéíóúñü .-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) + '.pdf';
}

/*
 * HTML del informe, pensado para convertirse a PDF en Apps Script: solo tablas y estilos simples
 * (el conversor de Google no entiende flex ni grid). fotos: { id: base64 } · logo: dirección o data URI.
 */
function htmlInforme(inf, fotos, logo) {
  var e = escHtml, T = inf.tablero, C = { tinta: '#1E1E1F', gris: '#55565A', linea: '#DADAD7', suave: '#F3F3F1', pet: '#216F79', pista: '#E4E4E1', 'Crítica': '#B42318', 'Mayor': '#A15C07', 'Menor': '#475467' };
  var h = [];
  var css = '@page{size:A4;margin:14mm 13mm 14mm 13mm}' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:9.5pt;color:' + C.tinta + ';margin:0}' +
    'table{border-collapse:collapse;width:100%}td,th{vertical-align:top}' +
    '.cab td{vertical-align:middle}.cab .der{text-align:right}.tit{font-size:15pt;font-weight:bold;letter-spacing:.5pt;color:' + C.tinta + '}' +
    '.sub{font-size:10.5pt;color:' + C.pet + ';font-weight:bold;margin-top:2pt}.num{font-size:9pt;color:' + C.gris + ';margin-top:3pt}' +
    '.raya{height:3pt;background:' + C.pet + ';margin:8pt 0 10pt 0}' +
    '.datos td{padding:3pt 6pt;border-bottom:1px solid ' + C.linea + ';font-size:9pt}.datos .k{width:15%;color:' + C.gris + '}.datos .v{width:35%}' +
    'h2{font-size:10.5pt;text-transform:uppercase;letter-spacing:.6pt;color:' + C.pet + ';margin:14pt 0 5pt 0;padding-bottom:2pt;border-bottom:1px solid ' + C.linea + '}' +
    '.kpi td{border:1px solid ' + C.linea + ';text-align:center;padding:6pt 3pt;width:16.6%}.kpi b{display:block;font-size:16pt}.kpi span{font-size:7.5pt;color:' + C.gris + '}' +
    '.bar td{padding:2pt 4pt;font-size:8.5pt;vertical-align:middle}.bar .et{width:36%}.bar .val{width:12%;text-align:right;white-space:nowrap}' +
    '.bar td.b{width:' + (BARRA_PX + 4) + 'px;white-space:nowrap;line-height:8px;font-size:1px}.bar img{vertical-align:middle}' +
    '.av th{font-size:8pt;color:' + C.gris + ';text-align:center;padding:3pt;border-bottom:1px solid ' + C.linea + '}.av th.iz{text-align:left}' +
    '.av td{font-size:8.5pt;padding:3pt;border-bottom:1px solid ' + C.linea + ';text-align:center}.av td.iz{text-align:left}' +
    '.emp th{font-size:8pt;color:' + C.gris + ';text-align:right;padding:3pt;border-bottom:1px solid ' + C.linea + '}.emp th.iz{text-align:left}' +
    '.emp td{font-size:8.5pt;padding:3pt;border-bottom:1px solid ' + C.linea + ';text-align:right}.emp td.iz{text-align:left}' +
    '.salto{page-break-before:always}.blq{page-break-inside:avoid;margin:0}.blq>tbody>tr>td,.blq>tr>td{padding:0}' +
    'h3{font-size:10pt;margin:12pt 0 4pt 0;padding:4pt 6pt;background:' + C.suave + ';border-left:3pt solid ' + C.pet + '}' +
    '.obs{border:1px solid ' + C.linea + ';margin:0 0 6pt 0;page-break-inside:avoid}.obs td{padding:4pt 6pt}' +
    '.obs .c1{font-weight:bold;font-size:9.5pt}.sev{font-weight:bold;font-size:8pt;text-transform:uppercase}' +
    '.obs .desc{font-size:10pt}.obs .meta{font-size:8pt;color:' + C.gris + '}.fotos td{padding:3pt;width:50%;text-align:center}' +
    '.fotos img{width:250px;border:1px solid ' + C.linea + '}' +
    '.par{page-break-inside:avoid;margin:0 0 6pt 0}.par>tbody>tr>td,.par>tr>td{padding:0;vertical-align:top}' +
    '.tar{border:1px solid ' + C.linea + '}.tar td{padding:3pt 5pt;vertical-align:top}' +
    '.tar .nro{width:18pt;color:' + C.pet + ';font-weight:bold;font-size:11pt;text-align:center;vertical-align:middle;padding:3pt 2pt;border-right:1px solid ' + C.linea + '}' +
    '.tar .c1{font-weight:bold;font-size:8.5pt;vertical-align:middle}.tar .sv{text-align:right;vertical-align:middle;white-space:nowrap}' +
    '.tar .desc{font-size:9pt}.tar .meta{font-size:7.5pt;color:' + C.gris + '}.tar .fo{text-align:center;padding:2pt 4pt 5pt 4pt}.tar .fo td{padding:0 2pt;text-align:center;vertical-align:middle}' +
    '.lst th{font-size:7.5pt;color:' + C.gris + ';text-align:left;padding:3pt;border-bottom:1px solid ' + C.tinta + '}' +
    '.lst td{font-size:8pt;padding:2.5pt 3pt;border-bottom:1px solid ' + C.linea + '}.lst tr{page-break-inside:avoid}' +
    '.lst .gr td{background:' + C.suave + ';font-weight:bold;font-size:8.5pt;padding:4pt 3pt;border-bottom:1px solid ' + C.linea + '}' +
    '.pie{margin-top:16pt;padding-top:5pt;border-top:1px solid ' + C.linea + ';font-size:7.5pt;color:' + C.gris + '}' +
    '.nota{font-size:8pt;color:' + C.gris + ';margin:3pt 0}';
  h.push('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + e(inf.correlativo + ' ' + inf.titulo) + '</title><style>' + css + '</style></head><body>');
  h.push('<table class="cab"><tr><td style="width:40%">' + (logo ? '<img src="' + logo + '" width="190" alt="GIP Gestión Integral de Proyectos">' : '<b>GIP Gestión Integral de Proyectos</b>') + '</td>' +
    '<td class="der"><div class="tit">INFORME DE OBSERVACIONES</div><div class="sub">' + e(inf.tituloCorto) + '</div>' +
    '<div class="num">' + e(inf.correlativo) + (inf.emitido ? ' · ' + e(fechaCl(inf.emitido.slice(0, 10))) : '') + '</div></td></tr></table><div class="raya"></div>');
  var P = inf.proyecto, filasDatos = [['Proyecto', P.codigo + ' · ' + P.nombre]];
  if (P.mandante) filasDatos.push(['Mandante', P.mandante]);
  if (P.contratista) filasDatos.push(['Contratista', P.contratista]);
  if (P.direccion) filasDatos.push(['Dirección', P.direccion]);
  filasDatos = filasDatos.concat(inf.alcance);
  /* Datos en dos columnas (el proyecto, ancho completo), para que el detalle parta en la primera hoja. */
  var celdas = function (r) { return '<td class="k">' + e(r[0]) + '</td><td class="v">' + e(r[1]) + '</td>'; };
  var dt = ['<tr>' + celdas(filasDatos[0]).replace('<td class="v">', '<td class="v" colspan="3">') + '</tr>'];
  for (var q = 1; q < filasDatos.length; q += 2) dt.push('<tr>' + celdas(filasDatos[q]) + (filasDatos[q + 1] ? celdas(filasDatos[q + 1]) : '<td></td><td></td>') + '</tr>');
  h.push('<table class="datos">' + dt.join('') + '</table>');

  /* ---- dashboard: cada sección va en un bloque que no se corta entre páginas ---- */
  var B = [], secs = [];
  var cerrar = function () { if (B.length) secs.push('<table class="blq"><tr><td>' + B.join('') + '</td></tr></table>'); B = []; };
  var kp = inf.cifras ? [['Pendientes', inf.cifras.pendientes], ['Nuevas en esta revisión', inf.cifras.nuevas], ['Vienen de revisiones anteriores', inf.cifras.vienen], ['Levantadas en esta revisión', inf.cifras.levantadas], ['Críticas', inf.cifras.criticas]] :
    inf.tipo === 'recinto' ? [['Observaciones', T.n.vigentes], ['Críticas', T.n.criticas], ['Mayores', T.n.mayores], ['Menores', T.n.menores], ['Plazo vencido', T.n.vencidas]] :
    inf.tipo === 'consolidado' ? [['Emitidas a la fecha', T.n.emitidas], ['Vigentes', T.n.vigentes], ['Críticas', T.n.criticas], ['Mayores', T.n.mayores], ['Menores', T.n.menores], ['Plazo vencido', T.n.vencidas], ['Unidades con obs.', T.n.unidades]] :
    [['Vigentes', T.n.vigentes], ['Críticas', T.n.criticas], ['Mayores', T.n.mayores], ['Menores', T.n.menores], ['Plazo vencido', T.n.vencidas], ['Unidades con obs.', T.n.unidades]];
  var anchoKp = Math.floor(1000 / kp.length) / 10;
  cerrar(); B.push('<h2>Resumen</h2><table class="kpi"><tr>' + kp.map(function (k) {
    var col = (k[0] === 'Críticas' || k[0] === 'Plazo vencido') && k[1] ? C['Crítica'] : C.tinta;
    return '<td style="width:' + anchoKp + '%"><b style="color:' + col + '">' + k[1] + '</b><span>' + e(k[0]) + '</span></td>';
  }).join('') + '</tr></table>');
  B.push('<p class="nota">' + (inf.cifras ? 'Pendientes = las nuevas de esta revisión más las que vienen sin levantar de revisiones anteriores (mantienen su número).' :
    inf.tipo === 'recinto' ? 'Observaciones vigentes (no anuladas ni cerradas) de este recinto.' :
    (inf.tipo === 'consolidado' ? 'Emitidas = registradas y no anuladas, incluidas las cerradas' + (T.n.cerradas ? ' (' + T.n.cerradas + ')' : '') + '. Vigentes = no anuladas ni cerradas; críticas, mayores, menores y plazo vencido se cuentan sobre las vigentes.' :
      'Vigentes = observaciones no anuladas ni cerradas' + (T.n.anuladas ? ' · ' + T.n.anuladas + ' anulada' + (T.n.anuladas === 1 ? '' : 's') + ' no se cuentan' : '') + '.') +
    ' Plazo vencido = vigentes con plazo anterior a la fecha de corte.') + '</p>');
  var pix = function (k, w) { return w > 0 ? '<img src="data:image/png;base64,' + (PIXEL_INF[k] || PIXEL_INF.pet) + '" width="' + w + '" height="8" alt="">' : ''; };
  var barras = function (lst, max, color, extra) {
    return '<table class="bar">' + lst.map(function (x) {
      var w = max ? Math.round(BARRA_PX * x.n / max) : 0, k = typeof color === 'function' ? color(x) : color;
      if (x.n && w < 2) w = 2;
      return '<tr><td class="et">' + e(x.nombre) + '</td><td class="b">' + pix(k, w) + pix('pista', BARRA_PX - w) + '</td>' +
        '<td class="val">' + x.n + (extra ? extra(x) : '') + '</td></tr>';
    }).join('') + '</table>';
  };
  if (inf.tipo !== 'recinto') {
    var S = T.seguimiento;
    if (S && S.filas.length) {
      /* Barra corta del % levantado (con PNG de 1 px, como las demás: el conversor de Google no pinta fondos). */
      var mini = function (pc) { var w = Math.round(50 * pc / 100); return pix('pet', w) + pix('pista', 50 - w); };
      var filaS = function (x, total) {
        return '<tr' + (total ? ' style="font-weight:bold"' : '') + '><td class="iz"' + (total ? ' style="border-top:1px solid ' + C.tinta + '"' : '') + '>' + e(total ? 'Total a la fecha' : x.tipo) + '</td>' +
          [x.visitas, total ? '' : x.vienen, x.nuevas, x.levantadas, x.pendientes].map(function (v) { return '<td' + (total ? ' style="border-top:1px solid ' + C.tinta + '"' : '') + '>' + (v === '' ? '' : v) + '</td>'; }).join('') +
          '<td style="white-space:nowrap' + (total ? ';border-top:1px solid ' + C.tinta : '') + (x.pc === 100 ? ';color:' + C.pet : '') + '">' + mini(x.pc) + ' ' + x.pc + '%</td></tr>';
      };
      cerrar(); B.push('<h2>Seguimiento por revisión</h2>' +
        '<table class="emp"><tr><th class="iz">Revisión</th><th>Visitas</th><th>Venían de antes</th><th>Nuevas</th><th>Levantadas</th><th>Pendientes que pasan a la siguiente</th><th>% levantado</th></tr>' +
        S.filas.map(function (x) { return filaS(x); }).join('') +
        (S.filas.length > 1 ? filaS({ visitas: S.visitas, nuevas: S.emitidas, levantadas: S.levantadas, pendientes: S.pendientes, pc: S.pc }, true) : '') + '</table>' +
        '<p class="nota">Pendientes que pasan = venían de antes + nuevas − levantadas: siguen abiertas al terminar esa revisión y pasan a la siguiente (en la última, son las pendientes a la fecha). ' +
        '% levantado = levantadas hasta esa revisión sobre las emitidas hasta ella. No se cuentan las anuladas.</p>');
    }
    var maxSev = Math.max.apply(null, T.severidad.map(function (x) { return x.n; }).concat([1]));
    cerrar(); B.push('<h2>Severidad (vigentes)</h2>' + barras(T.severidad, maxSev, function (x) { return x.nombre; }));
    if (T.avance.tipos.length) {
      cerrar(); B.push('<h2>Avance de revisión de unidades</h2><p class="nota">' + T.avance.total + ' unidades' + (T.avance.tipologias.length ? ' (' + e(T.avance.tipologias.join(', ')) + ')' : '') + '. Una unidad cuenta como revisada en un tipo de visita si tiene observaciones en esa visita o se marcó «Revisada».</p>');
      B.push(barras(T.avance.tipos.map(function (x) { return { nombre: x.tipo, n: x.r.pc, r: x.r }; }), 100, 'pet', function (x) { return '% <span style="color:' + C.gris + ';font-size:7.5pt">' + x.r.revisadas + '/' + x.r.total + '</span>'; }));
      if (T.avance.grupos.length > 1) {
        B.push('<table class="av" style="margin-top:6pt"><tr><th class="iz">Sector</th><th>Unid.</th>' + T.avance.tipos.map(function (x) { return '<th>' + e(x.corto) + '</th>'; }).join('') + '</tr>' +
          T.avance.grupos.map(function (g) { return '<tr><td class="iz">' + e(g.nombre) + '</td><td>' + g.total + '</td>' + g.porTipo.map(function (r) { return '<td' + (r.pc === 100 ? ' style="font-weight:bold;color:' + C.pet + '"' : '') + '>' + r.pc + '%<span style="color:' + C.gris + ';font-size:7pt"> ' + r.revisadas + '/' + r.total + '</span></td>'; }).join('') + '</tr>'; }).join('') + '</table>');
      }
    }
    if (T.partidas.length) {
      var maxP = T.partidas.reduce(function (m, x) { return Math.max(m, x.n); }, 1);
      cerrar(); B.push('<h2>Observaciones vigentes por partida</h2>' + barras(T.partidas, maxP, 'pet', function (x) { return x.criticas ? ' <span style="color:' + C['Crítica'] + '">(' + x.criticas + ' crít.)</span>' : ''; }));
    }
    if (T.empresas.length) {
      cerrar(); B.push('<h2>Empresas responsables</h2><table class="emp"><tr><th class="iz">Empresa</th><th>Vigentes</th><th>Críticas</th><th>Plazo vencido</th></tr>' +
        T.empresas.map(function (x) { return '<tr><td class="iz">' + e(x.nombre) + '</td><td>' + x.n + '</td><td>' + (x.criticas || '—') + '</td><td>' + (x.vencidas || '—') + '</td></tr>'; }).join('') + '</table>');
    }
    if (T.evolucion.length) {
      var maxE = T.evolucion.reduce(function (m, x) { return Math.max(m, x.n); }, 1);
      cerrar(); B.push('<h2>Evolución por visita</h2><p class="nota">Observaciones nuevas registradas en cada visita (no anuladas) y, aparte, las de visitas anteriores que se levantaron en ella.</p>' +
        barras(T.evolucion.map(function (x) { return { nombre: x.titulo + ' · ' + fechaCl(x.fecha), n: x.n, criticas: x.criticas, lev: x.levantadas }; }), maxE, 'pet', function (x) { return (x.criticas ? ' <span style="color:' + C['Crítica'] + '">(' + x.criticas + ' crít.)</span>' : '') + (x.lev ? ' <span style="color:' + C.pet + '">· ' + x.lev + ' levantada' + (x.lev === 1 ? '' : 's') + '</span>' : ''); }));
    }
  }
  cerrar();
  h.push(secs.join(''));

  /* ---- detalle: tarjetas compactas (dos por fila, con fotos) o lista sin fotos ---- */
  var img = function (id, d, caja) {
    var w = d[0] || 4, al = d[1] || 3, k = Math.min(caja[0] / w, caja[1] / al);
    return '<img src="data:image/' + (String(fotos[id]).slice(0, 5) === 'iVBOR' ? 'png' : 'jpeg') + ';base64,' + fotos[id] + '" width="' + Math.round(w * k) + '" height="' + Math.round(al * k) + '" alt="Foto">';
  };
  var tarjeta = function (o) {
    var fs = [];
    o.fotos.forEach(function (id, k) { if (fotos && fotos[id]) fs.push([id, o.dims && o.dims[k] || [4, 3]]); });
    var caja = fs.length === 1 ? [300, 210] : [158, 150];
    var dest = o.origen || o.recorrido || '';
    var meta = [dest, o.referencia ? 'Ref.: ' + o.referencia : '', o.partida, 'Responsable: ' + (o.empresa || 'sin asignar'),
      'Plazo: ' + (o.plazo ? fechaCl(o.plazo) + (o.vencida ? ' (vencido)' : '') : '—'), !o.recorrido && o.estado && o.estado !== 'Abierta' ? 'Estado: ' + o.estado : '', 'Registró: ' + o.registro].filter(Boolean);
    if (dest) meta[0] = '<b style="color:' + (o.recorrido && !/^Emitida/.test(o.recorrido) ? C.tinta : C.pet) + '">' + e(dest) + '</b>';
    return '<table class="tar"><tr><td class="nro" bgcolor="#E6F0F2">' + o.n + '</td><td class="c1">' + e(o.correlativo) + (o.recinto ? ' · ' + e(o.recinto) : '') + '</td><td class="sv"><span class="sev" style="color:' + (C[o.severidad] || C.gris) + '">' + e(o.severidad) + '</span></td></tr>' +
      '<tr><td colspan="3" class="desc">' + e(o.descripcion) + '</td></tr>' +
      '<tr><td colspan="3" class="meta">' + meta.map(function (x, k) { return k === 0 && dest ? x : e(x); }).join(' · ') + '</td></tr>' +
      (fs.length ? '<tr><td colspan="3" class="fo"><table><tr>' + fs.map(function (x) { return '<td>' + img(x[0], x[1], caja) + '</td>'; }).join('') + '</tr></table></td></tr>' : '') +
      '</table>';
  };
  if (inf.detalle) {
    var total = inf.detalle.reduce(function (n, g) { return n + g.obs.length; }, 0);
    if (inf.tipo === 'recinto') h.push('<h2>' + (inf.cifras ? 'Observaciones pendientes' : 'Observaciones') + ' (' + total + ')</h2>');
    else h.push('<div class="salto"></div><h2>Detalle de observaciones (' + total + ')</h2>');
    if (!total) h.push('<p>' + (inf.cifras ? 'No quedan observaciones pendientes en este recinto.' : inf.tipo === 'recinto' ? 'No hay observaciones vigentes en este recinto.' : 'No hay observaciones emitidas en este alcance.') + '</p>');
    if (inf.conFotos) {
      inf.detalle.forEach(function (g) {
        for (var k = 0; k < g.obs.length; k += 2) {
          /* El título de la unidad va en el mismo bloque que su primera fila, para que no quede solo al final de una hoja. */
          var tit = k === 0 && inf.tipo !== 'recinto' ? '<tr><td colspan="3"><h3>' + e(g.ubicacion) + '</h3></td></tr>' : '';
          h.push('<table class="par">' + tit + '<tr><td style="width:49.2%">' + tarjeta(g.obs[k]) + '</td><td style="width:1.6%"></td><td style="width:49.2%">' + (g.obs[k + 1] ? tarjeta(g.obs[k + 1]) : '') + '</td></tr></table>');
        }
      });
    } else if (total) {
      var rec = inf.tipo === 'consolidado';
      h.push('<table class="lst"><thead><tr><th style="width:4%">N°</th><th style="width:14%">Correlativo</th><th style="width:' + (rec ? 9 : 11) + '%">Recinto</th><th style="width:' + (rec ? 11 : 13) + '%">Partida</th><th>Descripción</th><th style="width:7%">Sev.</th><th style="width:' + (rec ? 11 : 13) + '%">Responsable</th><th style="width:8%">Plazo</th><th style="width:' + (rec ? 13 : 7) + '%">Estado</th></tr></thead><tbody>' +
        inf.detalle.map(function (g) {
          return '<tr class="gr"><td colspan="9">' + e(g.ubicacion) + '</td></tr>' + g.obs.map(function (o) {
            return '<tr><td>' + o.n + '</td><td>' + e(o.correlativo) + '</td><td>' + e(o.recinto || '—') + '</td><td>' + e(o.partida) + '</td><td>' + e(o.descripcion) + (o.referencia ? ' <span style="color:' + C.gris + '">(' + e(o.referencia) + ')</span>' : '') + '</td>' +
              '<td style="color:' + (C[o.severidad] || C.gris) + ';font-weight:bold">' + e(o.severidad) + '</td><td>' + e(o.empresa || '—') + '</td><td style="white-space:nowrap' + (o.vencida ? ';color:' + C['Crítica'] : '') + '">' + (o.plazo ? e(fechaCl(o.plazo)) : '—') + '</td>' +
              (o.recorrido ? '<td' + (/^Emitida/.test(o.recorrido) ? ' style="color:' + C.pet + '"' : '') + '>' + o.recorrido.split(' · ').map(e).join('<br>') + '</td>' : '<td>' + e(o.estado) + '</td>') + '</tr>';
          }).join('');
        }).join('') + '</tbody></table>');
    }
  }
  if (inf.levantadas && inf.levantadas.length) {
    h.push('<table class="par"><tr><td><h2>Levantadas en esta revisión (' + inf.levantadas.length + ')</h2></td></tr></table>');
    h.push('<table class="lst"><thead><tr><th style="width:15%">Correlativo</th><th style="width:12%">Recinto</th><th>Descripción</th><th style="width:12%">Venía de</th><th style="width:17%">Levantada</th><th style="width:16%">Comentario</th></tr></thead><tbody>' +
      inf.levantadas.map(function (o) {
        return '<tr><td>' + e(o.correlativo) + '</td><td>' + e(o.recinto || '—') + '</td><td>' + e(o.descripcion) + '</td><td>' + e(o.origen) + '</td><td>' + e([o.cuando, o.por].filter(Boolean).join(' · ')) + '</td><td>' + e(o.comentario || '—') + '</td></tr>';
      }).join('') + '</tbody></table>');
  }
  h.push('<div class="pie">' + e(inf.correlativo) + ' · ' + e(inf.titulo) + ' · Emitido ' + e(fechaCl((inf.emitido || '').slice(0, 10))) + (inf.emitido && inf.emitido.length > 15 ? ' ' + e(inf.emitido.slice(11, 16)) : '') + (inf.emisor ? ' por ' + e(inf.emisor) : '') +
    '<br>Generado con GIP · ITO Recepciones. GIP Gestión Integral de Proyectos · gipchile.com</div>');
  h.push('</body></html>');
  return h.join('');
}
