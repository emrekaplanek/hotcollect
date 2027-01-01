-- Synthetic catalogue for an empty, throw-away test database (CI). HotMigrator owns the real table; never run this there.
CREATE TABLE public.catalog_variants(
 variant_id uuid PRIMARY KEY, source_repository text NOT NULL, source_path text NOT NULL, source_id text NOT NULL,
 source_commit text NOT NULL, source_url text NOT NULL, catalog jsonb NOT NULL, source_tracking jsonb NOT NULL,
 imported_at timestamptz NOT NULL DEFAULT now(), UNIQUE(source_repository,source_path,source_id));
INSERT INTO public.catalog_variants(variant_id,source_repository,source_path,source_id,source_commit,source_url,catalog,source_tracking)
SELECT md5('synthetic-'||n)::uuid,'hotcollect-synthetic','fixtures/catalog.sql',n::text,'synthetic','https://example.invalid/'||n,
 jsonb_build_object('oem',(ARRAY['Chevrolet','Nissan','Mercury','Porsche','Toyota'])[1+n%5],'sku','SYN'||lpad(n::text,3,'0'),
  'scale',CASE WHEN n%50=0 THEN '1/43' ELSE '1/64' END,'title',(ARRAY['Synthetic Camaro','Synthetic Skyline','Synthetic Comet','Synthetic 911','Synthetic Supra'])[1+n%5]||' '||(n/5),
  'images',CASE WHEN n%3=0 THEN '[]'::jsonb ELSE jsonb_build_array('https://example.invalid/'||n||'.webp') END,'rarity',CASE WHEN n%100=0 THEN 'Super Treasure Hunt' WHEN n%50=0 THEN 'Treasure Hunt' ELSE NULL END,
  'segment',CASE WHEN n%4=0 THEN 'Premium' ELSE 'Mainline' END,'assortment','Mainline','base_color','Black','body_color',(ARRAY['White','Red','Blue'])[1+n%3],
  'series_name','Synthetic Series '||(n/20),'wheel_types','SK5SP Skinny 5-Spoke','release_year',2010+n%16,'series_index',(1+n%10)||'/10',
  'base_material','Plastic','casting_number','SYN'||(n/5),'mainline_index',n::text,'interior_colors','Black','country_of_origin','Malaysia'),'{}'
FROM generate_series(1,300) n;
-- Rows the integration tests look up by code: two wheel variants, a 1/43 scale, missing fields and a five-car set.
INSERT INTO public.catalog_variants(variant_id,source_repository,source_path,source_id,source_commit,source_url,catalog,source_tracking)
SELECT md5('synthetic-known-'||n)::uuid,'hotcollect-synthetic','fixtures/known.sql',n::text,'synthetic','https://example.invalid/known/'||n,
 '{"scale":"1/64","rarity":null,"segment":"Mainline","assortment":"Mainline","mainline_index":null}'::jsonb||c,'{}'
