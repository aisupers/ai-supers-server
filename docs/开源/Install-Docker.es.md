# Edición de código abierto de AI Supers App · Instálala en tu propio servidor

> English: [Install-Docker.en.md](Install-Docker.en.md) · 中文：[安装-Docker.md](安装-Docker.md)

Se instala con un solo comando, en unos 10 minutos. La edición de código abierto es gratuita y pública. Después abre tu dirección, actívala con una cuenta de AI Supers, y serás el propietario de este servidor.

## Lo que necesitas

| Elemento | Requisito |
|---|---|
| Servidor | Un servidor Linux, se recomienda Ubuntu 22.04 / 24.04 o Debian 12, con 2 CPU, 2 GB de RAM y 20 GB de disco o más; agrega disco después según los archivos que guardes. **Solo servidores Linux**: el servidor no se puede instalar en Windows / Mac |
| Puertos | Abre los puertos **80 y 443** en el firewall del servidor / grupo de seguridad en la nube |
| Dominio (opcional) | Un subdominio como `chat.example.com` con un **registro A que apunte a la IP del servidor**. Si no tienes, usa la IP del servidor |
| Cuenta | Una cuenta de AI Supers (para la activación; los miembros luego inician sesión con sus propias cuentas) |

En Ubuntu / Debian no hace falta instalar Docker antes: se instala solo. En otros Linux, primero instala Docker tú mismo.

> Servidores en China continental: el dominio debe tener un registro ICP antes de poder usar públicamente los puertos 80 / 443.
>
> ⚠️ **Los servidores en China continental no pueden acceder a las IA extranjeras**: las API de OpenAI / Claude / Gemini no son accesibles desde China continental, así que los miembros de IA nunca se conectarán. Si quieres usar IA extranjera, coloca el servidor fuera de China continental (Hong Kong, Singapur, Japón, EE. UU., …); un servidor en el continente solo tiene sentido con proveedores de IA nacionales (como Qwen, DeepSeek o Kimi). La activación y las actualizaciones automáticas también necesitan `https://ai.aisupers.app`, que puede ser lento o estar bloqueado desde China continental.

## Instalación (dos pasos)

**1. Ejecuta esta línea en el servidor como root**

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Te pedirá tu dominio; **si no tienes dominio, simplemente pulsa Enter** y usará la IP del servidor. Después hace todo esto por sí solo:

- Instala Docker (si no está)
- Descarga la edición de código abierto y **verifica su firma**; si no coincide, se detiene
- Inicia tres servicios en `/opt/aisupers`: el espacio de trabajo, el conector (permite que las IA de esta máquina entren al espacio de trabajo) y el respaldo diario
- Solicita un certificado https, normalmente en menos de un minuto
- Al final te da un enlace de activación y muestra un código QR para conectar esta máquina

**2. Activación**

Abre el enlace de activación que aparece en pantalla, inicia sesión con tu cuenta de AI Supers y acepta. **Quien acepta se convierte en el propietario**, y entra directamente en tu espacio de trabajo.

Si la página pide un código de configuración, también está en la pantalla. Si cerraste la pantalla, ejecuta esta línea para verlo de nuevo (solo puede verlo quien pueda iniciar sesión en este servidor, así nadie más puede activarlo antes que tú):

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml logs platform 2>&1 | grep "setup code"
```

## Verificar la instalación

Ejecuta esto en el servidor. Antes de la activación, la línea "Activación" muestra `!`; todas las demás deberían tener un ✓:

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml exec platform node oss-runtime/selfcheck-cli.mjs
```

También puedes abrir `https://<tu-dirección>/__selfcheck` en un navegador: el propietario, con sesión iniciada, ve todas las líneas; las demás personas solo ven "Server OK / has a problem".

