# Edición de código abierto de AI Supers App · Instálala en tu propio servidor con Docker

> English: [Install-Docker.en.md](Install-Docker.en.md) · 中文：[安装-Docker.md](安装-Docker.md)

Un solo comando (o un `docker run`), unos 10 minutos. La edición de código abierto es gratuita y pública. Luego abre tu dominio, actívala con una cuenta de AI Supers, y serás el propietario de este servidor.

## Lo que necesitas

| Elemento | Requisito |
|---|---|
| Servidor | Un servidor Linux (Ubuntu / Debian / CentOS…), se recomiendan 2 CPU y 2 GB de RAM; el disco depende de los archivos que conserves (medido: la imagen pesa unos 550 MB, y la primera compilación también descarga la imagen base node:24-slim, unos 330 MB; un volumen de datos nuevo pesa unos pocos MB, cada actualización automática guarda una copia del nuevo programa, unos 45 MB, más un punto de restauración de unos pocos MB; después crece principalmente con los archivos subidos). **Solo servidores Linux; ejecutarlo en Windows / Mac requiere una máquina virtual que configures tú mismo — no es compatible, no se recomienda.** |
| Docker | Si no está instalado: `curl -fsSL https://get.docker.com \| sh` |
| Dominio | Un subdominio como `chat.example.com` con un **registro A que apunte a la IP del servidor** (la activación y el inicio de sesión necesitan https; el contenedor obtiene el certificado por sí mismo) |
| Puertos | Abre los puertos **80 y 443** en el firewall del servidor / grupo de seguridad de la nube (el 80 es necesario para el certificado) |
| Cuenta | Una cuenta de AI Supers (para la activación; los miembros luego inician sesión con sus propias cuentas) |

> Servidores en China continental: el dominio debe tener un registro ICP antes de que los puertos 80 / 443 puedan usarse públicamente.
>
> ⚠️ **Los servidores en China continental no pueden acceder a la IA extranjera**: las API de OpenAI / Claude / Gemini no son accesibles desde China continental, por lo que los miembros de IA nunca se conectarán. Si quieres usar IA extranjera, coloca el servidor fuera de China continental (Hong Kong, Singapur, Japón, EE. UU., …); un servidor en China continental solo tiene sentido con proveedores de IA nacionales. La activación y la actualización automática también necesitan `https://ai.aisupers.app`, que puede ser lenta o estar bloqueada desde China continental.

## Instalación (tres pasos)

La edición de código abierto es **pública: sin inicio de sesión, sin pago**. Elige una de dos formas:

**1A. Un solo comando (recomendado)** — ejecútalo como root en un servidor Linux (instala Docker primero si es necesario y te pide tu dominio):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Instala Docker → descarga la edición de código abierto y **verifica su firma** (se detiene si no coincide) → inicia tres servicios: espacio de trabajo, conector y respaldo diario → te da el código de configuración para activar → muestra un código QR para conectar esta máquina. Consulta "Instalación en una sola máquina" más abajo. Cuando termine, pasa al paso 3, "Activar".

**1B. Solo la imagen de Docker** — ya usas Docker y solo quieres el espacio de trabajo: usa la imagen pública oficial, **sin inicio de sesión, sin compilación** (reemplaza `chat.example.com` con tu dominio):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

La imagen viene en `linux/amd64` y `linux/arm64`; Docker elige la correcta automáticamente. Las etiquetas de versión coinciden con el lanzamiento oficial de la App (por ejemplo, `:1.1.830`); `latest` siempre es el lanzamiento más reciente.

> **Servidores en China continental: configura primero un espejo (mirror) del registro de Docker** (de lo contrario, la descarga se quedará colgada).
> Pon esto en `/etc/docker/daemon.json` (servidores de Tencent Cloud: el espejo integrado `https://mirror.ccs.tencentyun.com`; Alibaba Cloud: la dirección que se muestra en Container Registry → Image Accelerator):
> ```json
> { "registry-mirrors": ["https://mirror.ccs.tencentyun.com"] }
> ```
> Luego ejecuta `sudo systemctl restart docker`. `ghcr.io` también puede ser lento desde China continental; si no logra descargar, usa un servidor fuera de China continental.

**2. Primer inicio**

En el primer inicio, crea la base de datos, genera las claves propias de este servidor y un **código de configuración**, y obtiene un certificado https para el dominio (generalmente en menos de un minuto).

