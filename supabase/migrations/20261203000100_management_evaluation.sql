-- Checklist Gestão HOS: versioned visits, independent of daily operational reports.
create table mise.management_evaluation_sites (
  id text primary key,
  name text not null,
  template_key text not null check (template_key in ('restaurant', 'support')),
  unit_id uuid references public.units(id),
  sort_order integer not null
);
insert into mise.management_evaluation_sites (id, name, template_key, unit_id, sort_order)
select seed.id, seed.name, seed.template_key,
  (select id from public.units u where u.active and u.name = seed.unit_name), seed.sort_order
from (values
  ('meet-eat', 'Meet & Eat', 'restaurant', 'Meet & Eat', 1),
  ('freneze', 'Frêneze', 'restaurant', 'Frêneze', 2),
  ('madonna', 'Madonna', 'restaurant', 'Madonna SP Itaim', 3),
  ('match-point', 'Match Point', 'restaurant', 'Match Point', 4),
  ('casa-apoio', 'Casa de Apoio', 'support', 'Casa de Apoio', 5)
) seed(id, name, template_key, unit_name, sort_order);

create table mise.management_evaluations (
  id uuid primary key default gen_random_uuid(),
  site_id text not null references mise.management_evaluation_sites(id),
  template_key text not null check (template_key in ('restaurant','support')),
  template_version text not null,
  visitor_id uuid not null references public.employees(id),
  visitor_name text not null,
  status text not null default 'draft' check (status in ('draft','completed')),
  version integer not null default 1 check (version > 0),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  summary jsonb not null check (jsonb_typeof(summary) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((status = 'completed') = (completed_at is not null))
);
create index management_evaluations_site_created_idx on mise.management_evaluations(site_id, created_at desc);
create index management_evaluations_visitor_idx on mise.management_evaluations(visitor_id);
comment on table mise.management_evaluations is 'Avaliações Gestão HOS: rascunhos editáveis, visitas concluídas imutáveis; notas recalculadas no servidor.';
comment on column mise.management_evaluation_sites.unit_id is 'Casa de Apoio pode não ter unidade ERP; acesso nesse caso restrito à administração MISE.';
-- MISE supports both Auth and PIN sessions. Access is checked server-side against
-- an active employee and the site scope; neither browser role can bypass the API.
alter table mise.management_evaluation_sites enable row level security;
alter table mise.management_evaluations enable row level security;
revoke all on mise.management_evaluation_sites, mise.management_evaluations from public, anon, authenticated;
grant select on mise.management_evaluation_sites to service_role;
grant select, insert, update on mise.management_evaluations to service_role;
