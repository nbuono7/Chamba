-- Run after the push backend is live. Reuses the existing private cron secret.
begin;
select cron.schedule('chamba-push','* * * * *',$job$
 select net.http_post(
  url:='https://chamba-backend-vurx.onrender.com/api/internal/push',
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='chamba_cron_secret')),
  body:='{}'::jsonb,timeout_milliseconds:=120000
 ) where exists(select 1 from public.push_dispositivos where activo);
$job$);
commit;
