# CV Studio — perfiles, CV y cartas de presentación

Original visual renderer and section controls are preserved from main (`02b50c7`). The branch removes public CV JSON from the current source tree/build, instead loading the exact master config and section data from a dedicated MongoDB database `cvstudio_data`. The existing profile photo is served only by the authenticated `/api/photo` function. Previous Git history still contains earlier public files; making the repository private is a separate access decision.

## Data model
- `workspaces`: the original owner document keeps its existing ID and draft. New profiles are independent owner-scoped documents, each with a working CV, target role/company, optional cover letter, revision, and reversible archive state. No migration or duplication of the original is needed to open the editor.
- `versions`: immutable snapshots of the original CV, including the original import. New snapshots include its cover letter.
- `profile_versions`: immutable snapshots of each alternate profile, isolated from the original history (including when an older production build is running). Restoring first creates a safety snapshot of the selected profile. No history is overwritten.
- Profiles can be copied from an existing CV, renamed and archived/recovered. Each profile's letter has an independent editable first draft, A4 preview and PDF export; creating a profile does not invent experience or change the source CV.
- The original editor, PDF print, data editing, layouts and customization all remain. The ATS format is an independent per-profile design mode, sharing the same content.

## Deployment
`npm ci`, `npm run preflight`. Preview branch `feature/cv-profiles` requires server-side variables `CV_ALLOWED_EMAIL`, `CV_ORIGIN` (HTTPS origin), `CV_MONGODB_URI` (scoped DB account), `CV_DB_NAME=cvstudio_data`, `CV_AUTH_SECRET` and `CV_PREVIEW_KEY_HASH` (SHA-256 of a strong unique preview code). Production requires `CV_DB_NAME=cvstudio_data`, independent Google web client configuration and secret; the preview code cannot work in production. No mock fallback or public JSON. Never commit private CV values.

## Access audit
`access_logs` stores successful login/logout events, authenticated method, session ID, timestamp and coarse OS/browser. Google logs verified email; shared code cannot identify a person and is explicitly shown unverified. Passwords, codes, raw user agents and IPs are not stored. Only the authenticated CV owner can view latest 100 events. Older session cookies require a fresh login after audit activation.

## Google sign-in
Configure a Google OAuth web client with the Authorized JavaScript origin for the exact production domain. No client secret or redirect URI is needed for GIS popup ID-token verification. Set `CV_GOOGLE_CLIENT_ID` only in Production. The protected Preview uses code auth with five attempts per 15-minute window and the same private CV database with first-edit safeguards. The production environment is Google-only, validates verified owner email and audience, and uses a signed five-minute nonce cookie to bind the credential to the login page. Production must use independent auth secret, origin and the scoped CV Studio MongoDB account; never enable preview code there.

Preview intentionally uses the same durable CV database as production. The branch is protected by Vercel and code authentication with a five-attempt rate limit. The interface identifies real data; each development session creates an immutable safety snapshot before its first edit. Revision checks reject stale writes; restoration also saves the current draft.

## Composable document layouts
The layout registry in `jss/layouts.js` resolves the grid, zones, order and placement from the same existing section configuration. Original, right sidebar, full-width header + columns, and single column use exactly the same section renderers and fitting algorithm. Each profile saves its selected design and optional per-design placements, order and dimensions in `masterConfig.layout`; section content, visibility, weights and components are shared across designs. Older documents and versions retain the initial layout by default. Switching designs never rewrites the legacy grid or section content. The original grid stays available to earlier deployed clients.
The section registry in `jss/section-registry.js` owns template and script availability, including the language component variants; layout selection never depends on duplicated section templates or obsolete script flags. The retired, unmounted legacy configuration panel and its duplicate styles were removed.

## Editor panels
All editor screens use the same fixed header, independent content scroll surface and optional persistent action footer. On phones the editor uses the visible viewport (including keyboard changes), while desktop keeps the side inspector. Design separates layout from appearance; structure groups sections by zone and progressively reveals order, location and weight. Content and section presentation are separate tabs with shared weight controls. Profile and letter editing use the same panel and return navigation. Changes use the existing autosave/history and do not alter the underlying data schema.

The document switch lives in the header, separate from the editing dock. It supports tapping or swiping between CV and cover letter. The editing dock is ordered Design / Structure / Content and adapts to the selected document: letter structure opens recipient/signature fields, content opens the letter text, and design edits the shared visual style. The currently visible document is the one exported to PDF.

### Exportación PDF

El botón PDF genera un archivo A4 con el mismo motor y fuentes del editor. La API privada `POST /api/pdf` valida sesión, origen y documento; renderiza una copia del borrador mediante Chromium local a la función, sin escribir en MongoDB ni enviar el contenido a un proveedor externo. El navegador recibe un PDF con texto seleccionable. En móvil se puede descargar, abrir o compartir mediante la hoja nativa cuando el dispositivo la soporta. En desarrollo y producción se usan las fuentes Inter incluidas en el paquete con su licencia.

