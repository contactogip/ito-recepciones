# GIP · ITO Recepciones

Aplicación de **GIP Gestión Integral de Proyectos** para que los profesionales ITO registren observaciones durante las recepciones de obra: se saca la foto, se tocan dos o tres opciones, se guarda y se sigue, aunque no haya señal. Después, la app arma el informe de observaciones con el formato de GIP.

- Sirve para proyectos de cualquier tipo: habitacional, oficinas y habilitaciones, salud, industrial y logística, comercial y retail, hotelería, educacional, obras civiles e infraestructura u otro.
- Se abre desde **https://ito.gip.cl** en el teléfono, la tablet o el computador. Se puede instalar en la pantalla de inicio.
- Se entra con la cuenta de Google **@gip.cl**.
- Los datos quedan en una planilla de Google y las fotos en la unidad compartida **ITO Recepciones** de Drive.

> **Estado:** etapas 1, 1b, 2 y 4 instaladas (acceso, proyectos, captura sin señal, borrar, dashboard e informes PDF). Falta la etapa 3: lista de observaciones y verificación de levantamientos.

## Quién hace qué

| Perfil | Alcance | Qué hace |
| --- | --- | --- |
| **Administrador general** | Toda la app | Crea proyectos y nombra a su administrador. Mantiene la Biblioteca GIP, las personas y los respaldos. Ve todo. |
| **Administrador del proyecto** | Sus proyectos | Ingresa y edita los datos principales, la estructura, las empresas y el catálogo del proyecto. Da y quita acceso a las ITO residentes. Reabre, anula y borra. |
| **ITO residente** | Proyectos donde participa | Registra observaciones, verifica levantamientos y genera informes. Edita, anula o borra sus propias observaciones mientras la visita está abierta. |
| **Lectura** | Proyectos donde participa | Ve observaciones y descarga informes, sin modificar nada. |
| **Externo** (mandante, asesores…) | Solo los proyectos donde lo invitan | Persona con correo que no es @gip.cl. Perfil de lectura: ve observaciones, fotos y dashboard, y descarga informes. Excepción: los correos autorizados en `EXTERNOS_ITO` pueden ser ITO residente (ver abajo). |

Una misma persona puede tener perfiles distintos en proyectos distintos. Por ejemplo, puede ser administradora de un proyecto e ITO residente en otro. Para gerencia existe además el perfil general **Lectura en todos los proyectos** (solo para cuentas @gip.cl).

Las personas externas a GIP nunca pueden ser administradoras ni tener lectura en todos los proyectos, aunque alguien edite la planilla a mano. De las demás personas, solo ven al equipo GIP de su proyecto.

**Externos autorizados como ITO residente.** Un correo externo puede ser ITO residente solo si el administrador general lo agrega a la propiedad del script **`EXTERNOS_ITO`** (Apps Script → *Configuración del proyecto* → *Propiedades de la secuencia de comandos*; varios correos separados por coma). Después, el administrador del proyecto lo agrega en *Participantes* con perfil *ITO residente* (o *Lectura*; nunca administrador). Trabaja como cualquier ITO: crea visitas, registra observaciones, levanta y genera informes. Si se borra su correo de la propiedad, vuelve a ser solo lectura aunque siga nombrado ITO. Su correo no se guarda en GitHub.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `index.html` | La app completa. Se publica con GitHub Pages. |
| `config.js` | La dirección del servidor y el Client ID de Google. No lleva secretos. |
| `compartido.js` | La Biblioteca GIP inicial y la lectura de listas de estructura. **Se usa en los dos lados:** en la app y, como segundo archivo, en Apps Script. |
| `Codigo.gs` | El servidor, que corre en Google Apps Script. Este archivo es una copia de referencia: el que funciona es el que se pega en Apps Script. |
| `sw.js` | Guarda la app en el teléfono para que abra sin señal. |
| `manifest.webmanifest` | Permite instalar la app en la pantalla de inicio, con el ícono de GIP. |
| `logo-gip.png`, `marca-gip.png`, `icon-512.png`, `icon-192.png`, `apple-touch-icon.png`, `favicon-32.png` | Logo e íconos de GIP. |
| `CNAME` | El dominio `ito.gip.cl` para GitHub Pages. |

Mientras `config.js` esté vacío, la app funciona en **modo demostración**: datos ficticios, sin servidor, y se puede entrar con cualquiera de los perfiles de ejemplo.

---

## 1. Preparar Drive (5 minutos)

Use la **cuenta corporativa dueña del servidor** (no una cuenta personal de Gmail: son datos de la empresa).

