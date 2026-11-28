# PixelForge — El ser devora la galaxia (revisión cósmica, 28-11-2026)

## Resultado

Se rehízo la secuencia a partir del frame 0 real del proyecto PixelForge. El movimiento está planteado como un avance rígido y lento del ser, sin deformaciones ondulantes, rebotes, rotación ni masticación. El brillo galáctico original no se duplica ni se reduce de tamaño: queda progresivamente oculto por una sombra orgánica del interior de la boca. La animación termina cuando el brillo ya está completamente cubierto.

## Especificaciones

| Propiedad | Valor |
|---|---:|
| Resolución | 360 × 360 px |
| Fotogramas | 96 |
| FPS | 8 |
| Duración | 12 s |
| Duración por fotograma | 125 ms |
| Capas raster | 1 |
| Memoria de timeline | 49.766.400 bytes |
| Loop | Desactivado |
| Formato editable | CodeLab / PixelForge v2 |
| Códec de vista previa | H.264 |

## Dirección del movimiento

- El frame 0 conserva la composición original.
- El ser avanza como una sola masa rígida mediante una traslación horizontal pequeña y un aumento de escala muy sutil alrededor de la boca.
- No hay deformación del cuerpo ni movimiento tipo gusano.
- La boca permanece abierta; no se anima un ciclo de mandíbula ni masticación.
- La galaxia original permanece reconocible y con tamaño constante; una sombra de garganta conectada al interior de la boca avanza sobre ella hasta ocultarla por completo.
- El vídeo termina inmediatamente después de que desaparece el último brillo visible.

## Validación con Headless

Se cargó el proyecto en `HeadlessEditorRuntime`, se revisó y aceptó la propuesta de timeline y se consultó `animation.get_summary`.

Resultado de Headless:
- `frameCount: 96`
- `fps: 8`
- `totalDurationMs: 12000`
- `layerCount: 1`
- `memoryBytes: 49766400`
- `loop: false`

El paquete final se volvió a generar con el exportador canónico `createPixelForgeCodeLabPackageZip()` del artefacto distribuido `agent-headless-latest`. No se modificó ni integró el Video Composer; su integración queda expresamente fuera de esta tarea.

## Revisión del vídeo

Archivo de vista previa: `el-ser-devora-la-galaxia-cosmic-v14.mp4`

- H.264, 360 × 360 px, 8 FPS, 96 fotogramas y 12 segundos.
- Se reprodujo con FFplay bajo Xvfb; salida de proceso 0.
- Se decodificó el archivo completo con FFmpeg; salida 0.
- Se extrajeron muestras de inicio, 3 s, 6 s, 9 s y final para inspección visual.
- Se revisó una hoja de contacto de los 96 fotogramas para comprobar continuidad y final de la absorción.

La reproducción bajo Xvfb y la inspección de fotogramas se completaron correctamente. Esta es una vista previa local H.264; no es una exportación del Video Composer.

## Artefactos locales

- Vídeo: `el-ser-devora-la-galaxia-cosmic-v14.mp4`
- Proyecto editable exportado por Headless: `el-ser-devora-la-galaxia-cosmic-v14-headless.codelab`
- Hoja de inspección: `el-ser-devora-la-galaxia-v14-contact.jpg`

El proyecto aún no se ha importado al workspace ADMIN. No se ha ejecutado A/B ni se afirma que el Composer haya producido este vídeo.
