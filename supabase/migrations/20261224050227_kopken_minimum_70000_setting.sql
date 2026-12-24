alter table public.app_settings
  add column if not exists kopken_minimum_70000_enabled boolean not null default false;

comment on column public.app_settings.kopken_minimum_70000_enabled is
  'Jika true, minimum tiap batch Kopi Kenangan menjadi Rp70.000 dan didahulukan dari pengaturan minimum biasa. Dihitung dari harga asli outlet tanpa topping/addon.';