1. En Google Drive, cree la unidad compartida **ITO Recepciones** (o use la que ya existe). Esa cuenta debe ser *Administrador* de la unidad.
2. Abra la unidad y copie su id: es lo que aparece en la dirección después de `/folders/`.
   Por ejemplo, en `https://drive.google.com/drive/folders/0AbCdEfGhIjK` el id es `0AbCdEfGhIjK`.

## 2. Crear el Client ID de Google (10 minutos)

El Client ID permite el botón «Acceder con Google». Se crea una sola vez.

1. Entre a [console.cloud.google.com](https://console.cloud.google.com) con la cuenta corporativa y cree un proyecto llamado **GIP ITO Recepciones**.
2. Vaya a **APIs y servicios → Pantalla de consentimiento de OAuth** (o *Google Auth Platform → Branding*):
   - Tipo de usuario: **Externo**, para que también puedan entrar las personas externas invitadas (mandante, asesores). La app solo deja entrar a quien está invitado.
   - Nombre de la app: *GIP · ITO Recepciones*. Correo de asistencia: el de la cuenta corporativa. No suba logo (así no hace falta que Google verifique la app).
   - En **Público** (*Audience*), toque **Publicar app** para dejarla *En producción*. Como solo pide nombre y correo, no requiere verificación de Google. Si queda *En prueba*, solo podrían entrar los usuarios de prueba que agregue ahí.
   - Si al principio eligió **Interno**, cámbielo a **Externo** en *Público → Tipo de usuario* (*Make external*).
3. Vaya a **Credenciales** (o *Clientes*) → **Crear credenciales → ID de cliente de OAuth**:
   - Tipo: **Aplicación web**.
   - Orígenes autorizados de JavaScript: `https://ito.gip.cl` y `http://localhost:8000` (este último sirve para pruebas).
   - No hace falta agregar URI de redireccionamiento.
4. Copie el **ID de cliente**. Termina en `.apps.googleusercontent.com`. Lo usará en los pasos 3 y 4.

## 3. Instalar el servidor (10 minutos)

1. Abra [script.google.com](https://script.google.com) con la cuenta corporativa y toque **Nuevo proyecto**. Póngale de nombre *GIP · ITO Recepciones*.
2. El proyecto lleva **dos archivos**:
   - En `Código.gs`, borre lo que aparece y pegue todo el contenido de `Codigo.gs`.
   - Toque **+ → Secuencia de comandos**, nómbrelo `Compartido` y pegue todo el contenido de `compartido.js`.

   Guarde.
3. Toque el engranaje (**Configuración del proyecto**):
   - Zona horaria: **(GMT-03:00) Santiago**.
   - Baje hasta **Propiedades del script** y agregue estas tres:

     | Propiedad | Valor |
     | --- | --- |
     | `CLIENT_ID` | El ID de cliente del paso 2. |
     | `ADMIN_EMAILS` | Los correos de los primeros **administradores generales**, separados por coma. Por ejemplo: `nombre1@gip.cl, nombre2@gip.cl` |
     | `UNIDAD_ID` | El id de la unidad compartida del paso 1. |
     | `EXTERNOS_ITO` | *(Opcional)* Correos externos a GIP que pueden ser **ITO residente**, separados por coma. Sin esta propiedad, los externos solo tienen lectura. |

   Estos valores quedan solo en Apps Script. **No los suba a GitHub.**
4. Vuelva al editor. En la barra de arriba elija la función **setup** y toque **Ejecutar**.
   - Google pedirá permisos la primera vez: toque *Revisar permisos*, elija la cuenta corporativa y toque *Permitir*.
   - Dentro de la unidad compartida se crean la planilla **ITO Recepciones · Datos** y las carpetas **Fotos**, **Informes** y **Respaldos**.
   - También se copia la **Biblioteca GIP** inicial y se programa el respaldo diario.
   - El registro de ejecución muestra el enlace a la planilla. Si dice *ATENCIÓN*, lea el mensaje: indica qué falta.
5. Elija la función **pruebas** y toque **Ejecutar**. Trabaja sobre una planilla temporal que borra al final, así que no toca los datos. El registro debe terminar con *Todas las pruebas pasaron*.
6. Toque **Implementar → Nueva implementación**, elija el tipo **Aplicación web** y configúrela así:
   - Ejecutar como: **Yo** (la cuenta corporativa).
   - Quién tiene acceso: **Cualquier usuario**.
7. Toque **Implementar** y copie la **URL de la aplicación web**. Termina en `/exec`.

> **¿No aparece «Cualquier usuario»?** El Google Workspace de gip.cl no permite publicar aplicaciones abiertas. El administrador de Workspace debe permitirlo para esta cuenta: *Consola de administración → Apps → Google Workspace → Drive y Documentos → Configuración de uso compartido*.
>
> **¿Es seguro «Cualquier usuario»?** Sí. Esa opción solo deja que la app llame al servidor desde ito.gip.cl. Cada llamada se valida: sin una sesión iniciada con una cuenta @gip.cl dada de alta, el servidor no entrega ni guarda nada, y cada persona recibe solo los proyectos donde participa.

## 4. Conectar la app

1. En GitHub, abra `config.js` y toque el lápiz para editarlo.
2. Pegue la URL del paso 3 y el Client ID del paso 2:
   ```js
   window.ITO_API = 'https://script.google.com/macros/s/…/exec';
   window.ITO_CLIENT_ID = '…apps.googleusercontent.com';
   ```
3. Toque **Commit changes**. Uno o dos minutos después la app queda conectada.

## 5. Publicar en ito.gip.cl

1. En el repositorio de GitHub, entre a **Settings → Pages**:
   - Source: **Deploy from a branch**, rama `main`, carpeta `/ (root)`.
   - Custom domain: `ito.gip.cl` (ya viene en el archivo `CNAME`).
2. Donde se administre el DNS de gip.cl, agregue este registro:

   | Tipo | Nombre | Apunta a |
   | --- | --- | --- |
   | CNAME | `ito` | `‹usuario-u-organización›.github.io` |

   No afecta la redirección actual de gip.cl a www.gipchile.com.
3. Cuando GitHub muestre el dominio como verificado (puede tardar desde minutos hasta unas horas), marque **Enforce HTTPS**.
4. Recomendado: en la organización de GitHub, entre a **Settings → Verified domains** y verifique `gip.cl`. Así nadie más puede usar ese subdominio en GitHub Pages.

El repositorio puede ser público: no contiene datos ni secretos. Si GIP lo prefiere privado, GitHub Pages exige un plan Team o Enterprise.

## 6. Primer ingreso

1. Abra **https://ito.gip.cl** y toque **Acceder con Google** con una de las cuentas de `ADMIN_EMAILS`. Entra como **administrador general**.
2. En **Ajustes** están *Personas*, *Biblioteca GIP*, *Respaldos* y el enlace a la planilla de datos.
3. Si alguien de gip.cl entra sin tener cuenta en la app, ve el mensaje *Su cuenta aún no tiene acceso* y puede tocar **Solicitar acceso**. Los administradores generales reciben un correo, y la solicitud aparece en *Ajustes → Personas* con un número rojo.

## 7. Crear un proyecto y dar accesos

### El administrador general crea el proyecto

En *Proyectos*, toque **Nuevo proyecto**. Son tres pasos:

1. **Datos:**
   - Código, por ejemplo `CM-CORD`. Es corto, no se puede cambiar y va en los correlativos (`OBS-CM-CORD-0001`).
   - Nombre, tipo de proyecto, mandante, contratista, dirección, comuna y fechas.
2. **Estructura:**
   - Los niveles con que se ubican las observaciones. El último nivel es el de los recintos.
   - Vienen sugeridos por el tipo y se pueden renombrar; por ejemplo, un hotel parte con *Edificio › Piso › Habitación o área › Recinto*.
   - Se ve qué se copiará de la Biblioteca GIP: partidas, frases tipo, tipologías, tipos de recepción y plazos.
3. **Administrador del proyecto:** usted u otra persona @gip.cl. Se le puede avisar por correo.

### El administrador del proyecto lo deja listo

Dentro del proyecto:

- **Estructura → Cargar lista.** Se pega una ubicación por línea, con una columna por nivel, luego la tipología y luego los recintos propios. Se pueden copiar las columnas desde Excel. Ejemplos:

  ```
  Torre A;5;501-504;Depto                         (habitacional: Torre; Piso; Unidad; Tipología)
  Edificio A;2;Pabellones;Pabellones              (salud: Edificio; Piso; Servicio; Tipología)
  Nave 1;Andén 1-12                               (industrial: Nave; Sector)
  Torre;1;Lobby;Áreas públicas;Lobby|Recepción     (con recintos propios separados por «|»)
  ```

  - En el último nivel escrito se aceptan rangos: `501-504`, `B01-B20`, `Andén 1-12`.
  - Los niveles de arriba se crean solos.
  - La **tipología** pone los recintos de una vez; si no se indica, la ubicación queda sin recintos y la observación se registra ahí mismo.
  - Toque **Revisar** antes de **Cargar**: muestra cuántas ubicaciones son nuevas y si hay errores.
  - Para cambiar una ubicación (renombrarla, cambiar su tipología o darle recintos propios), tóquela.
- **Empresas responsables:** marque las partidas que atiende cada empresa. Al capturar, la app propone esa empresa como responsable.
- **Catálogo del proyecto:** partidas, frases tipo, tipologías, tipos de recepción y plazos por severidad. Es una copia de la Biblioteca GIP: cambiarla no afecta a otros proyectos. Quitar un elemento no borra nada; las observaciones antiguas mantienen su texto.
- **Participantes:**
  - Toque **Agregar participante**, escriba el correo @gip.cl (o solo *nombre.apellido*) y elija el perfil en el proyecto: *ITO residente*, *Administrador del proyecto* o *Lectura*. La persona entra de inmediato y solo ve los proyectos donde participa.
  - **Personas externas** (mandante, asesores, inspección del mandante…): escriba su correo completo, su nombre y, si quiere, su organización. Quedan solo con perfil de *Lectura*, salvo los correos autorizados en `EXTERNOS_ITO`, que también pueden ser *ITO residente*. Con *Avisarle por correo* le llega una invitación que explica cómo entrar.
  - Para entrar, la persona externa toca «Acceder con Google» con una cuenta de Google de ese mismo correo. Si su correo no es una cuenta de Google, puede crearla gratis sin cambiar de correo: en [accounts.google.com/signup](https://accounts.google.com/signup), elija *Usar mi dirección de correo electrónico actual*.
  - Si aún no tenía cuenta en la app, se le crea.
  - **Quitar del proyecto** cierra su acceso a ese proyecto al instante; lo que ya registró queda firmado con su nombre.
  - El proyecto siempre debe tener al menos un administrador.
- **Editar datos del proyecto:** nombre, mandante, fechas, estado (activo o cerrado) y los nombres de los niveles. Con estructura cargada no se puede cambiar la cantidad de niveles.

### Biblioteca GIP (administrador general)

En *Ajustes → Biblioteca GIP* se editan las plantillas:

- La **Base GIP** es común a todos los tipos.
- Cada tipo de proyecto tiene sus propios niveles, partidas, tipologías y tipos de recepción.

Los proyectos nuevos copian la Base más la plantilla de su tipo. Los cambios no afectan a proyectos ya creados.

### Personas (administrador general)

En *Ajustes → Personas* se maneja la cuenta de cada persona:

- **Perfil general:** *Usuario*, *Lectura en todos los proyectos* o *Administrador general*.
- **Desactivar la cuenta:** cierra todas sus sesiones y la persona no entra a ningún proyecto.
- **Cerrar todas sus sesiones:** úselo si alguien pierde el teléfono.

## 8. Usarla en terreno

**Instalarla en el teléfono** (una vez, con señal): entre a https://ito.gip.cl, ingrese con su cuenta y
- en Android (Chrome): menú ⋮ → *Instalar app*;
- en iPhone (Safari): botón Compartir → *Agregar a inicio*.

Desde ahí se abre como una app y funciona sin señal.

**Registrar una visita.** En el proyecto, toque **Nueva visita**, elija el tipo (*Revisión 0 (R0)*, *Revisión 1 (R1)*, *Revisión 2 (R2)*, *Revisión Final (RF)* o *Recepción Provisoria*) y toque **Crear visita y registrar**. Se puede hacer sin señal: el número de visita lo pone el servidor al enviarla. En la lista del proyecto, cada visita se muestra con su número y dónde se trabajó, por ejemplo *Visita 1 · Piso 3 · 305* (o *Piso 3 · 305, 306 y 307*, *Piso 3 y Piso 4 · 6 unidades*); debajo van el tipo, la fecha y la ITO. Mientras no tenga nada registrado, se ve con el tipo: *Visita 1 · R0*.

**Registrar observaciones** (meta: menos de 30 segundos cada una):

1. **Ubicación** (arriba): elija el piso y la unidad, o escriba el número en el buscador. Las flechas ‹ › pasan a la unidad anterior o siguiente. Toque un **recinto** (Baño, Cocina…).
2. **Foto:** toque **Tomar foto** (hasta 4). Apenas se toma, se abre el **marcador** para señalar dónde está la observación: **Círculo** (viene elegido), **Flecha** (se arrastra desde la cola hasta la punta, donde está el defecto) o **Lápiz** (a mano alzada), con **Deshacer**. **Listo** guarda las marcas; **Sin marca** la deja como está. Después se puede volver a marcar con el lápiz de la miniatura, que ya muestra la foto marcada. Las fotos de la galería no abren el marcador (use el lápiz). Para que no se abra solo, apague *Ajustes → Marcar al tomar la foto*.
   - **Sello:** al enviar la foto, la app le pone abajo a la izquierda el n.º de la observación, la fecha y la hora en que se tomó, por ejemplo **OBS-GIP228-0084 · 11-12-2026 16:10** (en las de levantamiento: *OBS-… · Levantamiento · fecha hora*). Va en los tres tamaños, también en la foto chica que usan los informes PDF. Se pone al enviar, porque recién ahí la observación tiene su número, aunque se haya tomado sin señal. Se apaga en *Ajustes → Sello con n.º de observación, fecha y hora*. Las fotos enviadas antes de la versión 13 quedan como estaban.
3. **Partida** (las más usadas aparecen primero) y **frase tipo**: un toque llena la descripción, que se puede corregir o dictar con el micrófono del teclado.
4. **Severidad:** Crítica, Mayor o Menor. El plazo se calcula solo según los plazos del catálogo.
5. **Responsable:** viene propuesto según la partida (ver *Empresas responsables*).
6. **Guardar y siguiente:** guarda en el teléfono, deja la misma ubicación y partida, y queda lista para la próxima.

**Unidades sin observaciones.** Toque **Marcar revisada** en la ubicación: así la unidad cuenta como revisada en esa visita aunque no tenga observaciones.

**Sin señal.** Todo se guarda primero en el teléfono. Arriba se ve *Sin señal · N por enviar*. Cuando vuelve la señal se envía solo, en orden: la visita, cada observación y luego sus fotos. El correlativo `OBS-‹código›-0001` lo asigna el servidor al recibirla; mientras tanto se ve *Por numerar*. Tocando el aviso se abre **Por enviar**, con lo que falta y, si algo falló, el motivo y los botones *Reintentar* o *Descartar*. Si hay algo por enviar, la app avisa antes de cerrar sesión.

**Editar o anular.** Toque la observación. Quien la registró la edita mientras la visita esté abierta; el administrador del proyecto, siempre. **Anular** pide un motivo y no borra nada (si aún no se había enviado, se puede **Eliminar**).

**Borrar.** Para pruebas y errores. En la observación, **Borrar observación**; en la visita, **Borrar visita** (con todas sus observaciones, fotos y unidades revisadas). El administrador del proyecto borra cualquier observación o visita. La ITO residente borra sus propias observaciones mientras la visita sigue abierta, y una visita completa solo si ella la creó, sigue abierta y todo lo registrado en ella es suyo. Se necesita señal. Se quita de la app, de la planilla y del Registro, y las fotos van a la papelera de Drive (que se vacía sola a los 30 días). Si era el último número del proyecto, el número vuelve a quedar libre. Los demás teléfonos recargan sus datos y también dejan de verla; si alguno tenía cambios sin enviar de ese registro, los descarta con un aviso. No se puede deshacer, salvo restaurando un respaldo diario (los respaldos de los días anteriores todavía la contienen).

**Muchas visitas.** El inicio del proyecto muestra solo las visitas **abiertas** y las **5 más recientes**. Debajo:
- **Todas las visitas (N)**: agrupadas por revisión (R0, R1, R2, RF, Recepción Provisoria) en secciones que se abren y cierran (de entrada, abierta la de la visita más reciente), de 30 en 30 (*Ver 30 más*). Con buscador (n.º de visita, piso, unidad, ITO o fecha: «422» encuentra todas las visitas que trabajaron en la 422) y filtros **Abiertas** y **Mías**.
- **Control de unidades**: por piso y revisión, con la columna *Pend.* (pendientes de cada unidad). **Toque una unidad** para ver su historia: pendientes (con la revisión en que se emitió cada una), levantadas, visitas donde se trabajó y el botón **Informe del recinto** con esa unidad ya elegida.

**Borrar varias visitas de una vez.** Junto a «Visitas» (en el inicio o en *Todas las visitas*), toque **✓ Seleccionar**: se abre *Todas las visitas* en modo selección (el buscador y los filtros siguen sirviendo; **Todas** marca las que se ven). Aparece una casilla en cada visita que usted puede borrar (a la ITO residente, solo las suyas que siguen abiertas y con todo lo registrado por ella; las visitas que aún no llegan al servidor no aparecen). Toque las que quiere borrar (o **Todas**) y luego **Borrar N visitas**. La confirmación dice qué visitas, cuántas observaciones, fotos y unidades revisadas se borran, y si alguna observación de una visita anterior que se levantó en ellas vuelve a quedar pendiente. Se borran una tras otra, de la más nueva a la más antigua (así los números quedan libres), con el avance en pantalla. Si se corta la señal o alguna no se puede borrar, las que faltan quedan marcadas para intentarlo de nuevo. **Cancelar** o «atrás» salen de la selección sin borrar nada.

**Revisión siguiente (R0 → R1 → R2 → RF).** Las revisiones van en orden: cada visita nueva revisa lo que quedó pendiente en las anteriores.
- En la visita nueva (por ejemplo R1), al llegar a una unidad, la captura avisa *N pendientes de revisiones anteriores*; al elegir la ubicación, las unidades con pendientes llevan un número naranjo.
- Toque el aviso (o **Verificar** en la visita): se listan las observaciones de R0 de esa unidad. En las que se levantaron toque **Levantada**; puede agregar un comentario y hasta 2 fotos del *después* (opcionales). Queda cerrada como «Levantada en R1», con quién y cuándo.
- Las que no se marquen siguen pendientes **con su mismo número** y pasan solas al listado de R1, con la marca *Viene de R0*. En R1 también se registran las observaciones nuevas, como siempre. Lo mismo se repite en R2 y así hasta la RF.
- Puede levantar cualquier ITO del proyecto o el administrador, en una visita abierta y posterior a la que registró la observación. **Deshacer** la deja pendiente otra vez: quien la levantó, mientras esa visita siga abierta, o el administrador. Una observación levantada ya no se edita; primero hay que deshacerlo.
- Funciona sin señal, como el resto. Si se borra la visita donde se levantó algo, eso vuelve a quedar pendiente.

**Cerrar la visita.** Al terminar, la ITO a cargo toca **Cerrar visita**. Solo el administrador del proyecto puede reabrirla.

**Control de unidades.** En el proyecto, *Control de unidades* muestra por piso cuántas unidades se revisaron en cada tipo de visita (por ejemplo R0, R1 y Rf), y en cada unidad la fecha y el n.º de observaciones. Se puede filtrar por tipología (por ejemplo, solo deptos).

> **Tipos de visita.** Todos los proyectos traen los mismos cinco: Revisión 0 (R0), Revisión 1 (R1), Revisión 2 (R2), Revisión Final (RF) y Recepción Provisoria. La sigla entre paréntesis es el nombre corto que se ve en el control y en el dashboard. Para pasar a estos tipos la Biblioteca GIP y los proyectos creados antes, ejecute una vez `actualizarTiposVisita()` en el editor de Apps Script: deja quitados los tipos antiguos y las visitas ya creadas conservan el suyo. El administrador del proyecto puede ajustarlos en *Catálogo del proyecto → Tipos de recepción*.

## 9. Reportes e informes PDF

En el proyecto, toque **Reportes e informes PDF**.

**Dashboard.** Muestra las cifras del proyecto. Se puede ver todo o solo un tipo de visita (por ejemplo, solo R1).
- **Resumen:** vigentes, críticas, mayores, menores, con plazo vencido y unidades con observaciones. Vigentes son las que no están anuladas ni cerradas.
- **Seguimiento por revisión:** una fila por revisión (R0, R1, R2, RF…), con las que **venían** pendientes de antes, las **nuevas**, las **levantadas** y las que **pasan** pendientes a la siguiente (venían + nuevas − levantadas), más el **% levantado** acumulado (levantadas hasta esa revisión sobre las emitidas hasta ella). Las anuladas no cuentan. Es siempre de todo el proyecto, aunque se elija un tipo de visita arriba, y las visitas con nombres antiguos de tipo (*R0 · Primera revisión*) cuentan en su misma revisión.
- **Severidad.**
- **Avance de unidades:** % de unidades revisadas en cada tipo de visita (R0, R1, Rf…), en total y por piso.
- **Por partida.**
- **Empresas responsables:** vigentes, críticas y vencidas de cada una.
- **Evolución por visita:** observaciones nuevas en cada visita.

**Generar un informe PDF** (administrador del proyecto e ITO residentes). Elija el tipo:
- **Informe del recinto:** las observaciones de una unidad, por ejemplo *Piso 4 (Depto 423)*, o del espacio común de un piso, *Piso 4 (espacio común)*. Elija la visita (o «Todas las visitas») y el recinto. Las observaciones van numeradas (1, 2, 3…), dos por fila y con hasta 2 fotos cada una, así caben varias por hoja. En una revisión (R1, R2…) trae las pendientes: las nuevas de esa visita y las que vienen sin levantar de las anteriores (marcadas *Viene de R0*); al final, una lista de las que se levantaron en esa revisión.
- **Consolidado del proyecto:** el dashboard (con el seguimiento por revisión) y la lista de todas las observaciones emitidas a la fecha (las no anuladas, incluidas las cerradas). Cada observación dice su recorrido por las revisiones: *Emitida en R0 · Levantada en R1* o *Pendiente desde R0* (con fotos, también el número de visita). Elija **Sin fotos** (una tabla, más liviano) o **Con fotos** (en el mismo formato del informe del recinto).
- **Resumen ejecutivo:** solo el dashboard, con el seguimiento por revisión, en una o dos páginas.

El consolidado y el resumen se pueden acotar a un sector (por ejemplo, un piso). Antes de generar, la app muestra cuántas observaciones y fotos incluirá.

Cada informe empieza con los datos del proyecto y del alcance. Se arma en el servidor con su número **INF-‹código›-0001** y queda en Drive › **Informes › ‹código›**. Puede tardar hasta 2 minutos y necesita señal. Los informes anteriores quedan en la lista para volver a descargarlos; el perfil de lectura también puede descargarlos.

**Excel para la constructora** (desde el 11-12-2026). El informe del recinto y el consolidado se generan además en **Excel**, con el mismo número y en la misma carpeta de Drive. En el formulario, **Excel para la constructora** elige *Sin fotos* (por defecto, más liviano) o *Con fotos* (desde el 22-12-2026); en el consolidado esto es aparte de las *Fotos del PDF*. Al terminar, la app muestra **«INF-… listo»** con *Descargar PDF* y *Descargar Excel*; después, el Excel también se baja desde la lista (botón **Excel** bajo el informe). El resumen ejecutivo es solo PDF y se descarga directo.
- Hoja **Observaciones**: logo GIP, título, proyecto y alcance; una fila por observación con N°, correlativo, unidad, recinto, partida, descripción, referencia, severidad, responsable, plazo (en rojo si venció) y estado / revisión (*Pendiente desde R0 (Visita 1)* o *Emitida en R0 (Visita 1) · Levantada en R1 (Visita 3)*). El del recinto agrega al final las levantadas en esa revisión.
- Cuatro columnas **verdes para la constructora**, en blanco: *Subcontratista*, *Fecha compromiso*, *Estado constructora* (lista: Pendiente / En proceso / Terminada) y *Comentario constructora*.
- **Con fotos:** una columna **Fotos** junto a la descripción, con hasta 2 fotos por observación (las mismas del PDF: la miniatura de 480 px, con su sello y marcas; con más de 150 fotos, una por observación). Cada foto va **dentro de su celda** y con la opción de Excel *Mover y cambiar tamaño con las celdas*: al **filtrar** (por ejemplo por partida) las fotos de las filas ocultas desaparecen y no se enciman, y al **ordenar** cada foto se mueve con su observación. Las filas con fotos miden 121,5 pt. Admite hasta 300 observaciones (si no, elija un sector o déjelo sin fotos). Funciona así en Excel y LibreOffice; en Google Sheets las fotos quedan flotando sobre la hoja y no siguen el filtro.
- Filtros en la fila de títulos, títulos fijos al bajar, impresión horizontal en A4 ajustada al ancho y la fila de títulos repetida en cada hoja impresa.
- Hoja **Datos del informe**: todos los datos del encabezado, las cifras y, en el consolidado, el seguimiento por revisión.
- Lo que la constructora escriba en el Excel no vuelve a la app.

**Peso y límites.** Las fotos del informe van en su tamaño liviano (480 px), por eso un informe pesa poco. Hasta 300 observaciones con fotos y 3.000 sin fotos (si son más, elija un piso o haga el consolidado sin fotos). Con más de 150 fotos, va una sola foto por observación.

**Borrar un informe** (solo el administrador del proyecto): la ✕ junto al informe. Se quitan la fila, el PDF y el Excel, sin dejar registro; si era el último número, queda libre.

> En la demostración (sin servidor), el informe se muestra en pantalla para imprimirlo o guardarlo como PDF desde el navegador.

## 10. Respaldos y restauración

- Todos los días, a las 3:00, se copia la planilla a la carpeta **Respaldos**. Se guardan las últimas 30 copias.
- En *Ajustes → Respaldos* se puede crear una copia en cualquier momento, o volver a una anterior con **Restaurar**. Lo que había antes queda guardado como otra copia, así que también se puede deshacer.
- Al restaurar, todos los teléfonos recargan los datos solos. Los correlativos nunca retroceden.

## 11. Si cambia el código

**Servidor.** Después de editar el código en Apps Script, entre a **Implementar → Gestionar implementaciones**. Toque el lápiz, elija *Versión: Nueva versión* y toque **Implementar**. La URL no cambia, así que no hay que tocar `config.js`. Si el cambio agrega hojas o columnas, ejecute `setup()` otra vez: agrega lo que falte sin borrar nada.

**Pasar a la etapa 2** (visitas, observaciones y fotos), en este orden:
1. En Apps Script, pegue el `Codigo.gs` nuevo en `Código.gs` y el `compartido.js` nuevo en `Compartido`. Guarde.
2. Ejecute `setup()`: agrega la hoja **Revisiones**. Luego ejecute `pruebas()`: debe terminar con *Todas las pruebas pasaron (91)*.
3. **Implementar → Gestionar implementaciones → lápiz → Nueva versión → Implementar.**
4. Recién entonces suba la app nueva a GitHub (`index.html`, `compartido.js`, `sw.js` y `manifest.webmanifest`). Si alguien registra algo con la app nueva antes de que el servidor esté actualizado, queda *En espera* en su teléfono y se envía solo después.

**`compartido.js`.** Si cambia, cópielo completo en los dos lados: en GitHub y en el archivo `Compartido` de Apps Script, y luego publique una nueva versión del servidor.

**App.** Edite los archivos en GitHub y toque **Commit changes**. GitHub Pages la publica en uno o dos minutos. En cada publicación suba el número de versión en **dos lugares, iguales**: `VERSION` en `sw.js` y `VERSION_APP` en `index.html` (por ejemplo `gip-ito-15`).

**Cómo llega la versión nueva a los teléfonos.** Un teléfono puede dejar la app abierta por días (sobre todo si está instalada en la pantalla de inicio) y seguir con el código antiguo. Por eso la app busca una versión nueva cada vez que se vuelve a ella y cada 30 minutos. Cuando la encuentra:
- si la app no está a la vista y no hay nada a medio escribir, se recarga sola;
- si se está usando, muestra arriba el aviso **«Hay una versión nueva de la app · Actualizar»**. Si hay un formulario abierto, pide confirmar antes de recargar. Lo guardado y lo que está *Por enviar* no se pierde.

La versión instalada se ve al final de **Ajustes** («versión 11»). Cada llamada al servidor la lleva. Una app de antes del 07-12-2026 (que todavía no se actualiza sola) que pida el «Informe de visita» recibe el aviso de cerrarla por completo y volver a abrirla.

**Probar el servidor sin la app.** Desde una terminal:

```
curl -L -d '{"action":"sync","since":0}' 'https://script.google.com/macros/s/…/exec'
```

Debe responder `"ok":false` con el mensaje *Debe ingresar con su cuenta @gip.cl*. Sin una sesión válida, el servidor no entrega ni guarda nada.

## Importante

No suba a este repositorio un `index.html` descargado desde la vista previa de la app de Claude. Use siempre los archivos del repositorio.

## La planilla

| Hoja | Qué tiene |
| --- | --- |
| Usuarios | Personas, perfil general y estado (activo, inactivo o pendiente). |
| Sesiones | Sesiones abiertas. Solo guarda una huella del token, nunca el token. |
| Proyectos | Datos de cada proyecto, su tipo y los nombres de sus niveles. |
| Participantes | Quién participa en cada proyecto y con qué perfil. |
| Ubicaciones | La estructura de cada proyecto (cada fila apunta a su nivel superior). |
| Catalogos | La Biblioteca GIP (ámbito `gip` o `tipo:…`) y el catálogo de cada proyecto (ámbito = id del proyecto). |
| Recepciones | Las visitas: tipo, n.º de visita, fecha, ITO a cargo, estado (abierta o cerrada). |
| Observaciones | Una fila por observación, con su correlativo, ubicación, partida, severidad, responsable, plazo y estado. |
| Fotos | Una fila por foto, con los ids de sus tres archivos en Drive (grande, informe y miniatura) dentro de `Fotos/‹código›/`. |
| Revisiones | Unidades marcadas como revisadas en cada visita (también las que no tienen observaciones). |
| Empresas, Informes | Una fila por registro. |
| Registro | Cada acción, con correo y hora. |
| Resumen | Cantidad de observaciones por proyecto, estado, partida y severidad. Se reescribe sola cada 10 minutos. |
| Respaldos | Lista de copias de seguridad. |

Mire la planilla, pero no la edite a mano: los cambios se hacen desde la app. Cada hoja guarda la trazabilidad en sus últimas columnas (`creado_por`, `creado_en`, `modificado_por`, `modificado_en`, `v`). No se borra nada, salvo cuando se usa **Borrar**: lo demás que se quita queda marcado como inactivo o anulado.
