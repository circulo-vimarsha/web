# Vimarsha España

Web de Vimarsha España (tradición *Sarvāmnāya*), con su comunidad local **Vimarsha Kula**.

Sitio estático publicado con GitHub Pages.

© 2026 Vimarsha España. Las fuentes originales conservan sus propios derechos.

## Curso privado (`/curso/`)

`curso/` guarda el curso «Introducción al Tantra Sarvāmnāya» **solo cifrado** (AES-256-GCM, clave PBKDF2 de la contraseña). `curso/index.html` pide la contraseña; `curso/sw.js` descifra en el navegador y sirve el curso en `/curso/c/`. Los ficheros de `curso/s/` se generan con `sellar.py` desde la fuente del curso, que no está en este repositorio.