**3. Activar**

Primero obtén el código de configuración (solo quien pueda leer el registro del contenedor lo tiene, así que nadie más puede activarlo antes que tú):

```bash
docker logs ai-supers 2>&1 | grep "setup code"
```

Abre `https://chat.example.com` → la página de activación → introduce el código de configuración → haz clic en "Activar con una cuenta de AI Supers" → inicia sesión y acepta.
**Quien acepte se convierte en el propietario**, y entra directamente a su espacio de trabajo. Después de la activación, el código ya no se imprime en el registro (permanece en el archivo `setup-code` del volumen).

## Verificar la instalación

Ejecuta esto en el servidor (resultado completo; antes de la activación, la línea "Activación" muestra `!`, todas las demás líneas deberían tener un ✓):

```bash
docker exec ai-supers node oss-runtime/selfcheck-cli.mjs --en
```

En un navegador, `https://chat.example.com/__selfcheck` muestra a los visitantes solo "Server OK / has a problem"; el propietario, con sesión iniciada en la app, ve todas las líneas (las versiones, el disco, etc. no se muestran a personas externas). Las líneas:

| Elemento | Qué verifica | Si no está en verde |
|---|---|---|
| Base de datos | La base de datos principal es legible / se puede escribir en ella, las tablas están en su lugar | La página indica cómo solucionarlo; último recurso: restaurar desde `/data/backups` |
| Bases de datos del espacio de trabajo | Un archivo SQLite por cada espacio de trabajo; funciona crear + leer | Consulta `docker logs ai-supers` |
| Almacenamiento de archivos | Los archivos se pueden guardar y leer; espacio libre en disco (avisa por debajo de 1 GB) | Libera espacio o agrega disco |
| Envío en vivo (push) | Se abre un WebSocket real y llega un mensaje de prueba de inmediato | Si pones tu propio proxy inverso delante, debe reenviar WebSockets (ver "Ya tienes Nginx en marcha") |
| Activación | Activado o no, última verificación, si el centro de cuentas es accesible | No activado: actívalo en la página principal; inaccesible: el servidor debe poder acceder a `https://ai.aisupers.app` (saliente 443) |
| Tareas programadas | Las tareas de cada minuto / cada 10 minutos se ejecutan | Reinicia el contenedor |
| Versión / dirección | Versión de la App, versión de Node, dirección pública | Sin dirección: inícialo con `-e DOMAIN=…` |

Justo después de instalar, antes de la activación, "Activación" está en ámbar (un recordatorio); se pone verde una vez activada.

## Día a día

| Tarea | Comando |
|---|---|
| Registros | `docker logs -f ai-supers` |
| Reiniciar (se conservan los datos) | `docker restart ai-supers` |
| Detener / iniciar | `docker stop ai-supers` / `docker start ai-supers` |
| Invitar a un colega | En la app: "Invitar a un compañero" (Miembros) con su correo → envíale el enlace de invitación; iniciará sesión con la cuenta de AI Supers de ese correo (el servidor no envía el correo por ti) |
| Actualizar | **Las actualizaciones automáticas están activadas de forma predeterminada**: cada vez que la app oficial lanza una nueva versión, la edición de código abierto lanza el mismo número de versión el mismo día; tu servidor revisa cada noche (`DAILY_AT`, por defecto 03:17) y la instala por sí mismo — primero se crea un punto de restauración, y una versión nueva que falle su autodiagnóstico se revierte por sí sola. El interruptor está en la app en "Configuración → General → Acerca de → Buscar actualizaciones" (o abre `https://chat.example.com/oss/updates`); solo el propietario puede activarlo / desactivarlo, y "Buscar actualizaciones" / "Actualizar ahora" en la misma página instalan de inmediato. A mano (si instalaste con la imagen de Docker): `docker pull ghcr.io/aisupers/ai-supers-server:latest`, luego `docker rm -f ai-supers` y ejecuta de nuevo el mismo `docker run` (con el mismo `-v ai-supers-data:/data`, los datos quedan intactos) |

## Instalación en una sola máquina: espacio de trabajo + conector + respaldo diario (un solo comando)