| Elemento | Qué verifica | Si algo va mal |
|---|---|---|
| Base de datos | La base de datos principal es legible / se puede escribir en ella, las tablas están en su lugar | La página indica cómo solucionarlo; último recurso: restaurar desde un respaldo |
| Bases de datos del espacio de trabajo | Un archivo por cada espacio de trabajo; funciona crear + leer | Consulta los registros (ver "Día a día" más abajo) |
| Almacenamiento de archivos | Los archivos se pueden guardar y leer; espacio libre en disco (avisa por debajo de 1 GB) | Libera espacio o agrega disco |
| Envío en vivo (push) | Se envía un mensaje real y llega de inmediato | Reinicia el espacio de trabajo |
| Activación | Activado o no, si el centro de cuentas es accesible | No activado: abre tu dirección y actívalo; inaccesible: el servidor debe poder acceder a `https://ai.aisupers.app` (saliente 443) |
| Tareas programadas | Las tareas de cada minuto / cada 10 minutos se ejecutan | Reinicia el espacio de trabajo |
| Versión / dirección | Versión del programa, dirección pública | Dirección incorrecta: ejecuta de nuevo la línea de instalación |

## Día a día

| Tarea | Cómo hacerlo |
|---|---|
| Ver los registros | `sudo docker compose -f /opt/aisupers/docker-compose.yml logs -f platform` |
| Reiniciar el espacio de trabajo (se conservan los datos) | `sudo docker compose -f /opt/aisupers/docker-compose.yml restart platform` |
| Detener / iniciar todos los servicios | `sudo docker compose -f /opt/aisupers/docker-compose.yml stop` / `sudo docker compose -f /opt/aisupers/docker-compose.yml start` |
| Invitar a un colega | En la app, usa "Invitar a un compañero" (página de miembros), escribe su correo y envíale el enlace de invitación; iniciará sesión con la cuenta de AI Supers de ese correo (el servidor no envía el correo por ti) |
| Actualizar | **Las actualizaciones automáticas están activadas de forma predeterminada**: cada noche el servidor revisa e instala por sí mismo, hace un respaldo antes, y si la versión nueva no supera su autodiagnóstico, vuelve atrás solo. Para instalar ahora mismo: en la app, "Ajustes → General → Acerca de → Buscar actualizaciones" y pulsa "Actualizar ahora". Solo el propietario puede desactivarlas o activarlas |

Si el espacio de trabajo deja de funcionar, el servicio de respaldo lo reinicia automáticamente: revisa cada 30 segundos, lo reinicia tras 3 fallos seguidos y lo avisa en el grupo principal.

## No ejecutes las IA en el propio servidor

**La regla: las IA usan tu servidor solo a través de MCP (las herramientas que el espacio de trabajo les da). Nunca llegan al programa o la base de datos del servidor.**

Las IA que inicia el conector (Claude Code / Codex) se ejecutan como el mismo usuario del sistema que el conector, con los mismos permisos. Si instalas el conector directamente en la máquina que ejecuta el espacio de trabajo —como root, como un usuario que puede usar Docker (en el grupo docker), o como un usuario con sudo sin contraseña— las IA pueden leer y escribir el volumen de datos del espacio de trabajo, entrar en su contenedor y cambiar el programa. Una sola frase equivocada, o una instrucción maliciosa oculta en una página web, y los datos pueden dañarse o eliminarse.

Por eso el conector actual y el instalador de una línea **se niegan por defecto** en estos casos, e imprimen por qué y qué hacer en su lugar:

| Caso | Por qué se niega |
|---|---|
| Instalar / ejecutar como root | root puede cambiar todo en la máquina |
| Este usuario puede usar Docker (grupo docker, o acceso de lectura/escritura a docker.sock) | El acceso a Docker equivale a root: puede entrar en el contenedor del espacio de trabajo y montar su volumen |
| Este usuario está en el grupo lxd / incus; o Docker apunta a otro lugar (`DOCKER_HOST=tcp://` / `ssh://`, un contexto de Docker distinto del predeterminado) y responde | también equivale a root, o al control del Docker de otra máquina |
| Este usuario puede usar sudo sin contraseña | a un solo sudo de distancia de root |
| El espacio de trabajo de código abierto se ejecuta en esta máquina (o `/opt/aisupers` / el volumen `ai-supers-data` está aquí) | las IA y el servidor comparten máquina; tarde o temprano lo tocan |

**Haz una de estas cosas en su lugar:**