### Diseño ATS de una sola página

En Diseño > Formato del CV se puede alternar entre Visual y ATS. El modo ATS mantiene las preferencias visuales originales y representa el contenido profesional del perfil en una única columna, con texto real, encabezados reconocibles, datos de contacto en el cuerpo y todas las entradas guardadas (sin los límites `maxItems`, pesos ni secciones ocultas del diseño visual). La cabecera anterior se usa como respaldo para datos de identidad que falten en el perfil; no se repiten ni se incluyen gráficos o fotos.

El motor ajusta fuente y espaciado para encajar siempre en una página A4, sin cortar el contenido seleccionado. Si la letra resultante es inferior a 9 pt muestra un aviso fuera del PDF. El PDF utiliza este mismo renderizador; los ensayos con datos ficticios comprueban los campos profesionales, su orden de lectura, el texto extraíble y la página única. Ningún formato garantiza la aceptación o puntuación en todos los ATS: el objetivo es facilitar la lectura automática sin inventar ni perder información.

El PDF ATS utiliza las posiciones de la misma vista ajustada y un exportador de texto con Helvetica estándar (WinAnsi) en lugar de emitir glifos individuales. Esto evita ligaduras tipográficas y secuencias de posicionamiento por letra en perfiles en español, inglés o francés. Se limpian únicamente caracteres de control y equivalentes tipográficos del texto de exportación; se mantienen enlaces HTTP(S) completos, fechas homogéneas, idiomas en texto y competencias de los puestos consolidadas en Skills. El borrador y el formato Visual no cambian. Para otros alfabetos se conserva el exportador Unicode, sin sustituir ni eliminar letras. No se garantiza el resultado de un verificador ATS de terceros.

Las descripciones de experiencia ATS se pueden mostrar en modo Breve (por defecto), Completa o Sin texto. Cada puesto conserva la descripción original y admite un campo independiente `atsDescription` y la opción `atsOmitDescription`. Si no hay texto breve propio, se muestra una frase del original, con una segunda frase de alcance cuantificado si cabe. El modo Visual no utiliza esos campos. Se mantienen los puestos, empresa, fechas y competencias, y las versiones guardan ambas descripciones.

En ATS, los idiomas se muestran como nombre y nivel textual sin banderas ni metadatos de presentación. La sección de referencias se excluye del modo ATS, incluso si figura en el perfil original. Ambos datos se conservan para el diseño Visual.

La presentación ATS mantiene una sola secuencia de lectura: cabecera centrada, resumen, logros destacados, experiencia (título y fecha en una línea, empresa y descripción debajo), competencias, formación, iniciativas e idiomas. Las bandas suaves de los encabezados son decoración impresa detrás del texto, no tablas. La exportación conserva el mismo orden del DOM; las fechas se alinean sin superponerse al título y se protegen palabras compuestas (por ejemplo, "cross-functional") de saltos que fragmenten palabras clave.

Por defecto, Diseño > ATS usa **Esencial**, una selección reversible de contenido: todos los puestos y títulos, descripción de los tres primeros puestos y de cualquier puesto con resumen propio, resumen y logros concisos, formación sin temas secundarios, competencias del perfil y de los puestos destacados e iniciativas opcionales. **Completo** recupera los detalles y las secciones ATS sin modificar los datos del perfil.

ATS muestra un único titular profesional (editable en Contenido > Perfil, por defecto el primero del perfil); los demás títulos se utilizan como palabras clave en competencias. En Esencial, resumen y logros comparten un encabezado. La presentación original queda intacta.

Al exportar, el selector inicia con el documento visible. Se puede preparar solo CV, solo carta o ambos (un PDF con CV y carta, en ese orden). Cada documento se renderiza por separado y el archivo combinado conserva dos páginas; seleccionar uno nunca añade el otro. Carta y Ambos siempre pueden seleccionarse. Si la carta está vacía, el botón de guardado se convierte en Editar carta; nunca se exporta una página vacía por error. El PDF se prepara en segundo plano desde que se abre el diálogo o cambia la selección, pero solo se guarda al pulsar Guardar PDF. Hay una sola acción: en móvil usa la hoja nativa de guardado/compartir cuando está disponible, y en los demás casos el enlace de descarga. Cambios rápidos de selección se agrupan y la generación se serializa para que nunca se guarde el archivo anterior.

