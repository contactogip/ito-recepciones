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

/* ======================================================================= Dashboard e informes */

/*
 * Lo usan la pantalla Reportes de la app, el servidor (para armar el PDF) y la demostración,
 * así las cifras del dashboard y las del informe son siempre las mismas.
 * Estados que no cuentan como vigentes: Anulada y Cerrada.
 */
var SEVERIDADES_INF = ['Crítica', 'Mayor', 'Menor'];
var NO_VIGENTES = { 'Anulada': 1, 'Cerrada': 1 };
var TIPOS_INFORME = {
  visita: 'Informe de visita',
  consolidado: 'Consolidado del proyecto',
  empresa: 'Informe por empresa responsable',
  resumen: 'Resumen ejecutivo'
};
var INFORME_MAX_OBS = 300;      // más que esto en el detalle: se pide filtrar por piso o empresa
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

  /* Avance de unidades por tipo de visita (R0, R1, Rf…), con las tipologías que ya se revisaron. */
  var orden = (t.catalogos || []).filter(function (c) { return c.tipo === 'recepcion'; }).sort(function (a, b) { return Number(a.orden) - Number(b.orden); }).map(function (c) { return c.nombre; });
  var usados = {};
  visitas.forEach(function (v) { usados[v.tipo] = 1; });
  var tipos = orden.filter(function (x) { return usados[x]; });
  Object.keys(usados).sort().forEach(function (x) { if (tipos.indexOf(x) < 0) tipos.push(x); });
  var marca = {};
  var marcar = function (ub, v) { (marca[ub] = marca[ub] || {})[v.tipo] = 1; };
  t.obs.forEach(function (o) { var v = visId[o.recepcion]; if (v && o.estado !== 'Anulada') marcar(o.ubicacion, v); });
  (t.revisiones || []).forEach(function (r) { var v = visId[r.recepcion]; if (v && r.estado === 'revisada') marcar(r.ubicacion, v); });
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

  /* Evolución por visita: observaciones nuevas (vigentes) en cada visita, de la más antigua a la más nueva. */
  var nuevas = {};
  todas.forEach(function (o) { if (!esVigente(o)) return; var x = nuevas[o.recepcion] || (nuevas[o.recepcion] = { n: 0, criticas: 0 }); x.n++; if (o.severidad === 'Crítica') x.criticas++; });
  var evolucion = visitas.filter(function (v) { return v.n_visita; }).sort(function (a, b) { return Number(a.n_visita) - Number(b.n_visita); }).map(function (v) {
    var x = nuevas[v.id] || { n: 0, criticas: 0 };
    return { id: v.id, titulo: 'Visita ' + v.n_visita + ' · ' + tipoCorto(v.tipo), fecha: v.fecha, n: x.n, criticas: x.criticas };
  });

  return {
    n: { vigentes: vig.length, criticas: sev['Crítica'] || 0, mayores: sev['Mayor'] || 0, menores: sev['Menor'] || 0, anuladas: est['Anulada'] || 0, vencidas: vencidas, unidades: Object.keys(unidadesObs).length, visitas: visitas.filter(function (v) { return v.n_visita; }).length },
    severidad: SEVERIDADES_INF.map(function (s) { return { nombre: s, n: sev[s] || 0 }; }),
    estados: Object.keys(est).sort().map(function (k) { return { nombre: k, n: est[k] }; }),
    partidas: partidas, empresas: empresas, avance: avance, evolucion: evolucion
  };
}

