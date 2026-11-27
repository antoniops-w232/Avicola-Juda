# Av�cola Jud� � Gesti�n

Panel privado de despachos, pagos y cuentas corrientes. Sistema alojado en [Av�cola Jud�](https://avicola-juda-gestion.super-sloth-6196.chatgpt.site/).

## C�digo

Ejecuta `npm run build` y `npm run validate`. El Worker se genera en `dist/server/index.js`.

## Respaldo

Los datos operativos se guardan en R2 y se copian de forma privada a Supabase por cuenta y fecha. Para instalarlo en otro entorno, aplica `supabase/migrations/juda_private_daily_backup.sql` y configura los secretos del servidor `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `JUDA_BACKUP_TOKEN` y `JUDA_BACKUP_EMAIL`. Registra el hash SHA-256 del token en `juda_private.backup_writers`. No a�adas claves ni datos de clientes al repositorio.
