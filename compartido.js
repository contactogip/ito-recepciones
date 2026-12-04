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
    recepciones: ['Recepción de partida', 'Recepción provisoria', 'Recepción definitiva'],
    otra: 'Otra',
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
      ],
      recepciones: ['R0 · Primera revisión', 'R1 · Segunda revisión', 'Rf · Revisión final', 'Pre-entrega de unidades', 'Espacios comunes']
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
      ],
      recepciones: ['Entrega de habilitación']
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
      ],
      recepciones: ['Recepción de recintos clínicos']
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
      ],
      recepciones: ['Recepción de nave']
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
      ],
      recepciones: ['Entrega de locales']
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
      ],
      recepciones: ['Pre-entrega de habitaciones']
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
      ],
      recepciones: []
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
      ],
      recepciones: ['Recepción de tramo']
    },
    'Otro': {
      niveles: ['Sector', 'Área', 'Recinto'],
      partidas: [],
      tipologias: [],
      recepciones: []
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
  fila('gip', 'recepcion', b.otra, '', '', 9990);
  b.plazos.forEach(function (p, i) { fila('gip', 'plazo', p[0], '', p[1], (i + 1) * 10); });
  TIPOS_PROYECTO.forEach(function (t) {
    var x = BIBLIOTECA.tipos[t], a = 'tipo:' + t;
    fila(a, 'niveles', t, '', x.niveles.join('|'), 10);
    partidas(a, x.partidas, 5000);
    x.tipologias.forEach(function (tp, i) { fila(a, 'tipologia', tp[0], '', tp[1].join('|'), (i + 1) * 10); });
    x.recepciones.forEach(function (r, i) { fila(a, 'recepcion', r, '', '', (i + 1) * 10); });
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

/** Nombre corto de un tipo de visita: «R0 · Primera revisión» → «R0». */
function tipoCorto(t) { var s = String(t || ''); var i = s.indexOf(' · '); return i > 0 && i <= 12 ? s.slice(0, i) : s; }

function sinTildes(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function claveTexto(s) { return sinTildes(String(s == null ? '' : s)).toLowerCase().replace(/\s+/g, ' ').trim(); }
function claveRuta(r) { return r.map(claveTexto).join('|'); }
function limpiarLista(s) {
  var vistos = {};
  return String(s || '').split('|').map(function (x) { return x.trim().slice(0, 60); })
    .filter(function (x) { var k = claveTexto(x); if (!x || vistos[k]) return false; vistos[k] = 1; return true; }).join('|');
}
