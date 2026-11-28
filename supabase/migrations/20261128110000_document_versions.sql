-- Documents with a name, a type and versions, so an outdated document cannot be used by mistake.
-- Every file attached to a job (kind 'file') is a document; photos stay separate.
--   job_files.title         the name people see ("Flue layout Rev B"); the file name when empty
--   job_files.doc_type      'Drawing', 'Specification', 'Manual', 'Permit', 'Safety' or 'Other'
--   job_files.replaced_by   the newer document that replaces this one (empty = current)
--   job_files.replaced_at   when it was replaced
--   job_files.change_note   on the newer document: what changed
--   job_files.confirmed_at  when the technician confirmed having the newer document
--   job_files.confirmed_by  technician id
-- One new document can replace several older ones. Removing the newer document makes the
-- older ones current again (on delete set null).
-- Demo documents are PDFs that ship with the app (storage_path 'demo/…').
-- Safe to run more than once, also after the earlier drawing-only draft of this migration.

alter table public.job_files add column if not exists title text;
alter table public.job_files add column if not exists doc_type text not null default 'Other';
alter table public.job_files add column if not exists replaced_by uuid references public.job_files(id) on delete set null;
alter table public.job_files add column if not exists replaced_at timestamptz;
alter table public.job_files add column if not exists change_note text;
alter table public.job_files add column if not exists confirmed_at timestamptz;
alter table public.job_files add column if not exists confirmed_by text;

-- Clean up the drawing-only draft, if it was run.
alter table public.job_files drop constraint if exists job_files_drawing_check;
drop index if exists public.job_files_series_revision_key;
update public.job_files set kind = 'file', doc_type = 'Drawing' where kind = 'drawing';
alter table public.job_files drop column if exists series_id;
alter table public.job_files drop column if exists revision;

alter table public.job_files drop constraint if exists job_files_kind_check;
alter table public.job_files
  add constraint job_files_kind_check check (kind in ('file', 'photo'));

alter table public.job_files drop constraint if exists job_files_doc_type_check;
alter table public.job_files
  add constraint job_files_doc_type_check
  check (doc_type in ('Drawing', 'Specification', 'Manual', 'Permit', 'Safety', 'Other'));

alter table public.job_files drop constraint if exists job_files_not_self_replaced;
alter table public.job_files
  add constraint job_files_not_self_replaced check (replaced_by is null or replaced_by <> id);

create index if not exists job_files_replaced_by_idx on public.job_files(replaced_by);

notify pgrst, 'reload schema';
