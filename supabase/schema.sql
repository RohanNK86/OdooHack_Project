-- TransitOps Supabase schema
-- Run this in the Supabase SQL editor.

create extension if not exists pgcrypto;

-- Roles and status enums
create type public.user_role as enum ('fleet_manager', 'driver', 'safety_officer', 'financial_analyst');
create type public.vehicle_status as enum ('Available', 'On Trip', 'In Shop', 'Retired');
create type public.driver_status as enum ('Available', 'On Trip', 'Off Duty', 'Suspended');
create type public.trip_status as enum ('Draft', 'Dispatched', 'Completed', 'Cancelled');
create type public.maintenance_status as enum ('Open', 'Closed');
create type public.expense_type as enum ('Fuel', 'Toll', 'Insurance', 'Maintenance', 'Other');
create type public.document_entity_type as enum ('vehicle', 'driver');

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.user_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vehicles (
  id text primary key,
  name text not null,
  type text not null,
  max_load integer not null check (max_load > 0),
  odometer integer not null default 0 check (odometer >= 0),
  acquisition_cost numeric(12,2) not null default 0 check (acquisition_cost >= 0),
  status public.vehicle_status not null default 'Available',
  region text,
  documents text[] not null default '{}',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.drivers (
  id text primary key,
  name text not null,
  license_category text not null,
  license_expiry date not null,
  contact text not null,
  safety_score integer not null default 100 check (safety_score between 0 and 100),
  status public.driver_status not null default 'Available',
  documents text[] not null default '{}',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  trip_code text not null unique,
  source text not null,
  destination text not null,
  vehicle_id text not null references public.vehicles(id) on delete restrict,
  driver_id text not null references public.drivers(id) on delete restrict,
  cargo_weight numeric(12,2) not null check (cargo_weight > 0),
  planned_distance numeric(12,2) not null check (planned_distance > 0),
  status public.trip_status not null default 'Draft',
  start_date date,
  end_date date,
  final_odometer integer not null default 0 check (final_odometer >= 0),
  fuel_consumed_liters numeric(12,2) not null default 0 check (fuel_consumed_liters >= 0),
  revenue numeric(12,2) not null default 0 check (revenue >= 0),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.maintenance_logs (
  id uuid primary key default gen_random_uuid(),
  log_code text not null unique,
  vehicle_id text not null references public.vehicles(id) on delete restrict,
  description text not null,
  cost numeric(12,2) not null default 0 check (cost >= 0),
  service_date date not null default current_date,
  status public.maintenance_status not null default 'Open',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_code text not null unique,
  vehicle_id text not null references public.vehicles(id) on delete restrict,
  trip_id uuid references public.trips(id) on delete set null,
  maintenance_log_id uuid references public.maintenance_logs(id) on delete set null,
  type public.expense_type not null,
  amount numeric(12,2) not null check (amount >= 0),
  liters numeric(12,2) not null default 0 check (liters >= 0),
  record_date date not null default current_date,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  entity_type public.document_entity_type not null,
  entity_id text not null,
  file_name text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_trips_vehicle_id on public.trips(vehicle_id);
create index if not exists idx_trips_driver_id on public.trips(driver_id);
create index if not exists idx_expenses_vehicle_id on public.expenses(vehicle_id);
create index if not exists idx_expenses_trip_id on public.expenses(trip_id);
create index if not exists idx_maintenance_vehicle_id on public.maintenance_logs(vehicle_id);
create index if not exists idx_documents_entity on public.documents(entity_type, entity_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.ensure_trip_rules()
returns trigger
language plpgsql
as $$
declare
  v_vehicle public.vehicles;
  v_driver public.drivers;
  today date := current_date;
begin
  select * into v_vehicle from public.vehicles where id = new.vehicle_id;
  select * into v_driver from public.drivers where id = new.driver_id;

  if v_vehicle.id is null then
    raise exception 'Selected vehicle does not exist.';
  end if;

  if v_driver.id is null then
    raise exception 'Selected driver does not exist.';
  end if;

  if v_vehicle.status in ('Retired', 'In Shop') then
    raise exception 'Vehicle status is % and it cannot be assigned to a trip.', v_vehicle.status;
  end if;

  if v_vehicle.status = 'On Trip' then
    raise exception 'Selected vehicle is already On Trip.';
  end if;

  if v_driver.status = 'Suspended' then
    raise exception 'Cannot assign driver: Driver status is Suspended.';
  end if;

  if v_driver.status = 'On Trip' then
    raise exception 'Selected driver is already On Trip.';
  end if;

  if v_driver.license_expiry < today then
    raise exception 'Cannot assign driver: License has expired.';
  end if;

  if new.cargo_weight > v_vehicle.max_load then
    raise exception 'Cargo Weight (%) exceeds vehicle maximum load capacity (%).', new.cargo_weight, v_vehicle.max_load;
  end if;

  if new.trip_code is null or length(trim(new.trip_code)) = 0 then
    new.trip_code := 'TRIP-' || upper(substr(gen_random_uuid()::text, 1, 8));
  end if;

  return new;
end;
$$;

create or replace function public.dispatch_trip(p_trip_id uuid)
returns public.trips
language plpgsql
security definer
as $$
declare
  trip_row public.trips;
  vehicle_row public.vehicles;
  driver_row public.drivers;
  today date := current_date;
begin
  select * into trip_row from public.trips where id = p_trip_id;
  if trip_row.id is null then
    raise exception 'Trip not found.';
  end if;
  if trip_row.status <> 'Draft' then
    raise exception 'Only Draft trips can be dispatched.';
  end if;

  select * into vehicle_row from public.vehicles where id = trip_row.vehicle_id;
  select * into driver_row from public.drivers where id = trip_row.driver_id;

  if vehicle_row.status in ('Retired', 'In Shop', 'On Trip') then
    raise exception 'Vehicle is no longer available for dispatch.';
  end if;
  if driver_row.status in ('Suspended', 'On Trip') then
    raise exception 'Driver is no longer available for dispatch.';
  end if;
  if driver_row.license_expiry < today then
    raise exception 'Driver''s license is expired.';
  end if;

  update public.trips
    set status = 'Dispatched',
        start_date = today,
        updated_at = now()
    where id = p_trip_id
    returning * into trip_row;

  update public.vehicles set status = 'On Trip', updated_at = now() where id = trip_row.vehicle_id;
  update public.drivers set status = 'On Trip', updated_at = now() where id = trip_row.driver_id;

  return trip_row;
end;
$$;

create or replace function public.complete_trip(p_trip_id uuid, p_final_odometer integer, p_fuel_consumed numeric)
returns public.trips
language plpgsql
security definer
as $$
declare
  trip_row public.trips;
  vehicle_row public.vehicles;
  driver_row public.drivers;
begin
  select * into trip_row from public.trips where id = p_trip_id;
  if trip_row.id is null then
    raise exception 'Trip not found.';
  end if;
  if trip_row.status <> 'Dispatched' then
    raise exception 'Only Dispatched trips can be completed.';
  end if;

  select * into vehicle_row from public.vehicles where id = trip_row.vehicle_id;
  select * into driver_row from public.drivers where id = trip_row.driver_id;

  if p_final_odometer <= vehicle_row.odometer then
    raise exception 'Final odometer must be greater than current vehicle odometer.';
  end if;

  update public.trips
    set status = 'Completed',
        end_date = current_date,
        final_odometer = p_final_odometer,
        fuel_consumed_liters = p_fuel_consumed,
        updated_at = now()
    where id = p_trip_id
    returning * into trip_row;

  update public.vehicles
    set odometer = p_final_odometer,
        status = 'Available',
        updated_at = now()
    where id = trip_row.vehicle_id;

  update public.drivers
    set status = 'Available',
        updated_at = now()
    where id = trip_row.driver_id;

  if p_fuel_consumed > 0 then
    insert into public.expenses (
      expense_code,
      vehicle_id,
      trip_id,
      type,
      amount,
      liters,
      record_date,
      notes
    ) values (
      'EXP-' || upper(substr(gen_random_uuid()::text, 1, 8)),
      trip_row.vehicle_id,
      trip_row.id,
      'Fuel',
      round(p_fuel_consumed * 1.85, 2),
      p_fuel_consumed,
      current_date,
      'Auto-logged from completed trip'
    );
  end if;

  return trip_row;
end;
$$;

create or replace function public.cancel_trip(p_trip_id uuid)
returns public.trips
language plpgsql
security definer
as $$
declare
  trip_row public.trips;
begin
  select * into trip_row from public.trips where id = p_trip_id;
  if trip_row.id is null then
    raise exception 'Trip not found.';
  end if;
  if trip_row.status not in ('Draft', 'Dispatched') then
    raise exception 'Only Draft or Dispatched trips can be cancelled.';
  end if;

  if trip_row.status = 'Dispatched' then
    update public.vehicles set status = 'Available', updated_at = now() where id = trip_row.vehicle_id;
    update public.drivers set status = 'Available', updated_at = now() where id = trip_row.driver_id;
  end if;

  update public.trips
    set status = 'Cancelled',
        updated_at = now()
    where id = p_trip_id
    returning * into trip_row;

  return trip_row;
end;
$$;

create or replace function public.add_maintenance_log(
  p_vehicle_id text,
  p_description text,
  p_cost numeric,
  p_service_date date default current_date
)
returns public.maintenance_logs
language plpgsql
security definer
as $$
declare
  log_row public.maintenance_logs;
  vehicle_row public.vehicles;
begin
  select * into vehicle_row from public.vehicles where id = p_vehicle_id;
  if vehicle_row.id is null then
    raise exception 'Vehicle not found.';
  end if;
  if vehicle_row.status = 'Retired' then
    raise exception 'Cannot maintain a retired vehicle.';
  end if;
  if vehicle_row.status = 'On Trip' then
    raise exception 'Cannot send a vehicle to maintenance while it is on a trip.';
  end if;

  insert into public.maintenance_logs (log_code, vehicle_id, description, cost, service_date, status)
  values (
    'MNT-' || upper(substr(gen_random_uuid()::text, 1, 8)),
    p_vehicle_id,
    p_description,
    p_cost,
    coalesce(p_service_date, current_date),
    'Open'
  )
  returning * into log_row;

  update public.vehicles
    set status = 'In Shop',
        updated_at = now()
    where id = p_vehicle_id;

  insert into public.expenses (
    expense_code,
    vehicle_id,
    trip_id,
    maintenance_log_id,
    type,
    amount,
    liters,
    record_date,
    notes
  ) values (
    'EXP-' || upper(substr(gen_random_uuid()::text, 1, 8)),
    p_vehicle_id,
    null,
    log_row.id,
    'Maintenance',
    p_cost,
    0,
    coalesce(p_service_date, current_date),
    'Linked to maintenance log'
  );

  return log_row;
end;
$$;

create or replace function public.close_maintenance_log(p_log_id uuid)
returns public.maintenance_logs
language plpgsql
security definer
as $$
declare
  log_row public.maintenance_logs;
  vehicle_row public.vehicles;
begin
  select * into log_row from public.maintenance_logs where id = p_log_id;
  if log_row.id is null then
    raise exception 'Maintenance record not found.';
  end if;
  if log_row.status <> 'Open' then
    raise exception 'Maintenance is already closed.';
  end if;

  update public.maintenance_logs
    set status = 'Closed',
        updated_at = now()
    where id = p_log_id
    returning * into log_row;

  select * into vehicle_row from public.vehicles where id = log_row.vehicle_id;
  if vehicle_row.status <> 'Retired' then
    update public.vehicles
      set status = 'Available',
          updated_at = now()
      where id = log_row.vehicle_id;
  end if;

  return log_row;
end;
$$;

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.drivers enable row level security;
alter table public.trips enable row level security;
alter table public.maintenance_logs enable row level security;
alter table public.expenses enable row level security;
alter table public.documents enable row level security;

create policy "profiles are readable by authenticated users"
on public.profiles for select
to authenticated
using (true);

create policy "operations tables are readable by authenticated users"
on public.vehicles for select
to authenticated
using (true);

create policy "drivers are readable by authenticated users"
on public.drivers for select
to authenticated
using (true);

create policy "trips are readable by authenticated users"
on public.trips for select
to authenticated
using (true);

create policy "maintenance logs are readable by authenticated users"
on public.maintenance_logs for select
to authenticated
using (true);

create policy "expenses are readable by authenticated users"
on public.expenses for select
to authenticated
using (true);

create policy "documents are readable by authenticated users"
on public.documents for select
to authenticated
using (true);

create policy "authenticated users can manage profiles"
on public.profiles for all
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create policy "authenticated users can manage vehicles"
on public.vehicles for all
to authenticated
using (true)
with check (true);

create policy "authenticated users can manage drivers"
on public.drivers for all
to authenticated
using (true)
with check (true);

create policy "authenticated users can manage trips"
on public.trips for all
to authenticated
using (true)
with check (true);

create policy "authenticated users can manage maintenance logs"
on public.maintenance_logs for all
to authenticated
using (true)
with check (true);

create policy "authenticated users can manage expenses"
on public.expenses for all
to authenticated
using (true)
with check (true);

create policy "authenticated users can manage documents"
on public.documents for all
to authenticated
using (true)
with check (true);

create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger trg_vehicles_updated_at
before update on public.vehicles
for each row execute function public.set_updated_at();

create trigger trg_drivers_updated_at
before update on public.drivers
for each row execute function public.set_updated_at();

create trigger trg_trips_rules
before insert on public.trips
for each row execute function public.ensure_trip_rules();

create trigger trg_trips_updated_at
before update on public.trips
for each row execute function public.set_updated_at();

create trigger trg_maintenance_updated_at
before update on public.maintenance_logs
for each row execute function public.set_updated_at();

create trigger trg_expenses_updated_at
before update on public.expenses
for each row execute function public.set_updated_at();