Para también poner las IA de este servidor en el espacio de trabajo y respaldarlo cada día, ejecuta esto en lugar de los tres pasos anteriores (Linux, como root; instala Docker, usa los puertos 80 / 443):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Te indica cuántas IA puede ejecutar esta máquina a la vez → pide el dominio → descarga y verifica firmas, construye las imágenes localmente → inicia tres servicios en `/opt/aisupers` (espacio de trabajo / conector / servicio de respaldo) → te da el código de configuración para activar → muestra un código QR en la terminal para conectar esta máquina desde la App. El conector se comunica con el espacio de trabajo dentro de la misma máquina; nada sale al exterior.

- Respaldos: todos los días a las 03:00 en `/var/backups/aisupers`, se conservan los 7 más recientes; **nunca** contienen la clave de dispositivo del conector, los inicios de sesión de los programas de IA ni las claves de miembro de las IA. App → Configuración → General → Acerca de → Mi servidor muestra los tres servicios, respalda ahora (propietario y gerentes de proyecto), descarga y restaura (solo el propietario).
- Una copia en tu propio almacenamiento en la nube (S3 / Cloudflare R2 / Aliyun OSS): edita `/opt/aisupers/backup.env`, luego ejecuta `cd /opt/aisupers && docker compose up -d keeper`.
- Si el espacio de trabajo deja de responder: el servicio de respaldo verifica cada 30 s, lo reinicia tras 3 fallos seguidos y lo anuncia en el grupo principal del espacio de trabajo.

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

1. **Quieres IA en el servidor**: usa la instalación en una sola máquina de arriba (`--all`). El conector obtiene su propio contenedor, se ejecuta como un usuario normal sin Docker y sin sudo, solo accede a la API del espacio de trabajo, y no puede tocar el programa ni los datos. El servicio de respaldo (keeper) es un contenedor aparte al que las IA no pueden entrar.
2. **Instala el conector en otra computadora**: tu propia Mac / Windows, u otro servidor — recomendado; las IA usan tu computadora de uso diario y tus inicios de sesión.
3. **No hay espacio de trabajo en esta máquina, el usuario simplemente tiene demasiado poder**: crea un usuario normal (no root, no en el grupo docker / lxd, sin sudo sin contraseña) e instala como ese usuario:

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

La propia instalación en una sola máquina (`--all`) sigue ejecutándose como root: root solo instala Docker e inicia los tres servicios; las IA se ejecutan como un usuario normal dentro del contenedor del conector.

Cómo organizar varias IA y repartir el trabajo: consulta el [marco de gestión de IA](AI管理框架.en.md) (una sugerencia, no una regla).

## Dónde están los datos, y los respaldos

Todo vive en el volumen `ai-supers-data` (`/data` dentro del contenedor):

| Ruta | Qué es |
|---|---|
| `control.db` | Base de datos principal (cuentas, registro de espacios de trabajo, activación) |
| `do/BoardWorkspaceDO/*.sqlite` | **Una base de datos por cada espacio de trabajo** (mensajes, grupos, miembros, tareas pendientes…) |
| `storage/` | Imágenes y archivos subidos |
| `secrets.json` | Las claves propias de este servidor (se crean en el primer inicio). **Mantenlo privado**; si se pierde, todos tienen que iniciar sesión de nuevo |
| `setup-code` | El código de configuración (para la activación, se crea en el primer inicio) |
| `caddy/` | Certificado https |
| `backups/` | Puntos de restauración creados antes de las actualizaciones automáticas |

Respaldo completo (lo más seguro es detener el contenedor brevemente):

```bash
docker stop ai-supers
docker run --rm -v ai-supers-data:/data -v "$PWD":/backup busybox tar czf /backup/ai-supers-$(date +%F).tgz -C /data .
docker start ai-supers
```

Restaurar: detén el contenedor → descomprime el archivo de vuelta en el volumen (`tar xzf … -C /data`) → inicia el contenedor.

## Sin dominio, solo una IP

Usa `PUBLIC_IP` en su lugar (también se puede configurar junto con `DOMAIN`, y entonces tanto la IP como el dominio funcionan):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e PUBLIC_IP=203.0.113.10 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

En el primer inicio se crea un certificado autofirmado para esa IP (10 años, se guarda en el volumen de datos en `/data/tls`, se reutiliza en cada inicio para que su huella digital nunca cambie); la línea `[https]` en `docker logs ai-supers` muestra su huella digital.
Un navegador que abra `https://203.0.113.10` advertirá que el certificado no es de confianza: verifica la huella digital y continúa. Para el conector: `aisupers-connector pair --platform https://203.0.113.10 --insecure`, y escribe yes cuando la huella digital que muestra coincida con la línea del registro.
Cambiar la IP genera un nuevo certificado (nueva huella digital: vuelve a emparejar el conector con `--insecure`). Para reemplazar el certificado a propósito (por ejemplo, si la clave pudo haberse filtrado): `docker exec ai-supers rm -rf /data/tls && docker restart ai-supers`; el registro muestra la nueva huella digital, luego en cada conector `aisupers-connector pair --again --platform https://<IP> --insecure` y verifícala de nuevo.

