# AGENTS.md — CV Studio

## Flujo de trabajo

- Trabaja en una rama de desarrollo de GitHub. Crea una si no existe; reutiliza la misma durante las iteraciones de una mejora, partiendo de la versión principal vigente.
- Implementa los cambios solicitados de principio a fin. Ejecuta las pruebas, corrige errores de CI o de compilación, haz commit y push a la rama y verifica que el despliegue Preview correspondiente en Vercel termina en READY y coincide con el commit.
- Entrega al propietario el enlace de Preview para que pueda validar la herramienta. No es necesario pedir confirmación para cada paso ordinario del desarrollo en esa rama.
- No hagas merge a `main`, promociones un despliegue ni publiques en producción hasta recibir una instrucción expresa del propietario.
- Solicita intervención únicamente ante decisiones relevantes que falten, acciones irreversibles o autorizaciones obligatorias.

## Criterios de CV Studio

- Conserva el diseño original del CV. No introduzcas plantillas nuevas, cambies su estilo ni elimines contenido sin petición expresa.
- Mantén la información del CV y sus versiones en MongoDB, no en archivos JSON públicos del repositorio. Producción y desarrollo usan la misma base de datos de CV Studio: las pruebas automatizadas deben emplear datos ficticios o simulados, nunca escribir en el CV real.
- Respeta los controles existentes de autenticación, permisos, revisiones concurrentes, historial y restauración. Mantén las advertencias de desarrollo y sus copias de seguridad previas a cambios.
- No incluyas credenciales, secretos, códigos de acceso, datos personales ni archivos de configuración privada en Git. Gestiona las variables sensibles mediante la configuración de los entornos autorizados.
- Mantén la interfaz compacta, profesional y coherente tanto en escritorio como en móvil. Comprueba los flujos que cambien: edición, guardado, historial, restauración y exportación PDF, según corresponda.

## Verificación

`npm ci` y `npm run preflight` (pruebas y compilación) antes de publicar cambios de código. Después del push, revisa el resultado de CI y Vercel; corrige los fallos en la rama y vuelve a comprobar.