/**
 * Arma el contenido de un informe (sin las fotos, solo sus id). t: tablas del proyecto (como en resumenTablero,
 * más fotos y usuarios). op: { tipo, recepcion, empresa, grupo, correlativo, emitido, emisor, hoy }.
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
  var alcance = [], obs = t.obs.slice(), vis = null, emp = null;
  if (tipo === 'visita') {
    vis = t.visitas.filter(function (v) { return v.id === op.recepcion; })[0];
    if (!vis || !vis.n_visita) return { error: 'Elija una visita que ya esté en el servidor.' };
    obs = obs.filter(function (o) { return o.recepcion === vis.id; });
    alcance.push(['Visita', 'Visita ' + vis.n_visita + ' · ' + vis.tipo + ' · ' + fechaCl(vis.fecha)]);
    alcance.push(['ITO a cargo', nomUsr[vis.ito] || vis.ito]);
    if (vis.asistentes) alcance.push(['Asistentes', vis.asistentes]);
    alcance.push(['Estado de la visita', vis.estado === 'cerrada' ? 'Cerrada' + (vis.cerrada_en ? ' el ' + fechaCl(String(vis.cerrada_en).slice(0, 10)) : '') : 'Abierta']);
    if (vis.comentario) alcance.push(['Comentario', vis.comentario]);
  } else if (tipo === 'empresa') {
    var eid = String(op.empresa || '');
    emp = eid === 'sin' ? { id: '', nombre: 'Sin responsable asignado' } : (t.empresas || []).filter(function (e) { return e.id === eid; })[0];
    if (!emp) return { error: 'Elija la empresa responsable.' };
    obs = obs.filter(function (o) { return (o.empresa || '') === emp.id || (!emp.id && !(t.empresas || []).some(function (e) { return e.id === o.empresa; })); });
    alcance.push(['Empresa responsable', emp.nombre + (emp.rut ? ' · RUT ' + emp.rut : '')]);
    if (emp.contacto || emp.correo) alcance.push(['Contacto', [emp.contacto, emp.correo].filter(Boolean).join(' · ')]);
    alcance.push(['Incluye', 'Observaciones vigentes de todas las visitas']);
  } else {
    alcance.push(['Incluye', tipo === 'resumen' ? 'Cifras del proyecto (sin el detalle de cada observación)' : 'Observaciones vigentes de todas las visitas']);
  }
  if (op.grupo) {
    if (!porId[op.grupo]) return { error: 'El sector elegido ya no existe.' };
    obs = obs.filter(function (o) { return dentroDeNodo(o.ubicacion, op.grupo, porId); });
    alcance.push(['Sector', textoUbicacion(ruta(op.grupo), niv, '')]);
  }
  alcance.push(['Fecha de corte', fechaCl(op.hoy)]);
  var tablero = resumenTablero(t, { obs: obs, grupo: op.grupo || '' });

  /* Detalle: observaciones vigentes agrupadas por unidad, en el orden de la estructura. */
  var detalle = null, sinObs = [], fotosIds = [];
  if (tipo !== 'resumen') {
    var vigentes = obs.filter(esVigente);
    if (vigentes.length > INFORME_MAX_OBS) return { error: 'El informe tendría ' + vigentes.length + ' observaciones (máximo ' + INFORME_MAX_OBS + '). Elija un sector (por ejemplo, un piso)' + (tipo === 'consolidado' ? ' o haga un informe por empresa.' : '.') };
    var orden = {};
    hojasOrdenadas(t.ubicaciones).forEach(function (u, i) { orden[u.id] = i; });
    var fotosDe = {};
    (t.fotos || []).forEach(function (f) { if (f.estado !== 'quitada' && f.archivo) (fotosDe[f.observacion] = fotosDe[f.observacion] || []).push(f); });
    var grupos = {};
    vigentes.forEach(function (o) { (grupos[o.ubicacion] = grupos[o.ubicacion] || []).push(o); });
    var sevOrden = { 'Crítica': 0, 'Mayor': 1, 'Menor': 2 };
    detalle = Object.keys(grupos).sort(function (a, b) { return ((orden[a] != null ? orden[a] : 1e6) - (orden[b] != null ? orden[b] : 1e6)) || a.localeCompare(b); }).map(function (ub) {
      return {
        ubicacion: textoUbicacion(ruta(ub), niv, '') || 'Sin ubicación',
        obs: grupos[ub].sort(function (a, b) { return String(a.correlativo).localeCompare(String(b.correlativo)); }).map(function (o) {
          var fs = (fotosDe[o.id] || []).sort(function (a, b) { return ((a.tipo === 'hallazgo' ? 0 : 1) - (b.tipo === 'hallazgo' ? 0 : 1)) || (Number(a.orden) - Number(b.orden)); }).slice(0, INFORME_MAX_FOTOS);
          fs.forEach(function (f) { fotosIds.push(f.id); });
          var e = (t.empresas || []).filter(function (x) { return x.id === o.empresa; })[0];
          return {
            correlativo: o.correlativo, partida: o.partida, severidad: o.severidad, descripcion: o.descripcion, recinto: o.recinto,
            referencia: o.referencia, empresa: e ? e.nombre : '', plazo: o.plazo, vencida: !!(o.plazo && String(o.plazo) < op.hoy), estado: o.estado,
            registro: (nomUsr[o.creado_por] || o.creado_por || '') + (o.capturada_en ? ' · ' + fechaCl(String(o.capturada_en).slice(0, 10)) : ''),
            fotos: fs.map(function (f) { return f.id; }), sev: sevOrden[o.severidad] != null ? sevOrden[o.severidad] : 3
          };
        })
      };
    });
    if (tipo === 'visita') {
      (t.revisiones || []).forEach(function (r) {
        if (r.recepcion === vis.id && r.estado === 'revisada' && !grupos[r.ubicacion] && (!op.grupo || dentroDeNodo(r.ubicacion, op.grupo, porId))) sinObs.push({ id: r.ubicacion, t: textoUbicacion(ruta(r.ubicacion), niv, ''), o: orden[r.ubicacion] != null ? orden[r.ubicacion] : 1e6 });
      });
      sinObs = sinObs.sort(function (a, b) { return a.o - b.o; }).map(function (x) { return x.t; });
    }
  }
  var titulo = TIPOS_INFORME[tipo] + (tipo === 'visita' ? ' · Visita ' + vis.n_visita + ' ' + tipoCorto(vis.tipo) : tipo === 'empresa' ? ' · ' + emp.nombre : '');
  return {
    tipo: tipo, titulo: titulo, tituloCorto: TIPOS_INFORME[tipo], correlativo: op.correlativo || '', emitido: op.emitido || '', emisor: op.emisor || '',
    proyecto: { codigo: pr.codigo, nombre: pr.nombre, mandante: pr.mandante, contratista: pr.contratista, direccion: [pr.direccion, pr.comuna].filter(Boolean).join(', ') },
    alcance: alcance, tablero: tablero, detalle: detalle, sinObs: sinObs, fotos: fotosIds,
    resumen: { obs: detalle ? detalle.reduce(function (n, g) { return n + g.obs.length; }, 0) : tablero.n.vigentes, unidades: detalle ? detalle.length : tablero.n.unidades, fotos: fotosIds.length }
  };
}