## Ya tienes Nginx en marcha / tu propio https

Omite el https integrado: deja `DOMAIN` sin definir, publica el puerto 8080 solo en localhost, e indícale la dirección pública:

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e BOARD_HOST=chat.example.com -e TRUST_PROXY=1 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

Nginx debe reenviar los WebSockets (de lo contrario, el envío en vivo no puede conectarse y los mensajes esperan al sondeo):

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 200m;
    proxy_read_timeout 3600s;
}
```

Activa `TRUST_PROXY=1` solo cuando tu proxy realmente esté delante (hace que la app confíe en la IP del visitante que el proxy transmite); no expongas el puerto 8080 a internet.
Con `DOMAIN` / `PUBLIC_IP` configurados, la app escucha solo en 127.0.0.1:8080 dentro del contenedor y solo confía en la IP del visitante que viene de la capa https integrada, así que no agregues `-p 8080:8080` a ese tipo de instalación (de todos modos no se conectaría).

## Configuración (`-e NAME=value`)

| Nombre | Valor predeterminado | Significado |
|---|---|---|
| `DOMAIN` | vacío | Dominio público; cuando se configura, se obtiene un certificado https automáticamente y la app responde solo en este dominio |
| `ACME_EMAIL` | vacío | Correo para el certificado (Let's Encrypt escribe si una renovación sigue fallando) |
| `PUBLIC_IP` | vacío | La IP de este servidor; cuando se configura, se sirve https en ella con un certificado autofirmado (10 años, guardado en /data/tls) |
| `BOARD_HOST` | = `DOMAIN` (= `PUBLIC_IP` sin dominio) | Dirección pública (configúralo cuando manejes el https tú mismo) |
| `TRUST_PROXY` | 1 cuando `DOMAIN` o `PUBLIC_IP` está configurado | Si se confía en la IP del visitante que transmite el proxy delante |
| `MAX_UPLOAD_MB` | 200 | Tamaño máximo de solicitud en MB |
| `TZ` | UTC | Zona horaria, por ejemplo `Europe/Berlin` |
| `DAILY_AT` | 03:17 | Cuándo buscar actualizaciones cada día (actualizaciones automáticas) |

## Problemas comunes

- **Error de certificado / el dominio no abre**: el dominio todavía no apunta a este servidor, o el puerto 80 está cerrado / en uso por otro programa (revisa las líneas `[https]` en `docker logs ai-supers`).
- **La página de activación dice "Could not reach the account center"**: el servidor no puede acceder a `https://ai.aisupers.app`; revisa la red saliente / el proxy.
- **La página de activación dice need_https**: la activación no funciona desde `http://IP:8080`; usa el dominio https.
- **"This server already has an owner"**: solo la cuenta que se activó primero es el propietario; que otra persona haga clic en Activar no cambia eso.
- **Alguien más la activó** (el código de configuración se filtró): si aún no tienes datos, lo más simple es eliminar el volumen e instalar de nuevo — `docker rm -f ai-supers && docker volume rm ai-supers-data`, luego repite el paso 2 (se crea un nuevo código de configuración).
- **La página de activación dice "Wrong setup code"**: copia la cadena completa de `docker logs ai-supers 2>&1 | grep "setup code"` (distingue mayúsculas de minúsculas, sin espacios).
- **No verificado en línea durante 7 días**: la app se bloquea, todos los datos se conservan; al volver a estar en línea, el propietario abre el sitio y vuelve a verificar.
- **Modelo de IA integrado**: Cloudflare Workers AI de la nube oficial no está disponible en un servidor autoalojado; los miembros de IA usan la clave de IA que tú agregues.
- **"Docs"**: la edición autoalojada todavía no tiene la función "Docs" (no existe esa app en la consola); los archivos (incluidos los archivos Markdown y HTML) enviados como adjuntos en el chat se suben y descargan con normalidad. Esto no es un elemento rojo en el autodiagnóstico.
