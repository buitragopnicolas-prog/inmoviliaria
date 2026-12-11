# Memoria del proyecto Asesoría Inmobiliaria JB

Codex consulta esta bitácora al iniciar una sesión y actualiza las decisiones cuando cambia su fuente. La oficina usa español de Colombia. Para explicar una decisión técnica, relacionarla con una operación concreta de la inmobiliaria cuando facilite su comprensión.

## Arquitectura de partida para cada sesión

Al retomar JB, localizar en la [Arquitectura V2](ARQUITECTURA_V2_JB.md) el recorrido que se va a cambiar, el módulo que decide sus reglas y la fase en que se encuentra. Contrastar la decisión con el código y las pruebas de ese módulo. Si cambia un límite o una regla acordada, actualizar el documento que la define y registrar aquí la decisión y su evidencia. Esta lectura forma parte de las [instrucciones de inicio de Codex](../AGENTS.md).

**Sistema actual.** La web pública, la cuenta del cliente y el panel administrativo viven en Next.js App Router (`apps/web`). Comparten un inicio de sesión y consultan la API REST modular de NestJS (`apps/api`), que autoriza cada operación. Prisma persiste los datos de negocio y los metadatos en PostgreSQL. MinIO conserva los archivos y ClamAV participa en el escaneo según la política de carga. El [mapa técnico](ARQUITECTURA.md) describe cómo se conectan estas piezas y el [Compose local](../docker-compose.yml) define cómo se levantan.

**Evolución acordada.** Para cada regla nueva, identificar su contexto de negocio mediante DDD. Los contextos propuestos son inventario y publicación, arrendamientos y cartera, pagos y conciliación, identidad y acceso, y atención a prospectos. En los módulos que lo necesiten, el dominio expresa la regla, la aplicación coordina el caso de uso mediante puertos y los adaptadores conectan la API, Prisma y los proveedores. Las dependencias apuntan hacia el dominio. La adopción es gradual dentro de la API NestJS existente. La [guía de patrones](PATRONES_ARQUITECTURA.md) y la [prueba de arquitectura](../scripts/architecture.test.mjs) concretan estos límites.

En la portada, **Compra y vende** permite buscar inmuebles y bienes en venta, **Arrendar** abre el inventario de arriendos y **Vehículos y bienes** abre el catálogo de artículos. **Servicios** presenta la oferta de la oficina. **Clientes** da acceso a quienes contratan servicios jurídicos, contables y tributarios. Arrendatarios y propietarios tienen sus propias entradas. Administración publica ofertas, artículos y contenido de las páginas. El diseño conserva la paleta corporativa de JB y respeta la preferencia de movimiento reducido. Véanse los [destinos y fases del producto](ARQUITECTURA_V2_JB.md) y la [identidad visual](IDENTIDAD_JB.md).

## Fuentes que rigen la implementación

| Área | Regla vigente y fuente |
| --- | --- |
| Producto y alcance | La web pública, el portal autenticado y la administración comparten una API. La [arquitectura V2](ARQUITECTURA_V2_JB.md) distingue funciones disponibles y fases. El [prompt maestro](PROMPT_MAESTRO_JB.md) conserva los objetivos completos. |
| Arquitectura de software | Cada módulo protege una regla de negocio identificable. Aplicar DDD, puertos y adaptadores y dependencias hacia el dominio donde aporten valor. Ver [patrones](PATRONES_ARQUITECTURA.md) y [prueba de dependencias](../scripts/architecture.test.mjs). |
| Web, identidad y accesibilidad | Conservar el login único, destinos reales, estados de error, acceso por teclado y preferencia de movimiento reducido. Seguir las [instrucciones de la web](../apps/web/AGENTS.md) y la [identidad JB](IDENTIDAD_JB.md). |
| Operación y contabilidad | Contrato, factura, pago y conciliación representan etapas distintas. El reporte manual queda pendiente de revisión. La API determina el actor, valida titularidad, saldo y estado, y conserva auditoría. Consultar los [contratos REST](API.md), el [flujo de pagos](PAGOS_MANUALES_Y_N8N.md) y el [esquema de datos](../apps/api/prisma/schema.prisma). |
| Documentos y medios | MinIO almacena los archivos y la API controla su acceso y escaneo. Usar datos sintéticos en pruebas. Consultar los [controles de seguridad y QA](SECURITY_AND_QA_AUDIT.md). |
| Infraestructura y entrega | Local, DEV y producción tienen datos y secretos independientes. Aplicar el [procedimiento de entornos](LOCAL_Y_DESPLIEGUES.md), el [Quality Gate](SONAR.md) y el [plan de respaldo y restauración](BACKUP_RESTORE_RUNBOOK.md). |
| Otros proyectos | Adaptar el [modelo para Codex](MODELO_ARQUITECTURA.md). Los ejemplos de UMBRAL ilustran decisiones de arquitectura y pertenecen a su propio dominio. |

## Desarrollo guiado por especificaciones

### Lanzamiento del modelo editorial a DEV

El encargo del 23 de noviembre selecciona el boceto que integra los tres recorridos en una sola página. El visitante debe poder abrir una ficha del inventario con la rueda, enviar una búsqueda y escoger el camino de compra o arriendo, publicación o cuenta. La prueba local y la verificación de DEV deben observar los tres bloques en ese orden, con teclado y movimiento reducido. La fuente de contenido es la oficina y el inventario del entorno. El tratamiento de datos de prueba cargado en el CMS local continúa limitado a su base. Registrar el commit y la ejecución de GitHub antes de considerar el lanzamiento verificado.

En el Compose local, Edge 158.0.4370.33 abrió la ficha desde el tambor, verificó el envío GET de barrio, ciudad y canon y llegó a los siete destinos. Pasaron las pruebas a 390 px, de movimiento reducido y de navegación por teclado sin JavaScript. El revisor de 21st encontró cero incidencias en la nueva composición. La auditoría detectó un aviso alto en `effect`, usado por Prisma. Se actualizó el bloqueo a 3.22.5, Prisma validó su esquema y la auditoría pasó el umbral alto (siete avisos moderados y uno bajo). Antes del lanzamiento, tanto `/` como `/api/health/ready` de DEV respondían 503. El candidato de integración local `479336538fc15562bc50993861e507c7e3a9337e` contiene cuatro migraciones que todavía no formaban parte de `origin/main`. En una base PostgreSQL desechable se instaló la versión anterior, se creó una cuenta sintética y se aplicaron las cuatro. La cuenta conservó su identificador y quedó clasificada como arrendataria. JB confirmó desplegar la portada junto con los catálogos y portales actuales de local. El candidato compiló desde una instalación limpia. Las 40 comprobaciones HTTP del candidato pasaron. La [solicitud de integración 22](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/22) inicia CI.

El alcance autorizado incluye los catálogos y los tres portales de la versión local. La primera ejecución en main aprobó migraciones, pagos y compilación de las imágenes. Sonar rechazó el commit `04119f363764846ddd5c06336a04db5a49eaf8f2` y GitHub omitió el paso de despliegue. [Ejecución en GitHub](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45136153896)

