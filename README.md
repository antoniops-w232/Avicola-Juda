# Avícola Judá · Gestión

Sistema web para controlar pesajes, ventas, abonos, mercados, caja y boletas. Cada persona crea una cuenta independiente con correo y contraseña, confirma su correo y puede recuperar el acceso.

## Publicación en Cloudflare Workers

El proyecto está preparado para Cloudflare Workers. Conecta este repositorio en **Workers & Pages → Create → Worker → Connect to Git**. Usa el nombre `avicola-juda`, el comando de compilación `npm run build` y el despliegue `npx wrangler deploy`. La dirección será del tipo `https://avicola-juda.<subdominio-de-cloudflare>.workers.dev`.

## Configuración de cuentas

Antes de habilitar registros:

1. En Supabase Auth, activa la confirmación de correo y agrega la URL final del Worker en **Authentication → URL Configuration**.
2. Configura un SMTP personalizado para entregar correos a cualquier dirección.
3. Crea un widget Cloudflare Turnstile. Guarda su clave pública como variable del Worker `TURNSTILE_SITE_KEY` y configura la clave secreta en **Supabase → Authentication → Bot and Abuse Protection**.

Nunca guardes contraseñas, secretos SMTP ni la clave secreta de Turnstile en GitHub.

## Datos privados por usuario

La tabla `public.juda_ledgers` guarda un libro por usuario de Supabase. RLS y las políticas de propiedad impiden que una cuenta vea o cambie los datos de otras. El esquema está en `supabase/schema.sql` y ya se aplicó al proyecto conectado. La clave publishable que usa el navegador no es secreta; RLS protege las filas.

Las cuentas nuevas comienzan vacías. Los datos del alojamiento anterior no se trasladan automáticamente.
