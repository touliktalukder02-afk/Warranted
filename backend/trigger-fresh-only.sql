create trigger limit_pilot_products before insert on public.products for each row execute function public.limit_pilot_products();
