-- Twine Media Hub - configuração inicial do Supabase
-- Execute este script no SQL Editor do seu projeto Supabase.

-- 1) Bucket público: permite que os links dos arquivos sejam usados no Twine.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'twine-media',
  'twine-media',
  true,
  26214400,
  array[
    'image/jpeg','image/png','image/gif','image/webp',
    'audio/mpeg','audio/wav','audio/ogg','audio/mp4',
    'video/mp4','video/webm'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 2) Catálogo público de mídias.
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  author text not null check (char_length(author) between 1 and 80),
  category text not null check (category in ('image','audio','video')),
  original_name text not null,
  object_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  created_at timestamptz not null default now()
);

alter table public.media_assets enable row level security;

-- Leitura pública do catálogo.
drop policy if exists "Public can read media catalog" on public.media_assets;
create policy "Public can read media catalog"
on public.media_assets for select to anon, authenticated using (true);

-- Inclusão pública para a turma. Não há permissão pública de edição ou exclusão.
drop policy if exists "Public can add media catalog entries" on public.media_assets;
create policy "Public can add media catalog entries"
on public.media_assets for insert to anon, authenticated with check (
  char_length(title) between 1 and 120
  and char_length(author) between 1 and 80
  and category in ('image','audio','video')
  and size_bytes > 0 and size_bytes <= 26214400
);

-- Políticas de Storage: leitura e upload públicos; sem update/delete anônimo.
drop policy if exists "Public can read twine media objects" on storage.objects;
create policy "Public can read twine media objects"
on storage.objects for select to anon, authenticated
using (bucket_id = 'twine-media');

drop policy if exists "Public can upload twine media objects" on storage.objects;
create policy "Public can upload twine media objects"
on storage.objects for insert to anon, authenticated
with check (bucket_id = 'twine-media');

-- Índice para ordenar e consultar o catálogo com eficiência.
create index if not exists media_assets_created_at_idx
on public.media_assets (created_at desc);
