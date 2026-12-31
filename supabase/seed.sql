-- Fictional inventory for a fresh staging database only.
insert into giftcart.products (id, sku, name, category, description, tags, price, art, personalized, available, lead_days) values
('10000000-0000-4000-8000-000000000001','GC-CANDLE','The Slow Sunday','Self-care','A warm amber scented candle in a reusable glass jar.',array['birthday','friend','relax','thank you'],69900,'candle',false,12,2),
('10000000-0000-4000-8000-000000000002','GC-MUG','Your Everyday Cup','Personalised','A ceramic mug with a name made just for them.',array['birthday','couple','office','personalised'],49900,'mug',true,12,3),
('10000000-0000-4000-8000-000000000003','GC-HAMPER','Little Joys Hamper','Hampers','A curated collection of everyday comforts.',array['birthday','anniversary','thank you','friend'],149900,'box',false,12,2),
('10000000-0000-4000-8000-000000000004','GC-FRAME','A Moment in Time','Personalised','A soft oak frame for a favourite memory.',array['anniversary','couple','parents','birthday'],89900,'frame',true,12,3),
('10000000-0000-4000-8000-000000000005','GC-JOURNAL','The Next Chapter','Stationery','An understated fabric-bound notebook.',array['graduation','office','friend','birthday'],59900,'journal',true,12,3),
('10000000-0000-4000-8000-000000000006','GC-PLANT','A Little Green','Home','A small decorative potted plant for a happy desk.',array['housewarming','office','thank you','friend'],79900,'plant',false,12,2)
on conflict (id) do nothing;