La revisión `73dde2479c66a3055de844b1378c343f99f35c5e` pasó el control Sonar local con 93,4 % de cobertura del código nuevo, cero incidencias y 0 % de líneas nuevas duplicadas. En datos sintéticos separados se verificaron en Edge los tres perfiles, la asignación de PDF, el pago de una factura y su conciliación, los catálogos de venta y la edición del contenido público. El mapa de calor respondió al puntero y se borró desde su control. En el E2E local del formulario de pago, el reporte quedó pendiente hasta la confirmación administrativa y el saldo final fue cero. La ejecución de la revisión también comprobó que Chrome en Linux recibe el PDF privado en línea y que su texto es legible. [Revisión en GitHub](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/23)

La ejecución de main correspondiente a `fdc8fd9329e10fe726f48ae1b50e8e3373126ee8` completó las pruebas integradas en Linux y la compilación de las imágenes. El control remoto de Sonar rechazó la promoción y el paso de despliegue se omitió. [Ejecución de main](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45142250724)

El commit `f4accb1ec13dba3891e0e46b7ede6d406d70f960` pasó los controles de GitHub y Sonar del VPS. Las dos ejecuciones de despliegue llegaron a PostgreSQL, pero agotaron el plazo del job de política de MinIO. El dominio DEV respondió HTTP 503 a portada, disponibilidad y catálogo. Para el siguiente despliegue se verifican la réplica y los destinos listos de MinIO en el namespace de desarrollo, manteniendo su volumen. [Ejecución del VPS](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45146501875) · [Ajuste de almacenamiento](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/25)

El commit `b3350b6d3aed762aa52eb1405131fde60f36cb69` pasó Sonar y detectó `ImagePullBackOff` en MinIO de DEV. El volumen seguía vinculado. JB autorizó importar las dos imágenes locales a través de la conexión exclusiva de desarrollo. En el ensayo, la lectura anónima del borrador cifrado devolvió 404, las dos comprobaciones de integridad pasaron y `containerd` registró ambos identificadores oficiales. Edge volvió a pasar los siete destinos en local. [Diagnóstico en DEV](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45206713641) · [Cambio de transferencia](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/26)

El commit `e3ced9f81f98fc5855a84b0c65d1bead1c7c57a2` pasó Sonar y la primera ejecución registró las dos imágenes en el VPS. MinIO quedó disponible con su volumen y completó la escritura y lectura de prueba. GitHub perdió la sesión SSH durante la compilación web. Desde el dominio de DEV, Edge 158 verificó después la portada editorial, los siete enlaces, la galería, los filtros con inventario real, la vista de 390 px, el teclado y el movimiento reducido. La API de disponibilidad informó `ok` y el catálogo devolvió HTTP 200. Se retiraron el secreto y el borrador cifrado. [Primera ejecución](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45213205853/attempts/1)

El segundo intento agotó el plazo del job de rol de PostgreSQL. En el tercero ese job pasó y el de MinIO terminó con código 137. El endpoint de MinIO seguía disponible. Se incorporaron diagnóstico de eventos limitado a DEV, solicitudes de recursos para ambos jobs, mantenimiento de la conexión SSH y reutilización de la instalación de dependencias al construir API y web. Se verificaron seis pruebas Linux y una construcción local de la imagen de API. [Ajuste de reintentos](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/27)

**Versión activa y verificada para pruebas en DEV.** El diagnóstico del VPS leyó el comprobante `e3ced9f81f98fc5855a84b0c65d1bead1c7c57a2` y encontró una réplica lista tanto de la API como de la web con ese mismo SHA. El servidor escribe el comprobante al terminar las migraciones, la disponibilidad y las pruebas internas de acceso, pagos manuales y archivos. La primera sesión SSH perdió la conexión antes de que GitHub registrara ese resultado. El ajuste operativo posterior `77da48b0b073ed40665d6d6de27f8ce4ef0e7c95` pasó CI y Sonar, pero su despliegue se detuvo antes de cambiar las imágenes de la aplicación. Kubernetes registró una expulsión por presión de disco en el job de PostgreSQL y otra anterior en el job de MinIO. Queda pendiente resolver la presión de disco del nodo antes de otra promoción. El alcance autorizado termina en DEV. [Comprobante del VPS, imágenes activas y eventos de Kubernetes](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45242223389/job/137935825659)

### Comparación de portadas con 21st y Motion

Solicitud local del 23 de noviembre de 2026, fase de experiencia pública. El visitante puede comparar tres portadas de JB, buscar arriendos, abrir una ficha publicada y seguir los recorridos de los tres perfiles. La autorización de esta exploración comprende las prestaciones de la cuenta de pago de 21st y sus créditos disponibles. Usar el texto del CMS y el inventario público. Para la prueba de calor y movimiento, las interacciones del puntero y la inclinación opcional se procesan en la página. Verificar teclado, tacto, movimiento reducido, galería vacía y continuidad de los destinos. La selección definitiva corresponde a JB.

