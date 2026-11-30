# Referencia de baile — mejora de resolución en dos tandas

## Estado del render

Se procesó el vídeo fuente `tiktok-video-1080p.mp4` conservando la geometría original del personaje y la secuencia de poses. No se redibujó ni se reconstruyó la persona con IA.

- Fuente: 1080×1920, 30 FPS, 422 fotogramas, 14,066667 s.
- Salida: 1440×2560 (9:16), 30 FPS, 422 fotogramas, 14,066667 s.
- División: tanda 1 = frames 0–210 (211); tanda 2 = frames 211–421 (211).
- Tratamiento: escalado bicúbico y enfoque espacial moderado; sin deformación geométrica, interpolación temporal ni cambio de cadencia.
- Audio: se conserva la pista de audio original en el vídeo final.

El escalado aumenta la resolución de salida, pero no inventa detalle que no exista en el vídeo fuente. La mejora es conservadora para evitar halos y cambios de silueta.

## Artefactos producidos

| Archivo | Fotogramas | SHA-256 |
|---|---:|---|
| `part-01-frames-000-210.mp4` | 211 | `ca47dac0ef31e0b7a51667c40336026e57aa7d32e903c5dd8c3b2dcd9ea18f89` |
| `part-02-frames-211-421.mp4` | 211 | `c8e1c0f39a64e245f55e682da47d16033bd1fb27ca2d7dac95cede981337df73` |
| `final-1440x2560-30fps-audio.mp4` | 422 | `509d47512044dcccf42f0e3912f541302bdbb8a2ec07d1a54f9b4bfc335b1075` |

El vídeo final fue decodificado y contado con ffprobe: 422/422 fotogramas, 1440×2560, 30 FPS y 14,066667 s. Se inspeccionó una hoja de contacto del vídeo unido. La unión conserva el orden temporal 0–421.

## Reunión reproducible

`scripts/join-reference-dance-batches.mjs` une ambas tandas sin volver a codificar el vídeo y muxea el audio original. Antes de producir el resultado comprueba que cada tanda tenga exactamente 211 fotogramas, 1440×2560 y 30 FPS; al terminar valida 422 fotogramas.

Uso:

```bash
node scripts/join-reference-dance-batches.mjs \
  part-01-frames-000-210.mp4 \
  part-02-frames-211-421.mp4 \
  tiktok-video-1080p.mp4 \
  final-1440x2560-30fps-audio.mp4
```

## Alcance de persistencia

Este commit registra la especificación y el procedimiento reproducible. Los MP4 se generaron y validaron en el entorno de trabajo; todavía no se han incorporado como blobs binarios a GitHub ni importado como proyecto nativo de PixelForge. La persistencia de CodeLab se resolverá después, como indicó el usuario.

## Segunda pasada — nitidez conservadora por fotograma

Se realizó una segunda versión directamente desde el MP4 original, no desde el primer render, para evitar acumular artefactos de compresión. El usuario autorizó explícitamente trabajar con fotogramas reales del vídeo y mejorar nitidez/resolución.

- Método: extracción por índice de fotograma; tanda 1 = 0–210 y tanda 2 = 211–421.
- Reescalado: Lanczos a 1440×2560.
- Enfoque: unsharp espacial moderado (0,28); sin IA generativa, reconstrucción facial, deformación geométrica, interpolación temporal ni cambio de FPS.
- Codificación de las tandas: H.264, CRF 15; el vídeo final une ambas tandas por copia de flujo y recupera el audio original.
- Validación final: 422 fotogramas decodificados, 1440×2560, 30 FPS, 14,066667 s, audio presente.
- SHA-256 tanda 1: `16fcfac7be4845738a05fe1ffded8cde0b166ed135cd66edf306c9684338b2a0`.
- SHA-256 tanda 2: `af69ad7f2f8c84acd5f6b5a91a3af571035541687f5fb3a144fdafb5cbe67973`.
- SHA-256 vídeo final: `fc233b2268038b8945a083f361651869d53c2685a589c4df68d2611b1bf39297`.

El resultado mantiene la apariencia real porque cada imagen procede del vídeo original. 1440p es una resolución de salida superior, no una afirmación de detalle nativo 1440p: el escalado y el enfoque moderado no pueden recuperar información que la fuente no contiene.

### Reproducción

`scripts/enhance-reference-dance-two-batches.mjs` reproduce la extracción, el escalado, el enfoque, la unión y la validación. Requiere `ffmpeg` y `ffprobe`:

```bash
node scripts/enhance-reference-dance-two-batches.mjs tiktok-video-1080p.mp4 ./dance-output
```

Los MP4 de esta segunda pasada se generaron y validaron localmente. Este cambio versiona el procedimiento y sus hashes; no afirma que los MP4 binarios estén almacenados en GitHub ni que el vídeo se haya importado como 422 cels raster nativos de PixelForge.

