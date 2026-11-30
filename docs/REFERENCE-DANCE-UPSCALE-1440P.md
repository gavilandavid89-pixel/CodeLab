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