El inicio local ofrece Luz, Órbita, Recorridos y la referencia Original. Se reutilizan el buscador GET, el CMS, la ruta de fotos y los destinos vigentes. La API y los permisos de cuentas, publicaciones y pagos siguen bajo los módulos existentes. 21st entregó dos bocetos en la primera generación y uno específico para Recorridos en una segunda generación tras el fallo de una variante. El saldo comunicado pasó de 500 a 482,50 créditos. La comparación queda disponible para revisión de la oficina. [Recorridos, controles y pruebas de la portada](SDD_UX_MOTION.md#comparación-local-de-portadas-con-21st)

### Bloque local · Portales por perfil y autorización de datos

Solicitud del 23 de noviembre de 2026. Fase de autoservicio, módulos de identidad, publicaciones, servicios, documentos y facturación. Las cuentas existentes conservan arrendamientos, PDF y facturas. El propietario se registra, publica fotografías de un inmueble para arriendo o venta y edita sólo sus avisos. El cliente de servicios consulta su contrato, su tipo de servicio y sus facturas. Administración asigna documentos, emite cobros y edita ocho espacios de servicios. Compra y vende busca inmuebles y bienes muebles. El visitante acepta expresamente la versión publicada de la política al registrar datos. Verificar que un segundo usuario no pueda administrar el aviso ni ver documentos o facturas ajenos, que una oferta retirada desaparezca y que la solicitud quede vinculada al servicio seleccionado. Entorno autorizado local.

Implementación del 23 de noviembre. El alta guarda un único perfil por cuenta. Las cuentas históricas mantienen el perfil de arrendatario. Propietarios dispone de borradores, galería y retiro de avisos. Clientes de servicios recibe PDF con el tipo de servicio. Los ocho espacios se editan en Administración → Contenido → Servicios y contactos. La facturación directa a una cuenta usa el mismo saldo, reporte de pago y revisión que el arriendo. El ensayo local en Edge usa identidades sintéticas y los puertos 13613 y 14613. Véase el [recorrido verificable](SDD_UX_MOTION.md#portales-publicaciones-y-privacidad).

La persona responsable del proyecto suministró los datos de identificación y autorizó cargar la política adaptada exclusivamente en local el 23 de noviembre de 2026. La versión puesta a prueba se conserva en el contenido editorial de contacto. Los modelos editables del acuerdo y del reporte de incidentes se entregaron fuera del repositorio. La adopción y la fecha de vigencia en otros entornos requieren decisión de JB.

**Documentos, boletín y participación · 23 de noviembre de 2026.** Fases 3 y 4. Administración asigna PDF a una cuenta registrada, publica o reemplaza solicitud y contrato modelo, y adjunta PDF y enlaces a publicaciones con resúmenes extensos. El cliente abre únicamente los archivos de su cuenta. El visitante puede consultar los formatos, leer el boletín, abrir el chat del número autorizado o depositar una sugerencia. Comprobar en local la asignación por identidad, el aislamiento entre sesiones, la visibilidad tras archivar, la lectura de más de 500 caracteres y la llegada de la sugerencia al buzón administrativo. Los archivos se escanean y la API decide el acceso antes de servirlos.

**Evidencia del bloque de documentos.** En el Compose local quedaron disponibles los PDF privados por cuenta, los modelos de arriendo, el boletín ampliado, el botón de contacto por WhatsApp y el buzón. En Edge 158 se probó el acceso de dos clientes, la subida y sustitución de los formatos, una publicación de 901 caracteres con tres fuentes y dos adjuntos y una sugerencia anónima. La API retiró el acceso a los adjuntos del artículo archivado. Las escrituras de prueba se hicieron con PostgreSQL y MinIO aislados. Los PDF reales de solicitud y contrato quedan a cargo de la oficina. [Recorrido y evidencia SDD](SDD_UX_MOTION.md#documentos-boletín-y-buzón) · [Contrato REST](API.md#documentos-pdf)

**Bloque local de catálogos y edición pública, 22 de noviembre de 2026.** En las fases 2 y 4, un visitante entra desde Comprar, Arrendar, Vehículos y bienes, Servicios o Clientes. Espera encontrar el inventario correspondiente con fotos y precio, consultar el servicio y su contacto o abrir el acceso de clientes. Administración debe poder publicar y retirar ofertas, escribir artículos y cambiar la identidad, la portada, Nosotros, los servicios y el pie con su enlace de tratamiento de datos. Los cambios persisten en PostgreSQL. Verificar que las ventas no aparezcan en arriendos, que un borrador no sea público, que las fotos abran en la ficha y que un cambio editorial se vea después de guardarlo. Las operaciones editoriales requieren ADMIN.

**Resultado local.** La oficina gestiona los textos, imágenes y enlaces en Contenido del sitio. La portada dirige a tres inventarios, al directorio de servicios y al acceso para clientes. Ofertas de venta administra inmuebles y artículos con fotos. Artículos permite escribir, importar texto, guardar borradores y publicar. En Edge se completó el recorrido de publicación y retirada con dos ofertas sintéticas. Las lecturas públicas comparten una caché que se invalida al publicar desde administración. El editor consulta la revisión en PostgreSQL. La comprobación completa y el procedimiento para repetirla están en la [memoria SDD](SDD_UX_MOTION.md#catálogos-de-venta-y-contenido-público-editable). La revisión visual de 21st queda como siguiente bloque solicitado.

Antes de implementar un bloque, identificar actor, intención, datos, permisos y criterio de aceptación. Elegir el cambio mínimo que permita comprobarlo. Al cerrar, añadir la prueba o evidencia, el entorno observado y los pendientes. Para cambios con varias integraciones, documentar además las dependencias, fallos parciales y recuperación. La fuente de verdad de cada regla sigue en el documento, contrato o prueba enlazado.

La herramienta identificada en el acuerdo anterior es [RSC Harness de Eric Risco](https://ericrisco.github.io/rsc-harness/), para Codex y con alcance de proyecto. Su activación requiere el plan emitido por su asistente de instalación y su comprobación final. En la preparación de este bloque el registro npm resultó inaccesible. Esta bitácora es la memoria mantenida por JB. La instalación de RSC queda pendiente de evidencia del CLI.

## Movimiento de la interfaz de JB

**Entrega 1 implementada y probada en local, 20 de noviembre de 2026 (Bogotá).** El visitante encuentra el primer campo del buscador completo en una ventana de 390 × 844 px. El catálogo envía los filtros antes de recibir el inventario. Se comprobaron el regreso desde la ficha, el reintento y el recorrido sin JavaScript. La prueba HTTP y la reproducción de los fragmentos en Edge verificaron el orden de entrega y la conservación del foco y del canon. En la conexión HTTP ordinaria del navegador se observó almacenamiento temporal de la respuesta hasta el final. El MCP de 21st respondió, la compilación web terminó y pasaron 77 comprobaciones locales. Next.js 16.4.3 avisó de una vulnerabilidad en la versión instalada. [Evidencia y condiciones de prueba](SDD_UX_MOTION.md#entrega-1--búsqueda-pública-de-arriendos)

**Entrega 2 implementada y verificada en local, 20 de noviembre de 2026 (Bogotá).** Mi cuenta selecciona la referencia dentro de las facturas del titular y anuncia aprobación solo para `APPROVED`. En Edge, una factura sintética de $3.400.000 conservó su saldo al pasar a revisión y al rechazarse el reporte. Al confirmar un segundo reporte, el saldo pasó a $0. Los dos enlaces siguieron mostrando el estado de su propio pago. Se comprobaron el aislamiento entre titulares, la doble pulsación, la recuperación de errores, los PDF verificados por ClamAV y la auditoría en PostgreSQL. [Criterios y evidencia](SDD_UX_MOTION.md#entrega-2--cuenta-pago-y-conciliación)

**Entrega 3 implementada y verificada en local, 21 de noviembre de 2026 (Bogotá).** En Edge, las fichas con cero, una y siete fotos mostraron los controles correspondientes. Se abrieron los originales con JavaScript desactivado. Al cerrar el visor volvió el foco a la portada y «Solicitar visita» llevó al formulario del inmueble. La visita y el contacto conservaron los cinco campos después de un fallo. Al corregir y reenviar, PostgreSQL guardó una sola solicitud por envío confirmado. El login conservó el correo, limpió la contraseña tras el rechazo y abrió la cuenta o la administración según el rol. Se comprobaron teclado, toque, Motion y movimiento reducido. La web compilada sirve las fotografías propias desde su mismo origen. Pasaron 86 comprobaciones automatizadas. Ese día quedó pendiente la actualización de Next.js. El seguimiento del catálogo registra su cierre con 16.4.6. [Recorridos y evidencia local](SDD_UX_MOTION.md#entrega-3--ficha-contacto-y-acceso)

**Preferencia vigente de interfaz.** Por indicación del usuario, cada recorrido nuevo o modificado incorpora Motion y su presentación con movimiento reducido. Cuenta, pago, conciliación, contacto y acceso comparten el aviso de estado con texto legible desde el servidor. Los controles conservan el foco durante la espera. [Regla de la web](../apps/web/AGENTS.md) · [Movimiento en la arquitectura](ARQUITECTURA_V2_JB.md#diseño-y-movimiento)

**Entrega 4 implementada y verificada en local, 21 de noviembre de 2026 (Bogotá).** Noticias recupera el párrafo y la posición dentro de él al volver en la misma pestaña. IA presenta las fases y magnitudes que comunica cada modelo y anuncia la finalización al recibir el resultado. En Edge se completaron una traducción y una inferencia de emojis después de un fallo de descarga. En inventario y facturación, el foco volvió a la fila editada, incluso cuando el vencimiento movió la factura a otra página. Si la edición saca el registro del filtro, el foco vuelve al encabezado de la lista. Se verificaron Motion y movimiento reducido con datos sintéticos. [Criterios, implementación y evidencia](SDD_UX_MOTION.md#entrega-4--lectura-herramientas-ia-y-edición-administrativa)

**Cierre local de los pendientes del catálogo y Next.js, 21 de noviembre de 2026 (Bogotá).** El formulario de arriendos llega completo y las tarjetas se solicitan aparte. En Edge 158 se editaron y enviaron los tres filtros mientras la primera consulta seguía pendiente. Al llegar los resultados se conservaron el foco y el borrador de Ciudad. Se verificaron las respuestas fuera de orden, el historial, Motion, movimiento reducido y el envío sin JavaScript. La web compiló con Next.js 16.4.6 y la auditoría de sus dependencias de producción devolvió cero vulnerabilidades conocidas. Las cuatro entregas SDD tienen evidencia local. [Prueba y evidencia de cierre](SDD_UX_MOTION.md#seguimiento-de-entrega-1--filtros-y-nextjs-1646) · [Entornos y despliegues](LOCAL_Y_DESPLIEGUES.md)

Para el visitante sin sesión, la portada debe entregar su titular y el buscador mientras la API local responde por los inmuebles destacados y las noticias. Cada sección indica su propio estado de carga. La comprobación usa datos sintéticos y retrasa las dos respuestas por separado.

El visitante recorre portada, catálogo, ficha, noticias, contacto y acceso con teclado, ratón o pantalla táctil. El usuario autenticado consulta su cuenta y el administrador abre menús y formularios con sus permisos habituales. Este bloque modifica la presentación de esos recorridos. Los formularios conservan sus valores, el foco y la acción que procesa los datos. El criterio local es observar entradas breves, respuesta al interactuar y confirmación visual de actividad, con una presentación estática al solicitar movimiento reducido. Se conserva la paleta de la [identidad JB](IDENTIDAD_JB.md).

**Evidencia local, 20 de noviembre de 2026.** Compilación de producción de Next completada. Pasaron 36 [pruebas de componentes](../scripts/web-components.test.mjs), incluidas la navegación y la devolución del foco de la galería, 27 de regresión y dos de arquitectura. Diez rutas de la aplicación compilada respondieron con HTTP 200 usando datos sintéticos en el mismo proceso. En Edge se comprobó la animación de entrada del titular y su desactivación con movimiento reducido sobre el HTML renderizado. La portada con movimiento reducido mantuvo el ancho disponible a 489 y 1395 px. La comparación de 24 variables corporativas y funcionales coincidió con la paleta anterior. En esa fecha quedaban pendientes la interacción en el navegador y la verificación con contenedores. Las entregas SDD y el lanzamiento del 21 de noviembre documentan las comprobaciones posteriores.

**Revisión en el navegador local, 20 de noviembre de 2026 (Bogotá).** En `http://localhost:3000/` se observaron el buscador y tres inmuebles destacados. Esa instancia entregó una versión anterior del titular, con un salto de línea y sin la animación de las dos líneas del código actual. La ruta `/laboratorio/motion` mostró la página de recurso no encontrado, como está previsto fuera de desarrollo. Durante la entrega 1, Edge abrió el laboratorio del árbol de trabajo por HTTP con Next en desarrollo en un puerto aislado. La variante Modern PropTech respondió 200, conservó el texto blanco sobre el fondo azul y situó la búsqueda antes de la foto en móvil. La comprobación posterior con los contenedores de JB figura en el lanzamiento del 21 de noviembre.

## Arranque completo en Windows

**Criterio del lanzamiento local.** Arrancar el árbol de trabajo en Docker Desktop con los volúmenes existentes. Comprobar que PostgreSQL, MinIO y ClamAV responden, que Prisma ha aplicado las migraciones y que la API y la web sirven la versión construida. Como visitante, recorrer el catálogo y la ficha. Con las cuentas locales de demostración, comprobar el acceso al portal y a administración según el rol. Usar datos sintéticos para las pruebas de escritura y registrar la identidad de las imágenes y los resultados observados.

### Lanzamiento local del 21 de noviembre de 2026

El lanzador `scripts/start-local.ps1 -Completo` construyó el directorio de trabajo sobre `9cd52928a83b89dd3ff5e56a2a77195313c6e1b1`, incluidos sus cambios locales. La identidad de los ejecutables se tomó de los contenedores en ejecución. La web sirve Next.js 16.4.6 en [localhost:3000](http://localhost:3000/).

| Imagen ejecutada | Identificador Docker |
| --- | --- |
| `inmoviliaria-web` | `sha256:86247d9282682350a30e15c549d0034fc79e3f1942250bbf9660a27f207232ad` |
| `inmoviliaria-api` | `sha256:e8236efd26986db6a73ca03f8e7092925135319491894d3d8a060fa8afb8b71d` |

| Proceso | Comprobación sobre el entorno local |
| --- | --- |
| Arranque y persistencia | Web, API, PostgreSQL, MinIO y ClamAV quedaron en ejecución. Los inicializadores del rol de PostgreSQL y del bucket terminaron con código 0. Prisma encontró 11 migraciones y confirmó que el esquema estaba al día. |
| Archivos y salud | La [API lista](http://localhost:4000/api/health/ready) comprobó PostgreSQL y acceso al bucket. MinIO respondió 200 a su ruta de disponibilidad y el escáner devolvió `PONG`. |
| Web pública | Edge 158 abrió la portada en una ventana móvil con movimiento reducido. Encontró cinco destinos y tres inmuebles publicados. Se buscó por título, se abrió la ficha y se comprobó el asunto de la solicitud de visita. La página de noticias cargó. |
| Cuenta y administración | Como visitante, cuenta y panel redirigieron a login. Con dos sesiones de demostración separadas se abrieron «Mis facturas» para el cliente y «Resumen operativo» para administración. Se recorrieron inventario, facturación, conciliación y contactos. |

Las pruebas de escritura usaron las mismas imágenes en una segunda instancia de Compose con su propia base `inmobiliaria_ci`, bucket y escáner. En Edge se envió la visita desde una ficha y se encontró la solicitud en administración. En pagos se verificaron QR, Bre-B, transferencia y consignación con comprobantes PDF sintéticos. El saldo permaneció pendiente hasta la confirmación administrativa. Dos confirmaciones concurrentes produjeron una sola aprobación. También se verificaron el visor privado, el escaneo, los permisos, la auditoría y el saldo final en cero mediante formularios web. [Prueba de pagos y conciliación](../scripts/e2e-manual-payments-ci.mjs)

Pasaron los tipos, las dos pruebas de límites arquitectónicos, 136 pruebas de `test:unit`, 19 comprobaciones HTTP y los tres recorridos del catálogo en Edge. Los cinco casos del protocolo SSH que la suite omite en Windows pasaron en un contenedor Linux sin red. [Pruebas del proyecto](../package.json) · [Criterios de catálogo y Motion](SDD_UX_MOTION.md#seguimiento-de-entrega-1--filtros-y-nextjs-1646)

Para la prueba manual del operador en este equipo se configuraron transferencia y consignación con una cuenta ficticia en el entorno local. Se preparó la factura de demostración `FAC-2026-9B422B2A` por 180 000 COP. En Edge, el cliente abrió su formulario de reporte y el administrador abrió Conciliación en una sesión independiente. La factura quedó disponible para que el operador envíe y confirme su propio reporte.

Al abrir `Iniciar-JB.cmd`, el operador debe llegar en su navegador a la portada del Compose local. El lanzador usa la cuenta de Windows y los mismos servicios y datos del arranque completo. Antes de abrir el navegador comprueba el título de la portada, su buscador y el encabezado del catálogo en el HTML recibido. Una respuesta vacía con estado 200 debe informar del fallo.

**Recuperación local del 22 de noviembre de 2026.** Con Docker Desktop disponible, los cinco servicios permanentes deben poder volver a arrancar después de un reinicio del motor. El operador debe poder abrir el login, entrar como cliente o administrador y consultar el estado de la factura de prueba. La verificación solo requiere lecturas y el inicio de sesión de las cuentas de demostración.

La web y la API rechazaban las conexiones en los puertos 3000 y 4000. Web, API, PostgreSQL y MinIO aparecían detenidos con código 255 y política de reinicio desactivada. Se recuperaron con sus imágenes y volúmenes existentes. Docker confirmó `unless-stopped` en los cinco servicios permanentes. El login respondió 200 y mostró el formulario en el navegador integrado. En Edge, el cliente pudo abrir el reporte de la factura de prueba y el administrador pudo abrir Conciliación.

El operador local debe poder iniciar JB desde cualquier carpeta con su cuenta de Windows. El lanzador usará el Compose del repositorio, el `.env` local y los volúmenes del proyecto. La API aplicará las migraciones y la carga de demostración previstas en Compose. El resultado esperado es la web accesible con PostgreSQL, MinIO y ClamAV disponibles. Un fallo del motor, de la inicialización o de la aplicación debe terminar el arranque con un error identificable.

**Verificación local del 20 de noviembre de 2026.** [Iniciar-JB.cmd](../Iniciar-JB.cmd) invoca el [lanzador](../scripts/start-local.ps1) por ruta. Compose reconoció los siete servicios desde fuera del repositorio. En PowerShell 5.1 y 7 pasaron seis escenarios simulados por versión (motor disponible, recuperación, fallo de Docker Desktop, de Compose, de la API y del catálogo). El archivo por lotes propagó éxito y error desde una ruta con espacios. El inicio de infraestructura propagó fallos simulados de ambos inicializadores. Pasaron los tipos, dos pruebas de arquitectura, 27 de regresión y 34 de componentes. El intento real terminó antes de crear contenedores: Docker Desktop se cerró y la consulta a WSL devolvió `Wsl/E_ACCESSDENIED` en esta sesión. El lanzamiento del 21 de noviembre completó el arranque real en este equipo.

## Especificación del bloque para DEV

La propuesta de destinos de esta sección correspondió al 19 de noviembre. Los destinos locales vigentes se documentan en el bloque de catálogos y edición pública del 22 de noviembre.

**Objetivo.** Un visitante debe poder seguir los cinco destinos de la portada y un administrador debe poder entrar por su sesión habitual. Este bloque incluye la portada V2, contacto contextual, laboratorio de diseño local, guía reutilizable, reglas de agentes y pruebas de arquitectura. La base de preparación es el commit `9cd52928a83b89dd3ff5e56a2a77195313c6e1b1`. Registrar el SHA desplegado en la evidencia de Actions y del VPS.

| Recorrido o control | Resultado esperado | Evidencia |
| --- | --- | --- |
| Inicio → Comprar, Arrendar, Vehículos y bienes, Servicios o Clientes | Cinco enlaces accesibles dirigen a tres consultas contextuales, al catálogo o a la cuenta, respectivamente. | [Pruebas de componentes](../scripts/web-components.test.mjs) y [verificación de DEV](../scripts/smoke-dev-vps.py). |
| Consultar por compra, bienes o servicios | El formulario presenta el asunto correspondiente y permite editarlo. Un interés desconocido deja el asunto libre. | Prueba de formulario en local y comprobación de asuntos de los tres destinos en DEV. |
| Acceso y administración | Cuenta y panel exigen sesión. El administrador autenticado conserva el acceso correspondiente a su rol. | Pruebas de autenticación, componentes y verificación de sesión de DEV. |
| Diseño y movimiento | Revisar los cinco destinos en escritorio y móvil, con teclado y movimiento reducido. El laboratorio de diseño se habilita solo en desarrollo local. | Revisión visual y comprobación del comportamiento de la compilación. |
| Pagos y medios | Reportar un pago mantiene el saldo pendiente hasta la revisión autorizada. Los medios configurados, el QR y la protección de archivos pasan sus controles. | E2E sintético de CI y verificación de DEV sobre API, almacenamiento y escáner. |
| Release | GitHub CI y Sonar aprueban el SHA exacto. El VPS completa el rollout, ejecuta la prueba del entorno y registra el SHA después de que pase. | [Workflow](../.github/workflows/pipeline.yml) y [procedimiento de despliegue](../scripts/deploy-vps.sh). |

**Autorización del bloque.** Nicolás autorizó desplegar y verificar en DEV el 19 de noviembre de 2026 (Bogotá). Una autorización, un paquete local o una visita al dominio por sí solos no acreditan un despliegue. Para decidir el paso a QA, registrar la ejecución de Actions, el SHA verificado, la revisión visual y las incidencias. La aprobación de producción es independiente.

**Evidencia de preparación local.** Compilaron API y web. Pasaron los tipos, 2 pruebas de arquitectura, 27 de regresión, 34 de componentes y 16 del verificador de DEV con respuestas simuladas. El servidor Next compilado respondió correctamente en 8 comprobaciones en el mismo proceso, incluido el retorno a login desde cuenta y administración. En esta sesión las conexiones TCP locales bloquearon la suite HTTP y tres pruebas de ClamAV. En Windows cinco pruebas de respaldo fallaron al comprobar permisos POSIX. El motor Docker estuvo inaccesible. La ejecución integrada en Linux, el análisis Sonar, el despliegue DEV y la revisión visual siguen pendientes de evidencia remota.


## Galería y mapa en fichas de arriendo y venta · 24 de noviembre de 2026

La versión `29ab67e10c5f4c0f28c29ececda24aea7ed63235` pasó el control de tipos, compilación, pruebas de componentes, integración y Sonar. En Edge 158 se abrió la fotografía seleccionada, se cambió de foto y se devolvió el foco al cerrar el visor. Las pruebas locales de arriendo y venta recorrieron la elección, arrastre, guardado y retirada del pin. La cartografía real cargó y se comprobó el movimiento reducido. Una publicación sin coordenadas permite ver Colombia y buscar la dirección sin atribuirle un marcador. [Cambios de galería y ubicación](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/28) · [Accesibilidad y fichas anteriores](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/29)

En el primer intento de despliegue, el VPS permitió volver a programar cargas al despejarse la condición de disco. La revisión autorizada se limitó a imágenes de la aplicación de DEV y no registró eliminaciones. Se importaron las dos imágenes verificadas de MinIO y se confirmó que su servicio estaba listo. Pasó la configuración de PostgreSQL. La tarea que configura los permisos de MinIO agotó su plazo. El último comprobante disponible del VPS identificaba `e3ced9f81f98fc5855a84b0c65d1bead1c7c57a2`. [Primer intento en DEV](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45516790588/job/138882311526)

A las 19:46 de Bogotá, el dominio de DEV agotó el plazo de conexión HTTPS desde este equipo y desde un ejecutor de GitHub. La validación pública de la galería y del mapa quedó pendiente de recuperar el acceso al VPS. [Comprobación externa](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45520693113)


El reintento completó la configuración de PostgreSQL y la política de MinIO, incluida la prueba de escritura, lectura y privilegios. El VPS registró 31 GiB libres y 84 % de uso. La revisión autorizada tampoco registró imágenes retiradas en este intento. El último mensaje del servidor fue la instalación de dependencias de la imagen de la API a las 19:36 de Bogotá. Ante la pérdida de acceso al dominio desde dos redes, se canceló el reintento SSH en GitHub a las 20:12. El servidor no devolvió un comprobante para la versión nueva. La comprobación externa del recorrido público requiere recuperar la conexión al VPS desde el alojamiento. [Registro del reintento](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45516790588/job/138886110330)


### Recuperación de DEV tras restablecer la conexión

La portada volvió a responder con HTTP 200. La API seguía en HTTP 503. Para aliviar el trabajo del VPS, el ejecutor de GitHub compila las imágenes de DEV. El servidor contrasta la huella del paquete con un comprobante del workflow de main antes de importarlo. Dos intentos con la versión `bdb87bb` acreditaron e importaron las imágenes. En ambos la tarea inicial de PostgreSQL venció por una restricción de asignación del nodo. [Registro del segundo intento](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45544379693/job/138977418407)

La siguiente versión usa una imagen de API específica de DEV de 844 MB y espera a que Kubernetes admita cargas. En una base PostgreSQL local aislada, la imagen aplicó todas las migraciones y se comprobaron las cuatro columnas de ubicación en arriendos y ventas. Pasaron las 16 pruebas locales de infraestructura. [Cambio de capacidad en DEV](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/33)


### Galería y ubicación verificadas en DEV

El 24 de noviembre de 2026 a las 23:49 de Bogotá, el VPS completó la migración y los despliegues de API y web, verificó el acceso, el almacenamiento y el escáner y registró el SHA `6ccfa95900fa8f814610346d70a09f63a6842703`. Las comprobaciones previas y posteriores a la importación encontraron espacio disponible y conservaron todas las imágenes. Se retiraron la credencial y el paquete temporal de transferencia. [Registro del VPS](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45547806638/job/138984822899)

**Galería.** Edge 158 abrió la segunda imagen de la portada, mostró una imagen de 1200 × 760 px, navegó entre imágenes y devolvió el foco a «Ampliar foto» al cerrar con Escape. Se probaron movimiento normal y reducido, además del recorrido móvil, los filtros y los siete destinos públicos. Los tres arriendos publicados tienen cuatro ilustraciones de muestra en total. La comprobación con una fotografía subida por archivo se hizo en el entorno local aislado. [Galería de DEV](https://dev.asesoriainmobiliariajb.com/#portafolio)

**Mapa.** Edge abrió «Ver mapa de Colombia» en la ficha de Loft Norte Usaquén, cargó las teselas de OpenStreetMap y mostró el enlace para buscar la dirección en Google Maps. Los tres arriendos existentes carecen de coordenadas guardadas. El catálogo de compra respondió correctamente y devolvió cero publicaciones. La selección, guardado y retirada del pin en arriendo y venta tienen evidencia en las pruebas locales y de integración. [Ficha comprobada en DEV](https://dev.asesoriainmobiliariajb.com/inmuebles/loft-norte-usaquen)


## 25 de noviembre de 2026 · Escena persistente de Bogotá

La web incorpora en el layout raíz de App Router una ilustración original de los cerros orientales y Monserrate, las torres del centro y los tejados de ladrillo. Three.js compone las tres capas con shaders de iluminación cian, magenta y ámbar. GSAP controla la cámara por ruta y ScrollTrigger la profundidad al desplazarse. Motion introduce el lienzo. La versión con movimiento reducido utiliza el mismo panorama estático. La consulta al catálogo oficial de 21st aportó el patrón [Spotlight](https://21st.dev/@ibelick/components/spotlight).

El recorrido visual se comprobó en Edge con la compilación local y cuentas e inventario sintéticos. Se verificaron la conservación del lienzo, el acercamiento a la ficha, el historial, el color de una fachada al mover el cursor, las herramientas IA y los modos móvil, reducido y sin WebGL. El trabajo está en el checkout de desarrollo `jb-portada-dev/inmoviliaria`. La prueba se repite allí con `node scripts/skyline-edge.mjs` después de compilar la web. La promoción a DEV queda pendiente.

En la vista local de lectura, Edge abrió Casa Restrepo desde el catálogo público del equipo y conservó el mismo lienzo al entrar en la ficha. La comprobación utilizó el inventario existente de la API local.

## 25 de noviembre de 2026 · De los cerros a la calle

La portada, los catálogos y las fichas comparten una vista de Bogotá del tamaño de la ventana. En el fondo se reconocen los cerros orientales, la Torre Colpatria y BD Bacatá. La lectura lleva la cámara hacia una calle ilustrada, donde el teléfono, la dirección y los enlaces se muestran sobre tres paneles de vidrio oscuro. El campo de dirección del pie es opcional y se edita desde «Contenido del sitio» en la sección «Contacto, pie de página y política». El sitio emplea los datos publicados en cada entorno.

La implementación está en el checkout `jb-portada-dev/inmoviliaria`. Se emplearon los patrones gratuitos Spotlight y Liquid Glass Footer consultados en 21st, shaders propios y cuatro imágenes locales. Las referencias gráficas se interpretaron a partir del texto de JB. Edge abrió la portada local, llegó directamente al pie desde `/#contacto-jb` y conservó el mismo lienzo al abrir Casa Restrepo desde el catálogo. La entrega está disponible para prueba local.

## 26 de noviembre de 2026 · Atlas de inmuebles sobre Bogotá

La portada de prueba presenta los arriendos destacados como cristales en la escena de Bogotá. Los enlaces de cada inmueble siguen disponibles en el HTML. El buscador de arriendos queda en la parte superior. La tarjeta flotante trae el canon mensual, el área y las habitaciones del inventario publicado. La ficha mantiene su galería y su mapa.

El pin guardado tiene prioridad. Para inmuebles de Bogotá sin pin, el servidor busca por nombre el centro del sector catastral o de la localidad y muestra la precisión en la tarjeta. Los nombres sin coincidencia van a una fila de ubicación pendiente. El cálculo usa los polígonos públicos de Catastro en un índice local. En la vista local, Casa Restrepo, Loft Norte · Usaquén y Casa Bosque · Suba tienen referencia aproximada de sector. [Fuente de las zonas](https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/Mapa_Referencia/mapa_base_4686/MapServer)

El checkout de desarrollo conserva los criterios de activación de la portada en local y DEV. La dirección de prueba en este equipo es `http://127.0.0.1:3125/#portafolio`.

## 26 de noviembre de 2026 · Experiencia de Bogotá en toda la aplicación

El diseño vigente se aplica desde el layout raíz a las rutas públicas, las cuentas y la administración. El fondo de Bogotá conserva su identidad entre rutas. Los formularios, tablas y tarjetas comparten superficies translúcidas de alto contraste. Se mantiene una presentación estática para movimiento reducido o equipos sin WebGL2.

La portada presenta las fotos de los arriendos en un carrusel con teclado y gestos. El listado usa filas con miniatura, canon y características. La ficha permite abrir el mapa del inmueble. El paneo de la escena usa exclusivamente un pin guardado dentro de la vista de Bogotá. El buscador y la galería conservan sus recorridos.

En Administración → Ofertas, el equipo puede distinguir inmuebles Premium o Nuevo proyecto e introducir un canon mensual estimado. Arriendos muestra las oportunidades de venta con el rendimiento bruto calculable. Compra y venta y Vehículos y bienes separan los tipos de oferta. Se aplicaron las migraciones aditivas de coordenadas y promociones a PostgreSQL local. La muestra de este equipo contiene tres arriendos destacados, una oferta de bienes y cero inmuebles en venta.

Vista pública de lectura en este equipo: [portafolio](http://127.0.0.1:3125/#portafolio). El diseño de implementación y los recorridos están en [Arquitectura](ARQUITECTURA.md) y [Portada y catálogos](PORTADA_EDITORIAL_DEV.md) del checkout de desarrollo.

Se verificaron en Edge 158 los recorridos públicos y la visualización con perfiles de prueba aislados. El detalle de las comprobaciones y del ejemplo financiero está en el [SDD](SDD_UX_MOTION.md).

## 26 de noviembre de 2026 · Identidad visible de JB

El monograma, el horizonte y el rótulo se vectorizaron desde `Designer.png`. La lámina `Designer (1).png` suministró los iconos de servicios y valores. La cabecera pública y la administrativa comparten la firma horizontal dorada. El pie usa el original completo en blanco. El encabezado conserva tanto el monograma como las dos palabras en pantallas de 320 px. La versión azul y dorada para fondos claros, la firma blanca y los diez iconos se descargan desde la [lámina de identidad local](http://127.0.0.1:3125/brand/index.html).

Playfair Display y Montserrat se distribuyen desde el mismo origen. El azul noche y el dorado se aplican a los paneles de vidrio, el precio, los botones y la luz del puntero. La escena conserva también los acentos de marca con movimiento reducido. Los datos de contacto proceden de la configuración de JB.

## 26 de noviembre de 2026 · Mercados, portales y alianzas

La cabecera muestra las ubicaciones de interés de JB y las últimas cotizaciones de USD/COP, Brent, S&P 500, Grupo Cibest y Grupo Aval. «Mercados» abre la fuente, la hora en Bogotá y la variación frente al cierre anterior. El pie muestra hora y fecha de Londres, Nueva York, Beijing y Dubái. Las nuevas superficies usan Playfair Display, Montserrat, azul noche y dorado sobre la escena persistente de Bogotá. El movimiento se puede pausar y la vista respeta la preferencia de movimiento reducido.

En **Administración → Contenido del sitio**, la oficina puede hacer estos cambios y publicarlos sin recompilar la web.

| Sección | Qué controla |
| --- | --- |
| Imágenes y contenido de los portales | Foto, descripción accesible, saludo, presentación y botones de arrendatarios, propietarios y clientes. Los encabezados públicos de cada perfil están en «Catálogos, artículos y clientes». |
| Negocios y alianzas | Imagen, descripción accesible, título, invitación, texto del botón y destino. El enlace inicial abre Contacto con el asunto de alianzas. |
| Identidad y navegación | Nombre, marcas de cabecera y pie, etiquetas de navegación y acceso. |
| Indicadores económicos, Ubicaciones de interés y Relojes mundiales | Etiquetas y estados de la cinta, lista de ciudades editable por línea, nombres y zonas IANA de los relojes. Los valores de mercado provienen del proveedor. |
| Acceso, documentos y sugerencias | Presentación de ingreso y registro, buzón de sugerencias y textos de los formatos y documentos. |

Las fotos de arrendatarios y de reuniones inmobiliarias están incluidas desde el primer arranque. Una imagen seleccionada se puede revisar antes de publicar. Las fotos de inmuebles y bienes se siguen administrando en sus respectivas publicaciones. Las noticias, los formatos y los documentos asignados tienen sus editores propios.

**Pruebas en este equipo.** La [vista pública](http://127.0.0.1:3125/arrendatarios) usa el inventario local de lectura. El [editor de pruebas](http://127.0.0.1:3127/admin/contenido?seccion=portales) y su [portada](http://127.0.0.1:3127/) usan PostgreSQL y almacenamiento de imágenes independientes con perfiles de muestra. Los cambios del editor se consultan en el puerto 3127. Los accesos se guardan en el perfil local de Windows, fuera del repositorio. Los detalles de arquitectura y de verificación están en [Arquitectura](ARQUITECTURA.md) y [SDD UX y movimiento](SDD_UX_MOTION.md).

El editor de pruebas usa las cuentas de muestra que figuran en `%LOCALAPPDATA%\JB\editor-pruebas\Acceso local.txt`. En este equipo la configuración de Docker Compose y su archivo de entorno están en esa misma carpeta. Con Docker Desktop activo, `docker compose --env-file local.env -f compose.json up -d` desde allí pone en marcha la web y sus servicios de prueba. Las credenciales se consultan en el archivo local.

## Nube jurídica y accesos de prueba de DEV

La cabecera de escritorio y el menú móvil enlazan «Compra y vende» con `/comprar`. La nube «IA jurídica» abre por teclado o toque y devuelve el foco al cerrar. `/consulta-juridica` ofrece el acceso a ChatGPT con contexto público colombiano y, con la API habilitada, consulta dentro de JB para cuentas autenticadas. El proveedor recibe la pregunta y usa búsqueda sobre dominios oficiales. Se exige una respuesta terminada con citas y se muestran sus enlaces. Las consultas predefinidas se eligen por identificador. Las preguntas libres requieren autorización y una política publicada en el entorno. La configuración vive en el servidor.

El lanzamiento sigue el flujo de PR, validación, Sonar y despliegue de la revisión aprobada a DEV. El lote opcional de pruebas crea cuentas sintéticas independientes de administrador, cliente de servicios y propietario. El operador entrega sus contraseñas fuera del repositorio. El alta es transaccional y la repetición del lote comprueba las identidades existentes.

### Verificación del 26 de noviembre de 2026

En Edge se comprobó el acceso al editor con la cuenta administradora, a la cuenta de servicios con el perfil cliente y a Mis publicaciones con el perfil propietario. Se verificaron el enlace Compra y vende en escritorio y móvil, la nube jurídica, el regreso del foco, el reintento ante un fallo del proveedor y la protección de las rutas de administración. Los pines guardados se abren al entrar en las fichas de arriendo y venta. El análisis de dependencias informó siete alertas moderadas y una baja, con cero altas o críticas. La revisión pasó por [el PR 34](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/34).

**Resultado en DEV.** El 26 de noviembre se publicó la revisión `b24e3ca3b9bbb30e818bfa16eb4dc8a6e1dc77eb` con aprobación de Sonar para ese SHA. La ejecución verificó las imágenes, el almacenamiento y las tres altas. Edge comprobó el ingreso por contraseña, los permisos y el retorno del foco a la nube. Las contraseñas de prueba están fuera del repositorio. El secreto temporal de aprovisionamiento se retiró después de las altas. [Ejecución del lanzamiento](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45789355274)

El [arriendo junto al Virrey](https://dev.asesoriainmobiliariajb.com/inmuebles/prueba-jb-apartamento-en-arriendo-junto-al-virrey) y la [venta junto al Parque de los Novios](https://dev.asesoriainmobiliariajb.com/comprar/cmwxd931l000301d5pys66yts) tienen dos fotos ilustrativas y un punto de referencia público. En las dos fichas se comprobó que ambas fotografías cargan, Escape devuelve el foco al control de apertura y el marcador y las calles aparecen.

**Conexión de IA.** La nube ofrece el enlace a ChatGPT. Al cierre de la prueba el endpoint de estado de la API en DEV devolvió `available: false`. El proceso no recibió `OPENAI_API_KEY`. Queda pendiente comprobar una respuesta real dentro de JB tras vincular el secreto de ese entorno.

## Entrega inicial de la colaboración jurídica

El enlace de la colaboración abre un directorio de 23 servicios organizados por materia. El visitante puede acudir al equipo por un asunto de empresa, patrimonio, familia, viajes, derecho público o tecnología. Cada descripción conduce al contacto de JB con el servicio elegido. Administración → Contenido del sitio permite editar los textos por área, la presentación y las fotografías, y añadir o retirar perfiles de fundadores y socios. Los perfiles públicos se completan con datos reales de la firma.

Se consultaron los patrones de acordeón de shadcn/ui y de Origin UI en 21st. La implementación reutiliza la identidad, las superficies y la escena de Bogotá. El nombre del trámite REDAM y la descripción de la salida del país de menores se contrastaron con las fuentes colombianas. [Ley 2097 de 2021](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=166186) · [Código General del Proceso](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=48425) · [ICBF](https://www.icbf.gov.co/portafolio-de-servicios-icbf/permiso-de-salida-del-pais).

La revisión `15fc4db206a93e933d4006e498434230d4215209` se integró y pasó CI y Sonar. En local, Edge confirmó el envío con consentimiento a la bandeja de administración y la publicación y retirada de un perfil con fotografía. En DEV, dos intentos verificaron e importaron las imágenes, pero la migración agotó los 600 segundos en `ContainerCreating`. Los eventos de Kubernetes del primer pod registraron un fallo al descargar la imagen. El segundo intento activó la recuperación limitada a imágenes antiguas de la aplicación. La versión servida continúa siendo `b24e3ca3b9bbb30e818bfa16eb4dc8a6e1dc77eb` y `/pinlau` responde 404 en DEV. Falta el mensaje detallado del evento para identificar la causa del fallo. [PR 35](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/35) · [Segundo intento de despliegue](https://github.com/buitragopnicolas-prog/inmoviliaria/actions/runs/45803566399/job/139873406753).

## PINLAW y estabilidad de la vista móvil

La firma se llama **PINLAW Asesoría Jurídica**. El encabezado, Servicios y el contacto usan `/pinlaw`. El enlace anterior `/pinlau` redirige al directorio. Los 23 servicios, sus textos, los perfiles y los retratos conservan sus identificadores editoriales. El acceso de edición es `/admin/contenido?seccion=pinlaw`.

El video de 19 segundos muestra el catálogo en un teléfono, el pie de página, el paso a una ficha y la apertura y cierre de la galería. En pantallas táctiles, los cerros, la ciudad y los tejados se componen en capas CSS en el layout persistente. El contenido conserva su opacidad al navegar. Los navegadores compatibles desplazan ligeramente las capas con el scroll. La preferencia de movimiento reducido deja la composición estática.

La validación de DEV abarca la migración, la disponibilidad de la API y la web y la prueba pública de PINLAW. El proyecto sigue abierto. La política de datos y la conexión con el proveedor de IA mantienen sus estados documentados por entorno.

## Orquestación local de despliegues · 10 de diciembre de 2026

El operador inicia la validación o la promoción desde Jenkins LTS en su equipo. Un agente Windows solicita la ejecución del flujo de GitHub Actions para un SHA concreto y sigue el ID devuelto hasta conocer su resultado. Los ejecutores de GitHub conservan las pruebas y los controles del entorno. El controlador local escucha en loopback.

El flujo propuesto en GitHub mantiene CI en los pushes a main y exige una solicitud explícita para desplegar. La promoción comprueba que DEV y producción resuelven a servidores distintos. La primera publicación de JB en el VPS de producción sigue pendiente de preparar los accesos y la promoción entre entornos. [Operación de Jenkins](../ops/jenkins/README.md)


### Preparación de producción y decisión de privacidad del 10 de diciembre de 2026

JB decidió mantener local la política adaptada. La publicación de la aplicación y la prueba de conciliación con datos sintéticos en producción quedan pendientes de la adopción de una política y la aprobación del SHA. El dominio público muestra mantenimiento con HTTP 503. La web, el login y la API comercial permanecen cerrados.

Se emitió el certificado de Let's Encrypt para el dominio principal y `www` por TLS-ALPN-01 en TCP 443. Nginx conserva la IP de origen y dirige la validación del certificado a un puerto de loopback. `www` responde 301 al dominio principal. El servicio de renovación terminó correctamente y el temporizador de systemd quedó habilitado. La fecha de caducidad del certificado emitido es el 11 de marzo de 2027, 02:19 UTC. [Dominio de producción](https://asesoriainmobiliariajb.com/)

El nodo exclusivo de producción quedó `Ready`. PostgreSQL, MinIO y ClamAV están disponibles dentro del clúster. Los volúmenes usan la política `Retain` y las credenciales de infraestructura se separaron de las de la aplicación. La restauración de comprobación reprodujo la base inicial con cero tablas públicas y los 39 archivos de metadatos de MinIO. Este respaldo de infraestructura precede al respaldo obligatorio de una publicación. En la comprobación no había despliegues de la web o de la API ni un Ingress público de JB.

DEV local ejecutó la revisión `8803a96de090e7fe58e0d8a8f5001ad592c73662`. Se comprobaron seis rutas, el QR autorizado y cinco recorridos de reporte y conciliación de pagos. En Edge se probaron los filtros durante la carga, el mantenimiento del foco, Motion, movimiento reducido, las galerías, los pines y el acceso a PDF privados. Sonar aprobó la revisión con 92,4 % de cobertura de código nuevo y todas las condiciones evaluadas. [Preparación de la promoción desde Jenkins](https://github.com/buitragopnicolas-prog/inmoviliaria/pull/39)

Al terminar la preparación se retiró la llave SSH temporal del VPS. Una conexión nueva con esa llave fue rechazada y se eliminó la copia privada del equipo. El acceso de despliegue permanente y la aprobación de producción siguen pendientes de activación.
