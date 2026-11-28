# PixelForge — El ser devora la galaxia (revisión v20, 28-11-2026)

## Estado

**v20 reemplaza las pruebas v14–v19.** La revisión v14 fue rechazada porque el ser apenas se movía y el oscurecimiento se había confundido con movimiento. Esta revisión parte del frame 0 original, mueve al ser y a la galaxia como elementos independientes y termina cuando la galaxia queda oculta dentro de la boca.

No se integró ni se modificó el Video Composer; el usuario pidió continuar la animación y posponer el trabajo del Composer.

## Especificaciones

| Propiedad | Valor |
|---|---:|
| Resolución | 360 × 360 px |
| Fotogramas | 88 |
| FPS | 8 |
| Duración | 11 s |
| Duración por fotograma | 125 ms |
| Capas raster | 1 |
| Memoria de timeline | 45.619.200 bytes |
| Loop | Desactivado |
| Formato editable | CodeLab / PixelForge v2 |
| Vista previa | H.264 |

Se usa un único cel raster por fotograma para permanecer dentro del límite de 64 MiB del Headless. La composición de fondo, criatura, cavidad y galaxia se resuelve antes de escribir cada cel; el paquete conserva los 88 fotogramas editables.

## Dirección del movimiento

- El fotograma 1 conserva la composición del frame 0 original. No se añade una segunda galaxia.
- Se separa la silueta del ser del fondo y del brillo galáctico original de la boca.
- El ser avanza como una sola masa rígida: traslación horizontal de 20 px y aumento uniforme de escala del 8 % a lo largo de la secuencia. No hay deformación ondulante, movimiento tipo gusano ni ciclos de masticación.
- La galaxia original mantiene escala 1:1 y se desplaza progresivamente hacia el interior de la boca. No se encoge ni se convierte en un agujero negro.
- La oclusión sucede detrás de la abertura y el interior de la boca; el último fotograma ya no muestra el brillo galáctico. La mandíbula permanece abierta.
- El movimiento utiliza una curva suave de aceleración/desaceleración, sin rebotes ni oscilación.

## Headless y paquete editable

Se utilizó el artefacto distribuido `agent-headless-latest` y el módulo canónico `HeadlessEditorRuntime`. Se creó el timeline de 88 fotogramas, se revisó y aceptó la propuesta y se validó con `animation.get_summary`.

Resultado:
- `frameCount: 88`
- `fps: 8`
- `totalDurationMs: 11000`
- `layerCount: 1`
- `memoryBytes: 45619200`
- `loop: false`

El paquete fue construido con `createPixelForgeCodeLabPackageZip()`.

- Archivo: `el-ser-devora-la-galaxia-v20.codelab`
- Tamaño: 46.469.109 bytes
- SHA-256: `acb07709fdaa9a00e293b9d244476d78dbac29ad761e23859f5da39c1297ca67`
- Project ID: `62f449f0-6615-401d-84cd-6df058a4e7af`
- Entradas ZIP: 187
- Frames: 88
- Integridad: 183 entradas verificadas contra SHA-256 y tamaño; cero errores.
- `unzip -t`: sin errores.

El paquete contiene `Frames/frames.tscn` y 88 pares de metadatos/cels RGBA. El manifiesto declara 8 FPS, 125 ms por fotograma y loop desactivado.

## Vídeo e inspección visual real

Vista previa local: `el-ser-devora-la-galaxia-v20.mp4`

- Códec H.264, 360 × 360 px.
- 8 FPS, 88 fotogramas, 11 segundos.
- Tamaño: 184.916 bytes.
- SHA-256: `00e98c67613188b0e1a05f1c6de4344f2d38b6903a91e5a7a9d7cd0085aa6b3b`.

Validación:
- FFmpeg decodificó el vídeo completo sin errores.
- FFprobe confirmó 88 fotogramas y 11 segundos.
- FFplay reprodujo el vídeo completo bajo Xvfb y terminó con código 0.
- Se extrajeron los 88 fotogramas del MP4 ya codificado.
- Se inspeccionó una hoja de contacto con 32 muestras distribuidas por toda la duración y se examinaron por separado el inicio, el tramo medio y el final.
- El análisis de la secuencia confirma el desplazamiento rígido del ser y el recorrido de la misma galaxia hasta quedar ocluida en la boca. No hay un segundo objeto galáctico ni un ciclo de mandíbula.

La hoja de inspección corresponde al MP4 decodificado, no solo a los PNG previos al encode:

- Archivo: `el-ser-devora-la-galaxia-v20-inspeccion-video.jpg`
- SHA-256: `8fc4da45af06942460a041100d6aaf185046d8d369879eb773d479677f57142f`

Esta es una vista previa H.264 creada localmente para inspección. **No es una exportación del Video Composer ni un resultado A/B.**

## Artefactos

- Proyecto editable: `el-ser-devora-la-galaxia-v20.codelab`
- Vídeo de vista previa: `el-ser-devora-la-galaxia-v20.mp4`
- Hoja de inspección del vídeo decodificado: `el-ser-devora-la-galaxia-v20-inspeccion-video.jpg`

El proyecto todavía no se ha importado al workspace ADMIN. No se ha ejecutado A/B y no se afirma que el Composer haya producido este vídeo.
