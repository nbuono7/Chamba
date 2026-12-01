-- Run after the push backend is live. Reuses the existing private cron secret.
begin;
select cron.schedule('chamba-push','* * * * *',$job$
 select net.http_post(
  url:='https://chamba-backend-vurx.onrender.com/api/internal/push',
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='chamba_cron_secret')),
  body:='{}'::jsonb,timeout_milliseconds:=120000
 ) where exists(select 1 from public.push_entregas where estado in ('pendiente','recibo') and siguiente_at<=clock_timestamp() and (lease_hasta is null or lease_hasta<clock_timestamp()))
 or exists(
  select 1 from public.notificaciones n join public.push_dispositivos d on d.usuario_id=n.usuario_id
  join public.usuario_sesiones s on s.id=d.sesion_id join public.usuarios u on u.id=d.usuario_id
  where d.activo and s.revocada_at is null and d.session_version=u.session_version and u.estado in ('aprobado','pendiente')
  and n.leida_at is null and n.created_at>=d.registrado_at and n.created_at>clock_timestamp()-interval '1 day'
  and not exists(select 1 from public.push_entregas e where e.notificacion_id=n.id and e.dispositivo_id=d.id)
 );
$job$);
-- Keep chat/offer notices out of the email scheduler as well as its worker.
select cron.schedule('chamba-notificaciones','* * * * *',$job$
 select net.http_post(
  url:='https://chamba-backend-vurx.onrender.com/api/internal/notificaciones',
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='chamba_cron_secret')),
  body:='{}'::jsonb,timeout_milliseconds:=120000
 ) where exists(select 1 from public.notificaciones where enviar_email and enviado_at is null and proximo_intento<=clock_timestamp() and (lease_hasta is null or lease_hasta<clock_timestamp()));
$job$);
commit;
