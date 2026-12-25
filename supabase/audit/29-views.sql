-- public_software_releases
CREATE OR REPLACE VIEW public.public_software_releases AS
 SELECT sr.id,
    sr.product_id,
    sr.version_str,
    sr.changelog,
    sr.file_checksum_sha256,
    sr.file_size_bytes,
    sr.min_host_version,
    sr.max_host_version,
    sr.is_active,
    sr.created_at
   FROM (software_releases sr
     JOIN products p ON ((p.id = sr.product_id)))
  WHERE ((sr.is_active = true) AND (p.status = 'published'::text));;

-- public_vendors
CREATE OR REPLACE VIEW public.public_vendors AS
 SELECT vendors.id,
    vendors.store_name,
    vendors.slug,
    vendors.bio,
    vendors.cover_url,
    vendors.created_at
   FROM vendors
  WHERE (vendors.status = 'active'::text);;

