# Avícola Judá · Gestión

Sistema web para controlar pesajes, ventas, abonos, mercados, caja y boletas. Cada usuario tiene una cuenta independiente con correo y contraseña; la verificación del correo y la recuperación de contraseña usan Supabase Auth.

## Construir y publicar en Cloudflare Workers

1. En Cloudflare, conecta este repositorio en **Workers & Pages → Create → Connect to Git**.
2. Usa `npm run build` como comando de compilación. El archivo Worker es `dist/server/index.js`.
3. Publica el Worker en una ruta `workers.dev`.

El proyecto construye los archivos estáticos dentro del Worker. No requiere un vínculo R2 de Sites. Para publicación manual instala Wrangler y ejecuta `npm run build` y `wrangler deploy`.

## Supabase

- URL del proyecto: `https://givjzxubhrijjijlurnn.supabase.co`.
- La clave publishable del cliente se incluye en el código del navegador; no es una clave secreta. La seguridad de los datos depende de RLS y las políticas de `public.juda_ledgers`.
- El esquema está documentado en `supabase/schema.sql` y se aplicó al proyecto conectado.
- `juda_ledgers` almacena un libro JSON por `auth.uid()`. Las políticas RLS aíslan cada cuenta, y `save_juda_ledger` aplica escrituras con control de revisión entre dispositivos.
- Nunca incluir una clave `service_role`, secretos SMTP o el secreto de Turnstile en el repositorio o en el navegador.

## Requisitos de activación de cuentas

Antes de aceptar registros en producción:

1. En Supabase Auth, activar confirmación de correo y agregar la URL final de `workers.dev` a las URL permitidas.
2. Configurar un servidor SMTP personalizado; el servicio de correo integrado de Supabase no envía a cualquier destinatario.
3. Crear un widget de Cloudflare Turnstile, guardar su clave pública en la variable `TURNSTILE_SITE_KEY` del Worker y configurar su clave secreta en **Supabase → Authentication → Bot and Abuse Protection**.

El usuario recibe el correo de verificación y debe confirmarlo antes de entrar. El formulario también solicita Turnstile contra registros automáticos.

## Respaldo previo

La versión alojada en Sites guarda sus datos en el almacenamiento de Sites. Antes de cambiar de alojamiento, descargar el respaldo JSON desde la aplicación actual. Tras crear la cuenta nueva, abrir el respaldo desde el panel para importar los despachos, pagos, gastos y mercados.