FROM (VALUES
 (1,'{"sku":"CFH97","title":"''68 COPO Camaro","oem":"Chevrolet","release_year":2015,"series_name":"Heat Fleet","series_index":"1/10","body_color":"Purple","wheel_types":"MC5"}'::jsonb),
 (2,'{"sku":"CFH97","title":"''68 COPO Camaro","oem":"Chevrolet","release_year":2015,"series_name":"Heat Fleet","series_index":"1/10","body_color":"Purple","wheel_types":"PR5"}'),
 (3,'{"sku":"CFH94","title":"''67 Chevy C10","oem":"Chevrolet","release_year":2015,"series_name":"Heat Fleet","series_index":"2/10","body_color":"Yellow","wheel_types":"PR5"}'),
 (4,'{"sku":"BDR64","title":"Volkswagen Drag Bus","oem":"Volkswagen","release_year":2015,"series_name":"Pop Culture","segment":"Premium","body_color":"Yellow","wheel_types":"RR-5SP"}'),
 (5,'{"sku":"HWT05","title":"''23 Corvette Z06","oem":"Chevrolet","release_year":2024,"series_name":"143","segment":"Premium","scale":"1/43","body_color":"Orange","wheel_types":null}'),
 (6,'{"sku":"HWT06","title":"Nissan Z NISMO","oem":"Nissan","release_year":2025,"series_name":"143","segment":"Premium","scale":"1/43","body_color":"Gray","wheel_types":null}'),
 (7,'{"sku":"HWT07","title":"Ram 4x4","oem":"","release_year":2024,"series_name":"143","segment":"Premium","scale":"1/43","body_color":"Red","wheel_types":null}'),
 (8,'{"sku":"HYX26","title":"''70 DODGE POWER WAGON","oem":"Dodge","release_year":2025,"series_name":"HW Dirt","series_index":"2/10","body_color":"Light Green","wheel_types":"BLOR"}'),
 (9,'{"sku":"FRD24","title":"Synthetic Ford","oem":"Ford","release_year":2024,"series_name":"Synthetic Series 0"}'),
 (10,'{"sku":"FRD25","title":"Synthetic Ford","oem":"Ford","release_year":2025,"series_name":"Synthetic Series 0"}'),
 (11,'{"sku":"CHV24","title":"Synthetic Camaro 2024","oem":"Chevrolet","release_year":2024,"series_name":"Synthetic Series 0"}'),
 (12,'{"sku":"CHV25","title":"Synthetic Camaro 2025","oem":"Chevrolet","release_year":2025,"series_name":"Synthetic Series 0"}'),
 (13,'{"sku":"CHW25","title":"Synthetic Camaro 2025 B","oem":"Chevrolet","release_year":2025,"series_name":"Synthetic Series 0"}'),
 (14,'{"sku":"JHW42","title":"Set car 1","oem":"Jeep","release_year":2026,"series_name":"Synthetic Set","segment":"Premium"}'),
 (15,'{"sku":"JHW42","title":"Set car 2","oem":"Jeep","release_year":2026,"series_name":"Synthetic Set","segment":"Premium"}'),
 (16,'{"sku":"JHW42","title":"Set car 3","oem":"","release_year":2026,"series_name":"Synthetic Set","segment":"Premium"}'),
 (17,'{"sku":"JHW42","title":"Set car 4","oem":"Toyota","release_year":2026,"series_name":"Synthetic Set","segment":"Premium"}'),
 (18,'{"sku":"JHW42","title":"Set car 5","oem":"Toyota","release_year":2026,"series_name":"Synthetic Set","segment":"Premium"}'),
 (19,'{"sku":"JHW42","title":"Set car 6","oem":"Toyota","release_year":2026,"series_name":"Synthetic Set","segment":"Premium"}'),
 -- Names the card reading tests search for.
 (20,'{"sku":"OCR01","title":"''14 Corvette Stingray","oem":"Chevrolet","release_year":2014,"series_name":"Synthetic Series 0"}'),
 (21,'{"sku":"OCR02","title":"''64 Corvette Stingray","oem":"Chevrolet","release_year":2016,"series_name":"Synthetic Series 0"}'),
 (22,'{"sku":"OCR03","title":"''83 Chevy Silverado","oem":"Chevrolet","release_year":2020,"series_name":"Synthetic Series 0"}'),
 (23,'{"sku":"OCR04","title":"''17 Ford F-150 Raptor","oem":"Ford","release_year":2019,"series_name":"Synthetic Series 0"}'),
 (24,'{"sku":"OCR05","title":"BMW 2002","oem":"BMW","release_year":2018,"series_name":"Synthetic Series 0"}'),
 (25,'{"sku":"OCR06","title":"Silhouette II","oem":"","release_year":2017,"series_name":"Silhouettes"}'),
 (26,'{"sku":"OCR07","title":"Audi RS 5 Coupé","oem":"Audi","release_year":2019,"series_name":"Synthetic Series 0"}'),
 (27,'{"sku":"OCR08","title":"Toyota Supra","oem":"Toyota","release_year":2020,"series_name":"Synthetic Series 0"}'),
 (28,'{"sku":"OCR09","title":"Toyota Supra","oem":"Toyota","release_year":2021,"series_name":"Synthetic Series 0"}'),
 (29,'{"sku":"OCR10","title":"Toyota Supra","oem":"Toyota","release_year":2022,"series_name":"Synthetic Series 0"}'),
 (30,'{"sku":"OCR11","title":"Toyota Supra","oem":"Toyota","release_year":2023,"series_name":"Synthetic Series 0"}'),
 (31,'{"sku":"OCR12","title":"Toyota Supra","oem":"Toyota","release_year":2024,"series_name":"Synthetic Series 0"}'),
 (32,'{"sku":"OCR13","title":"BMW M3 GT2","oem":"BMW","release_year":2015,"series_name":"Synthetic Series 0"}'),
 (33,'{"sku":"OCR14","title":"Scuderia Ferrari HP","oem":"Ferrari","release_year":2025,"series_name":"Synthetic Series 0"}'),
 (34,'{"sku":"OCR15","title":"Scuderia Ferrari HP - Lewis Hamilton","oem":"Ferrari","release_year":2025,"series_name":"Synthetic Series 0"}')
) AS known(n,c);