/** Nombre de archivo del informe (sin caracteres que Drive o los teléfonos cambien). */
function nombreInforme(inf) {
  var s = inf.correlativo + ' ' + inf.titulo.replace(/^Informe (de |por )?/, '').replace(/ · /g, ' ') + ' ' + (inf.emitido || '').slice(0, 10);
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
    '.datos td{padding:3pt 6pt;border-bottom:1px solid ' + C.linea + ';font-size:9pt}.datos .k{width:28%;color:' + C.gris + '}' +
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
  h.push('<table class="datos">' + filasDatos.map(function (r) { return '<tr><td class="k">' + e(r[0]) + '</td><td>' + e(r[1]) + '</td></tr>'; }).join('') + '</table>');

  /* ---- dashboard: cada sección va en un bloque que no se corta entre páginas ---- */
  var B = [], secs = [];
  var cerrar = function () { if (B.length) secs.push('<table class="blq"><tr><td>' + B.join('') + '</td></tr></table>'); B = []; };
  var kp = [['Vigentes', T.n.vigentes], ['Críticas', T.n.criticas], ['Mayores', T.n.mayores], ['Menores', T.n.menores], ['Plazo vencido', T.n.vencidas], ['Unidades con obs.', T.n.unidades]];
  cerrar(); B.push('<h2>Resumen</h2><table class="kpi"><tr>' + kp.map(function (k, i) {
    var col = i === 1 && k[1] ? C['Crítica'] : i === 4 && k[1] ? C['Crítica'] : C.tinta;
    return '<td><b style="color:' + col + '">' + k[1] + '</b><span>' + e(k[0]) + '</span></td>';
  }).join('') + '</tr></table>');
  B.push('<p class="nota">Vigentes = observaciones no anuladas ni cerradas' + (T.n.anuladas ? ' · ' + T.n.anuladas + ' anulada' + (T.n.anuladas === 1 ? '' : 's') + ' no se cuentan' : '') + '. Plazo vencido = vigentes con plazo anterior a la fecha de corte.</p>');
  var pix = function (k, w) { return w > 0 ? '<img src="data:image/png;base64,' + (PIXEL_INF[k] || PIXEL_INF.pet) + '" width="' + w + '" height="8" alt="">' : ''; };
  var barras = function (lst, max, color, extra) {
    return '<table class="bar">' + lst.map(function (x) {
      var w = max ? Math.round(BARRA_PX * x.n / max) : 0, k = typeof color === 'function' ? color(x) : color;
      if (x.n && w < 2) w = 2;
      return '<tr><td class="et">' + e(x.nombre) + '</td><td class="b">' + pix(k, w) + pix('pista', BARRA_PX - w) + '</td>' +
        '<td class="val">' + x.n + (extra ? extra(x) : '') + '</td></tr>';
    }).join('') + '</table>';
  };
  var maxSev = Math.max.apply(null, T.severidad.map(function (x) { return x.n; }).concat([1]));
  cerrar(); B.push('<h2>Severidad</h2>' + barras(T.severidad, maxSev, function (x) { return x.nombre; }));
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
    cerrar(); B.push('<h2>Observaciones por partida</h2>' + barras(T.partidas, maxP, 'pet', function (x) { return x.criticas ? ' <span style="color:' + C['Crítica'] + '">(' + x.criticas + ' crít.)</span>' : ''; }));
  }
  if (T.empresas.length && inf.tipo !== 'empresa') {
    cerrar(); B.push('<h2>Empresas responsables</h2><table class="emp"><tr><th class="iz">Empresa</th><th>Vigentes</th><th>Críticas</th><th>Plazo vencido</th></tr>' +
      T.empresas.map(function (x) { return '<tr><td class="iz">' + e(x.nombre) + '</td><td>' + x.n + '</td><td>' + (x.criticas || '—') + '</td><td>' + (x.vencidas || '—') + '</td></tr>'; }).join('') + '</table>');
  }
  if (T.evolucion.length) {
    var maxE = T.evolucion.reduce(function (m, x) { return Math.max(m, x.n); }, 1);
    cerrar(); B.push('<h2>Evolución por visita</h2><p class="nota">Observaciones nuevas vigentes registradas en cada visita.</p>' +
      barras(T.evolucion.map(function (x) { return { nombre: x.titulo + ' · ' + fechaCl(x.fecha), n: x.n, criticas: x.criticas }; }), maxE, 'pet', function (x) { return x.criticas ? ' <span style="color:' + C['Crítica'] + '">(' + x.criticas + ' crít.)</span>' : ''; }));
  }
  cerrar();
  h.push(secs.join(''));

  /* ---- detalle ---- */
  if (inf.detalle) {
    h.push('<div class="salto"></div><h2>Detalle de observaciones</h2>');
    if (!inf.detalle.length) h.push('<p>No hay observaciones vigentes en este alcance.</p>');
    inf.detalle.forEach(function (g) {
      h.push('<h3>' + e(g.ubicacion) + '</h3>');
      g.obs.forEach(function (o) {
        var meta = [o.recinto ? 'Recinto: ' + o.recinto : '', o.referencia ? 'Referencia: ' + o.referencia : '', 'Responsable: ' + (o.empresa || 'sin asignar'),
          'Plazo: ' + (o.plazo ? fechaCl(o.plazo) + (o.vencida ? ' (vencido)' : '') : '—'), 'Estado: ' + o.estado, 'Registró: ' + o.registro].filter(Boolean);
        var fs = o.fotos.filter(function (id) { return fotos && fotos[id]; });
        h.push('<table class="obs"><tr><td class="c1">' + e(o.correlativo) + ' · ' + e(o.partida) + '</td><td style="text-align:right;width:22%"><span class="sev" style="color:' + (C[o.severidad] || C.gris) + '">' + e(o.severidad) + '</span></td></tr>' +
          '<tr><td colspan="2" class="desc">' + e(o.descripcion) + '</td></tr>' +
          '<tr><td colspan="2" class="meta">' + meta.map(e).join(' &nbsp;·&nbsp; ') + '</td></tr>' +
          (fs.length ? '<tr><td colspan="2"><table class="fotos"><tr>' + fs.map(function (id) { return '<td><img src="data:image/' + (String(fotos[id]).slice(0, 5) === 'iVBOR' ? 'png' : 'jpeg') + ';base64,' + fotos[id] + '" width="250" alt="Foto"></td>'; }).join('') + (fs.length === 1 ? '<td></td>' : '') + '</tr></table></td></tr>' : '') +
          '</table>');
      });
    });
    if (inf.sinObs && inf.sinObs.length) h.push('<h2>Unidades revisadas sin observaciones</h2><p>' + inf.sinObs.map(e).join(' · ') + '</p>');
  }
  h.push('<div class="pie">' + e(inf.correlativo) + ' · ' + e(inf.titulo) + ' · Emitido ' + e(fechaCl((inf.emitido || '').slice(0, 10))) + (inf.emitido && inf.emitido.length > 15 ? ' ' + e(inf.emitido.slice(11, 16)) : '') + (inf.emisor ? ' por ' + e(inf.emisor) : '') +
    '<br>Generado con GIP · ITO Recepciones. GIP Gestión Integral de Proyectos · gipchile.com</div>');
  h.push('</body></html>');
  return h.join('');
}
