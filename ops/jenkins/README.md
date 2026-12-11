# Jenkins local de JB

Jenkins LTS escucha en [127.0.0.1:8181](http://127.0.0.1:8181/). El controlador tiene cero ejecutores. Un agente Windows con un ejecutor se conecta por WebSocket en loopback. Los dos trabajos administrados por `jobs.groovy` ejecutan una copia local de los scripts. Los PR se prueban en máquinas de GitHub.

## Instalación en Windows

Con Java 21 o 25, Git y acceso al repositorio en el Administrador de credenciales de Windows, ejecutar desde el repositorio:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\ops\jenkins\install.ps1
```

El instalador comprueba el SHA-256 del WAR oficial y guarda los datos en `%LOCALAPPDATA%\JB\jenkins`. El usuario es `jb-admin`. Su clave inicial queda en `admin-password.txt`, accesible para el operador y SYSTEM. Puede cambiarse desde el perfil de Jenkins. El acceso directo **JB Jenkins local** arranca el controlador y el agente al iniciar la sesión de Windows. La cuenta del agente es la del operador. Conceder administración de Jenkins implica confiar en esa persona para ejecutar procesos con esa cuenta.

Para probar esta propuesta antes de integrarla en main, usar `-CheckRef codex/jenkins-local`. Después de la integración, ejecutar el instalador con el valor predeterminado y reiniciar el supervisor en la siguiente sesión de Windows. La copia de scripts se actualiza al ejecutar el instalador. Los cambios en los trabajos se aplican al volver a arrancar el controlador. Los registros se conservan en el directorio local.

## Trabajos

- **JB-Verificar** dispara el modo `check` de GitHub Actions, que ejecuta pruebas de la integración en un runner de GitHub. Jenkins muestra la URL e inspecciona el resultado de ese ID de ejecución.
- **JB-Desplegar** recibe `DESTINO` (`dev` o `prod`) y el SHA completo de main. Comprueba el destino, despacha el flujo existente sobre main y espera su conclusión. Si expira la espera o se interrumpe la conexión al despachar, revisar Actions antes de repetir la solicitud. Detener Jenkins durante la espera deja la ejecución remota bajo control de GitHub Actions.

La conexión sale desde el equipo hacia la API de GitHub. Git Credential Manager entrega la credencial al proceso del trabajo. Las claves SSH de despliegue permanecen en los entornos de GitHub. GitHub aplica las pruebas, Sonar, las protecciones del entorno y, para producción, los controles de respaldo y E2E del proyecto.

Al integrar el cambio, los pushes a main ejecutan CI. La promoción de entornos requiere una solicitud explícita. Configurar las variables de repositorio `JB_DEV_VPS_HOST` y `JB_PROD_VPS_HOST` con destinos distintos y registrar las claves públicas verificadas de cada destino en `.github/known_hosts`. Las promociones dependen además del acceso de red del ejecutor y de las credenciales de cada entorno. El VPS dedicado a producción queda reservado para ese entorno.

[Configuración del flujo](../../.github/workflows/pipeline.yml) · [Comprobaciones de Jenkins](../../.github/workflows/jenkins-check.yml) · [Distribución oficial de Jenkins](https://www.jenkins.io/download/)

## DEV en el equipo del operador

El modo local se selecciona al instalar `%LOCALAPPDATA%\JB\jenkins\local-promotion.json`. El archivo privado identifica la plantilla de Compose (`template`), el archivo de entorno del proyecto `jb-dev-local` (`devEnv`), el entorno de Sonar local (`sonarEnv`), los archivos aprobados de pagos y QR (`payments`, `qr`), la llave de firma de Jenkins (`signingKey`), el VPS de producción (`host`), su archivo de huellas (`knownHosts`) y la llave de despliegue con comando forzado (`deployKey`). Estas rutas pertenecen al operador. La plantilla debe tener datos de prueba en `inmobiliaria_ci`, un administrador y un cliente sintéticos. Sus servicios escuchan en loopback. Los puertos de web, API y PostgreSQL son 3147, 4147 y 5547.

Con destino `dev`, Jenkins construye la revisión actual de main en un directorio separado, aplica las migraciones locales y verifica la web y la API en ejecución. El análisis Sonar usa la cobertura de CI del mismo SHA. Jenkins prueba los cinco recorridos de pago y compara los bytes del QR con el archivo autorizado. Conserva el paquete para el VPS en el equipo del operador. La etiqueta Git firmada contiene el SHA y las huellas del paquete y de la configuración. Su validez es de 24 horas. La clave pública de verificación debe coincidir en la variable de GitHub `JB_DEV_SIGNER` y en `/etc/asesoria-inmobiliaria/dev-signer.pub` del VPS.

Con destino `prod`, Jenkins dispara el flujo protegido `prod-local`. GitHub ejecuta CI y espera la decisión humana del entorno `production`. Solo entonces Jenkins transmite el paquete desde la IP autorizada. El VPS verifica la firma, la aprobación de GitHub para esa ejecución, el archivo de aprobación del SHA, los datos de pago y la política de privacidad publicada. Las pruebas sintéticas en producción habilitan el comprobante público de esa ejecución después de verificar su limpieza. La primera publicación vuelve a mantenimiento si falla el recorrido. [Verificación de GitHub](github-approval.mjs) · [Entrada restringida al VPS](../../scripts/local-production-entry.sh)

La instalación protegida guarda los verificadores `dev-proof.mjs` y `github-approval.mjs` en `/opt/asesoria-inmobiliaria/guards`, con propietario root. La llave de despliegue debe ejecutar exclusivamente la copia instalada de `local-production-entry.sh`. La aprobación de privacidad se registra en `/etc/asesoria-inmobiliaria/approved-policy-sha256` con la versión que la aplicación calcula sobre su enlace y texto publicados. Para una instalación vacía, el operador aplica el esquema con el migrador y registra el contenido aprobado antes de abrir las rutas. El proceso de publicación conserva el respaldo previo y la prueba de restauración de PostgreSQL y MinIO. El archivo `/var/www/jb-release/routes-enabled` controla la salida del mantenimiento y el recurso público `/.well-known/jb-release` sirve `/var/www/jb-release/completed.json`.