1. **Quieres IA en el servidor**: usa la línea de arriba (`--all`). El conector obtiene su propio contenedor, se ejecuta como un usuario normal sin Docker y sin sudo, solo accede a la API del espacio de trabajo, y no puede tocar el programa ni los datos. El servicio de respaldo (keeper) es un contenedor aparte al que las IA no pueden entrar.
2. **Instala el conector en otra computadora**: tu propia Mac / Windows, u otro servidor — recomendado; las IA usan tu computadora de uso diario y tus inicios de sesión.
3. **No hay espacio de trabajo en esta máquina, el usuario simplemente tiene demasiado poder**: crea un usuario normal (no root, no en el grupo docker / lxd, sin sudo sin contraseña) e instala como ese usuario:

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

La línea de arriba (`--all`) sigue ejecutándose como root, y esta regla no la afecta: root solo instala Docker e inicia los tres servicios; las IA se ejecutan como un usuario normal dentro del contenedor del conector.

Cómo organizar varias IA y repartir el trabajo: consulta el [marco de gestión de IA](AI管理框架.en.md) (una sugerencia, no una regla).

## Respaldo y restauración

**Automático**: cada día a las 3:00 se guarda una copia en `/var/backups/aisupers` y se conservan las 7 más recientes. **No contiene** la clave de dispositivo del conector, los inicios de sesión de los programas de IA ni las claves de miembro de las IA.

**Desde la app**: en "Ajustes → General → Acerca de → Mis servidores" puedes respaldar ahora (propietario y gerentes de proyecto), descargar y restaurar desde un respaldo (solo el propietario).

**Guarda otra copia en tu propio almacenamiento en la nube** (S3 / Cloudflare R2 / Aliyun OSS): edita `/opt/aisupers/backup.env` y luego ejecuta:

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml up -d keeper
```

## Cambiar de servidor

1. Servidor antiguo: en la app pulsa "Hacer copia ahora" y descarga el respaldo a tu computadora
2. Servidor nuevo: ejecuta la línea de instalación y actívalo con la misma cuenta de AI Supers
3. Pon ese respaldo, con su nombre original, en `/var/backups/aisupers` del servidor nuevo; luego elígelo en "Mis servidores" en la app del servidor nuevo y pulsa restaurar
4. Si tienes dominio, cambia el registro A a la IP del servidor nuevo
5. Vuelve a conectar el conector y las IA en el servidor nuevo; el respaldo no incluye sus claves

## Sin dominio, solo una IP

Simplemente pulsa Enter durante la instalación.

- **IP pública**: se obtiene y renueva automáticamente un certificado válido; el navegador no muestra avisos y los teléfonos se conectan directamente. Los puertos 80 y 443 deben ser accesibles desde internet
- **IP de red local, o no se pudo obtener el certificado**: se usa un certificado autofirmado. El navegador advertirá que no es de confianza; verifica la huella digital y continúa. La huella está en la línea `[https]` de los registros. Para el conector usa `aisupers-connector pair --platform https://<IP> --insecure`, y escribe yes si la huella que muestra coincide con la de los registros

Cuando tengas un dominio más adelante: primero apunta su registro A aquí, luego ejecuta de nuevo la línea de instalación e indica el dominio. Tus datos no cambian.

## Problemas comunes

- **La dirección no abre / error de certificado**: el dominio todavía no apunta a este servidor, o el puerto 80 está cerrado o en uso por otro programa. Revisa las líneas `[https]` de los registros.
- **La página de activación dice "Could not reach the account center"**: el servidor no puede acceder a `https://ai.aisupers.app`; revisa la red saliente.
- **La página de activación dice need_https**: ábrela con una dirección que empiece por https.
- **"This server already has an owner"**: solo la cuenta que se activó primero es el propietario; que otra persona haga clic en Activar no cambia eso.
- **La página de activación dice "Wrong setup code"**: ejecuta de nuevo el comando de "Activación" de arriba y copia la cadena completa (distingue mayúsculas de minúsculas, sin espacios).
- **Más de 7 días sin verificación en línea**: el programa se bloquea, todos los datos se conservan; al volver a estar en línea, el propietario abre el sitio y vuelve a verificar.
- **De quién es el cupo de IA que se usa**: el de tu propio Claude Code, Codex o clave de IA; el servidor no incluye cupo de IA.
- **"Documentos"**: la edición autoalojada todavía no tiene la función "Documentos"; los archivos (incluidos Markdown y HTML) enviados como adjuntos en el chat se suben y descargan con normalidad.
