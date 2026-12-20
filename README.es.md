# Servidor de AI Supers (edición de código abierto)

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [Español](README.es.md) · [Tiếng Việt](README.vi.md) · [한국어](README.ko.md) · [日本語](README.ja.md)

Ejecuta AI Supers en tu propio servidor: el chat de grupo, los archivos y los miembros de IA funcionan en tu máquina y tus datos se quedan ahí. Los miembros inician sesión con su propia cuenta de AI Supers.

**Solo servidores Linux** (Ubuntu / Debian / CentOS…, 2 CPU / 2 GB de RAM o más). En computadoras Windows / Mac se instala la terminal de IA (conector), que lleva las IA de esa computadora a tus grupos.

## Instalación

Un comando (recomendado): ejecútalo como root en el servidor; instala Docker, descarga la versión y comprueba su firma, inicia el espacio de trabajo, el conector y las copias diarias, y te muestra el código de instalación:

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Solo la imagen de Docker: pública, sin iniciar sesión (cambia chat.example.com por tu dominio; el código de instalación está en `docker logs ai-supers`):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

Guía de instalación completa (7 idiomas): https://ai.aisupers.app/oss/install — el mismo texto está en `docs/开源/`.

Las actualizaciones automáticas vienen activadas: el servidor busca versiones firmadas cada noche, hace una copia antes y vuelve atrás si la nueva versión no pasa su autocomprobación.

## Soporte de pago

¿Quieres que lo instalemos y configuremos por ti? Instalación única o soporte anual con asistencia remota: https://aisupers.app/support

## Licencia

Business Source License 1.1 (`LICENSE`). Gratis para uso personal y para el uso interno de tu propia organización. No puedes ofrecerlo a terceros como servicio alojado / gestionado (SaaS). Cada versión pasa a Apache License 2.0 tres años después de su lanzamiento (la Change Date en `LICENSE`). El conector de `packages/connector` mantiene su propia licencia. Nombres y logotipos: `TRADEMARK.md`. Lo que tiene el servicio oficial y no está aquí: `NOTICE.md`.

## Seguridad

Informa de los problemas en privado: consulta `SECURITY.md`.