### Estilo visual infográfico
En Diseño → Plantilla → Estilo visual se puede activar el modo Infográfico sin modificar el contenido ni el formato ATS. Las métricas se leen de títulos explícitos como `~66% LESS DUPLICATION`, `40+ ENGINEERS · 3 TEAMS` o `2 ACTIVE CLIENTS`. Los porcentajes se representan con anillos, los recuentos con unidades y únicamente magnitudes de la misma unidad admiten burbujas proporcionales por área. La trayectoria usa duración real por meses, incluidos los intervalos y solapamientos, sin estimar fechas imprecisas. Los niveles CEFR usan sus seis niveles oficiales, sin asignar puntuación artificial a un nativo. La línea temporal se puede ocultar en la presentación de Experiencia.
Las iniciativas admiten contadores visuales con un sufijo explícito en el título, por ejemplo `Workshop facilitator · 3 workshops`. El texto completo se conserva en los formatos Clásico y ATS, y el contador se muestra separado en Infográfico.

En la distribución Cabecera superior, el estilo Infográfico usa una composición editorial: perfil en una banda de color, métricas a todo el ancho y dos zonas claras. En modo compacto de Experiencia se pueden configurar los puestos con descripción y mostrar u ocultar sus etiquetas, manteniendo siempre los puestos anteriores y sus fechas.

Las tarjetas de impacto alinean cifras, unidades y gráficos en un mismo espacio visual. Las iniciativas usan una estructura común de icono o contador, título y metadatos. Los idiomas tienen columnas alineadas para nombre, nivel y escala CEFR; los nativos y niveles sin CEFR se muestran sin puntuación artificial.

### Banco de hitos profesionales
En Contenido → Banco de hitos se conservan hechos, contexto, organización, periodo y resultados de manera independiente de todos los perfiles. La colección `career_evidence` de la misma base de datos privada almacena cada hito por propietario; las modificaciones conservan las versiones anteriores, las retiradas son archivados recuperables y las escrituras tienen control de revisión. Selecciona hechos y pulsa Copiar para IA para preparar un texto con el puesto objetivo y únicamente los datos elegidos. No se envían automáticamente a ningún proveedor. El texto breve del impacto visual se configura en Contenido → Hitos Ejecutivos → Presentación, separado de los datos completos para ATS y clientes anteriores.

### Lectura de experiencia en ATS
Cada puesto se exporta como un bloque de texto seleccionable: cargo, empresa, ubicación si consta, y periodo MM/AAAA - MM/AAAA (o Present), cada uno en una línea independiente. Los calificadores separados por un guion pasan al contexto de la descripción y no se confunden con la empresa. En Contenido → Experiencia (ATS) se pueden corregir estos campos de salida sin alterar el CV visual. El modal de exportación PDF permite elegir Visual o ATS directamente, sin guardar cambios de diseño.
Las correcciones ATS de puesto, empresa y ubicación acompañan al mismo registro cuando se editan su título, empresa o fechas en Contenido. El guardado del CV y de la corrección se realiza en la misma revisión. Se protege cualquier corrección ya asociada a otro puesto.

### Ajuste del documento en móvil
La barra abierta ocupa el margen disponible sin tapar la hoja; al cerrarla se aprovecha el espacio adicional solo si el botón no cubre contenido. La cabecera infográfica mide sus bloques reales y ajusta la altura de la fila antes de repartir el resto del A4. El aviso distingue contenido recortado de un simple excedente de padding y se recalcula al cargar fuentes o regresar a la app.

El impacto editorial reúne cada cifra y un gráfico pequeño en una medalla de evidencia junto a su explicación, en tres módulos abiertos sin grandes fondos. Los iconos de competencias distinguen la sección de sus categorías. El límite de elementos de Educación siempre muestra el número real de titulaciones adicionales en el CV, sin eliminarlas del perfil ni del ATS.

La columna editorial de competencias, iniciativas e idiomas utiliza categorías sin tarjetas repetidas, etiquetas legibles y escalas alineadas. El ajuste mide la altura real de la columna y aumenta de forma acotada la tipografía y los espacios de lectura cuando hay hueco, sin añadir contenido, modificar datos ni afectar a ATS.

Los PDF se guardan automáticamente con el nombre de la persona del CV y el documento seleccionado (p. ej. `Example Person - CV.pdf`, `Example Person - Cover Letter.pdf`), sin nombres internos de perfil ni etiquetas ATS/Visual. Se conserva la ortografía del nombre y se excluyen caracteres no válidos en nombres de archivo.

En el mismo modal de exportación se muestra el nombre final del archivo. Por defecto incluye el año local de exportación; se puede seleccionar Sin fecha, Año o Fecha completa (AAAA-MM-DD), y añadir opcionalmente el puesto objetivo del perfil. Cambiar solo el nombre reutiliza el PDF ya generado, sin esperar una nueva renderización ni introducir revisiones internas.
