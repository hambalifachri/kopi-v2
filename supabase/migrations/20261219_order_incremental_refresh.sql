-- Keep incremental admin refreshes aware of changes made by every order client.
create or replace function private.stamp_order_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger stamp_order_updated_at
before update on public.orders
for each row execute function private.stamp_order_updated_at();

create index if not exists orders_updated_at_id_idx on public.orders(updated_at, id);
