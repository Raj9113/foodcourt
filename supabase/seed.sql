-- =====================================================================
-- seed.sql — Kiosk defaults (idempotent: safe to re-run)
-- 24 assets | 28 materials | 11 menu items | 84 BOM lines | 8 fixed costs
-- =====================================================================
begin;

-- ---------- app settings (key/value) ----------
insert into public.app_settings (key, value, is_public, description) values
  ('shop_name', 'Chaat Corner Kiosk', true, 'Displayed on menu, tokens and UPI payee name'),
  ('merchant_vpa', 'merchant@upi', true, 'UPI VPA used in dynamic QR (replace with real VPA)'),
  ('evening_start', '17:00', true, 'Evening-only items available from (IST)'),
  ('evening_end', '22:00', true, 'Evening-only items available until (IST)'),
  ('startup_budget', '300000', false, 'Total startup capital (INR)'),
  ('working_capital', '65000', false, 'Working capital buffer (INR)'),
  ('operating_days_per_month', '30', false, 'Operating days used for daily fixed cost'),
  ('target_cm_pct', '58', false, 'Target blended contribution margin %')
on conflict (key) do nothing;

-- ---------- assets / capex (sum = 235000) ----------
insert into public.assets_capex (name, category, qty, unit_cost) values
  ('Kiosk structure & counter fabrication', 'Structure', 1, 38000),
  ('Commercial 3-burner gas range', 'Kitchen Equipment', 1, 18000),
  ('Heavy iron kadhai set (large)', 'Kitchen Equipment', 2, 3000),
  ('Frying jhara, tongs & ladle set', 'Kitchen Equipment', 1, 5000),
  ('SS bhatura rolling & prep table', 'Kitchen Equipment', 1, 7000),
  ('Wok burner with Chinese wok set', 'Kitchen Equipment', 1, 9000),
  ('Commercial LPG cylinder deposits', 'Gas', 3, 4000),
  ('Gas pipeline, valves & regulators', 'Gas', 1, 4000),
  ('SS chaat counter with glass display', 'Counter', 1, 14000),
  ('Pani puri display & matka set', 'Counter', 1, 4500),
  ('Tea boiler / chai urn', 'Kitchen Equipment', 1, 6500),
  ('Commercial single-door refrigerator', 'Appliances', 1, 22000),
  ('RO water purifier', 'Appliances', 1, 9000),
  ('Exhaust hood & chimney', 'Appliances', 1, 12000),
  ('Lighting & electrical wiring', 'Electrical', 1, 8000),
  ('Android POS tablet', 'Technology', 1, 12000),
  ('58mm Bluetooth thermal printer', 'Technology', 2, 2500),
  ('UPI payment soundbox', 'Technology', 1, 1500),
  ('32-inch token display TV', 'Technology', 1, 11000),
  ('Utensils & serveware', 'Smallwares', 1, 8000),
  ('Storage racks & airtight containers', 'Smallwares', 1, 6000),
  ('Signage, menu board & branding', 'Branding', 1, 10000),
  ('Fire extinguisher & safety kit', 'Safety', 1, 3500),
  ('FSSAI / trade licence & registration', 'Compliance', 1, 3000)
on conflict (name) do nothing;

-- ---------- materials master ----------
insert into public.materials_master (code, name, category, purchase_unit, purchase_qty, purchase_price, base_unit) values
  ('MAIDA', 'Maida (refined flour)', 'grocery', '1 kg bag', 1000, 40, 'g'),
  ('BESAN', 'Besan (gram flour)', 'grocery', '1 kg bag', 1000, 100, 'g'),
  ('OIL', 'Refined oil', 'grocery', '15 L tin', 15000, 2100, 'ml'),
  ('POTATO', 'Potato', 'grocery', '1 kg', 1000, 30, 'g'),
  ('CHANA', 'Kabuli chana', 'grocery', '1 kg', 1000, 120, 'g'),
  ('ONION', 'Onion', 'grocery', '1 kg', 1000, 40, 'g'),
  ('TOMATO', 'Tomato', 'grocery', '1 kg', 1000, 40, 'g'),
  ('GREENS', 'Green chilli, coriander & mint', 'grocery', '1 kg', 1000, 80, 'g'),
  ('IMLI', 'Tamarind (imli) chutney base', 'grocery', '1 kg', 1000, 160, 'g'),
  ('CURD', 'Curd (dahi)', 'grocery', '1 kg', 1000, 70, 'g'),
  ('SEV', 'Sev / bhujia', 'grocery', '1 kg', 1000, 200, 'g'),
  ('SPICES', 'Whole spices & masala', 'grocery', '1 kg', 1000, 400, 'g'),
  ('CHAATMASALA', 'Chaat masala & black salt', 'grocery', '1 kg', 1000, 250, 'g'),
  ('MILK', 'Milk', 'grocery', '1 L', 1000, 60, 'ml'),
  ('TEA', 'Tea leaves', 'grocery', '1 kg', 1000, 500, 'g'),
  ('SUGAR', 'Sugar', 'grocery', '1 kg', 1000, 45, 'g'),
  ('BREAD', 'Bread slices', 'grocery', '20-slice loaf', 20, 50, 'pc'),
  ('BHUNJA', 'Bhunja mix (murmura, chana, peanut)', 'grocery', '1 kg', 1000, 100, 'g'),
  ('VEG', 'Mixed veg (cabbage, carrot, capsicum)', 'grocery', '1 kg', 1000, 50, 'g'),
  ('CORNFLOUR', 'Cornflour', 'grocery', '1 kg', 1000, 80, 'g'),
  ('SAUCES', 'Soy, chilli sauce & vinegar', 'grocery', '1 L', 1000, 150, 'ml'),
  ('KHOYA', 'Khoya (mawa)', 'grocery', '1 kg', 1000, 320, 'g'),
  ('CHAIMASALA', 'Chai masala (elaichi, adrak)', 'grocery', '1 kg', 1000, 800, 'g'),
  ('PURIS', 'Golgappa puris', 'grocery', '100 pcs', 100, 60, 'pc'),
  ('LPG', 'Commercial LPG 19 kg', 'lpg', '19 kg cylinder', 19000, 1850, 'g'),
  ('PLATE', 'Plates / bowls / cones with spoon', 'packaging', '100 pcs', 100, 120, 'pc'),
  ('CUP', 'Paper tea cups', 'packaging', '100 pcs', 100, 50, 'pc'),
  ('KULHAD', 'Kulhad (clay cup)', 'packaging', '100 pcs', 100, 300, 'pc')
on conflict (code) do nothing;

-- ---------- fixed costs (sum = 91000 / month) ----------
insert into public.fixed_costs (name, monthly_amount) values
  ('Rent', 12000),
  ('Head Halwai', 20000),
  ('Fry & Wok Assistant', 15000),
  ('Chaat & Bhunja Master', 15000),
  ('Chai Master', 13000),
  ('Evening Rush Helper', 7000),
  ('Utilities', 5000),
  ('Maintenance / Misc', 4000)
on conflict (name) do nothing;

-- ---------- menu items ----------
insert into public.menu_items (code, name, portion, price, station, service_type, evening_only, wastage_pct, sort_order) values
  ('PANI_PURI', 'Pani Puri', '6 pcs', 30, 'chaat_bhunja', 'LIVE', false, 5, 1),
  ('BHUNJA', 'Bhunja', '150g cone', 30, 'chaat_bhunja', 'EXPRESS', false, 3, 2),
  ('PAPRI_CHAAT', 'Papri Chaat', '1 plate', 50, 'chaat_bhunja', 'LIVE', false, 5, 3),
  ('TEA_REGULAR', 'Tea (Regular)', '100ml cup', 15, 'express_chai', 'EXPRESS', false, 3, 4),
  ('PLAIN_SAMOSA', 'Plain Samosa', '1 pc', 15, 'halwai_fry', 'EXPRESS', false, 3, 5),
  ('SAMOSA_CHAAT', 'Samosa Chaat', '2 samosas', 50, 'chaat_bhunja', 'LIVE', false, 5, 6),
  ('BREAD_PAKODA', 'Bread Pakoda', '1 pc', 25, 'halwai_fry', 'EXPRESS', false, 3, 7),
  ('CHOLE_BHATURE', 'Chole Bhature', '2 bhaturas', 70, 'halwai_fry', 'LIVE', false, 3, 8),
  ('SPECIAL_TEA', 'Special Tea', '120ml kulhad', 25, 'express_chai', 'EXPRESS', false, 3, 9),
  ('MANCHURIAN', 'Manchurian Gravy', '6 balls', 70, 'wok_counter', 'LIVE', true, 3, 10),
  ('PERA', 'Pera', '100g / 4 pcs', 60, 'express_chai', 'EXPRESS', false, 2, 11)
on conflict (code) do nothing;

-- ---------- recipe BOM (qty per 1 serving, in material base unit) ----------
insert into public.recipe_bom (menu_item_id, material_id, qty_per_unit)
select mi.id, mm.id, v.qty
from (values
  ('PANI_PURI', 'PURIS', 6),
  ('PANI_PURI', 'POTATO', 40),
  ('PANI_PURI', 'CHANA', 20),
  ('PANI_PURI', 'IMLI', 20),
  ('PANI_PURI', 'GREENS', 10),
  ('PANI_PURI', 'CHAATMASALA', 2),
  ('PANI_PURI', 'LPG', 8),
  ('PANI_PURI', 'PLATE', 1),
  ('BHUNJA', 'BHUNJA', 100),
  ('BHUNJA', 'ONION', 15),
  ('BHUNJA', 'TOMATO', 10),
  ('BHUNJA', 'GREENS', 5),
  ('BHUNJA', 'CHAATMASALA', 2),
  ('BHUNJA', 'OIL', 3),
  ('BHUNJA', 'PLATE', 1),
  ('PAPRI_CHAAT', 'MAIDA', 30),
  ('PAPRI_CHAAT', 'OIL', 15),
  ('PAPRI_CHAAT', 'POTATO', 30),
  ('PAPRI_CHAAT', 'CURD', 70),
  ('PAPRI_CHAAT', 'IMLI', 12),
  ('PAPRI_CHAAT', 'SEV', 15),
  ('PAPRI_CHAAT', 'CHAATMASALA', 2),
  ('PAPRI_CHAAT', 'LPG', 8),
  ('PAPRI_CHAAT', 'PLATE', 1),
  ('TEA_REGULAR', 'MILK', 55),
  ('TEA_REGULAR', 'TEA', 3),
  ('TEA_REGULAR', 'SUGAR', 8),
  ('TEA_REGULAR', 'CHAIMASALA', 0.5),
  ('TEA_REGULAR', 'LPG', 5),
  ('TEA_REGULAR', 'CUP', 1),
  ('PLAIN_SAMOSA', 'MAIDA', 25),
  ('PLAIN_SAMOSA', 'OIL', 10),
  ('PLAIN_SAMOSA', 'POTATO', 45),
  ('PLAIN_SAMOSA', 'SPICES', 1.5),
  ('PLAIN_SAMOSA', 'GREENS', 3),
  ('PLAIN_SAMOSA', 'LPG', 5),
  ('PLAIN_SAMOSA', 'PLATE', 1),
  ('SAMOSA_CHAAT', 'MAIDA', 50),
  ('SAMOSA_CHAAT', 'OIL', 15),
  ('SAMOSA_CHAAT', 'POTATO', 80),
  ('SAMOSA_CHAAT', 'CHANA', 30),
  ('SAMOSA_CHAAT', 'CURD', 50),
  ('SAMOSA_CHAAT', 'IMLI', 12),
  ('SAMOSA_CHAAT', 'SEV', 12),
  ('SAMOSA_CHAAT', 'CHAATMASALA', 2),
  ('SAMOSA_CHAAT', 'PLATE', 1),
  ('BREAD_PAKODA', 'BREAD', 1),
  ('BREAD_PAKODA', 'BESAN', 35),
  ('BREAD_PAKODA', 'POTATO', 30),
  ('BREAD_PAKODA', 'OIL', 14),
  ('BREAD_PAKODA', 'SPICES', 1),
  ('BREAD_PAKODA', 'GREENS', 5),
  ('BREAD_PAKODA', 'LPG', 5),
  ('BREAD_PAKODA', 'PLATE', 1),
  ('CHOLE_BHATURE', 'MAIDA', 130),
  ('CHOLE_BHATURE', 'CURD', 15),
  ('CHOLE_BHATURE', 'OIL', 45),
  ('CHOLE_BHATURE', 'CHANA', 70),
  ('CHOLE_BHATURE', 'ONION', 25),
  ('CHOLE_BHATURE', 'TOMATO', 25),
  ('CHOLE_BHATURE', 'SPICES', 5),
  ('CHOLE_BHATURE', 'LPG', 25),
  ('CHOLE_BHATURE', 'PLATE', 1),
  ('SPECIAL_TEA', 'MILK', 75),
  ('SPECIAL_TEA', 'TEA', 3.5),
  ('SPECIAL_TEA', 'SUGAR', 10),
  ('SPECIAL_TEA', 'CHAIMASALA', 1),
  ('SPECIAL_TEA', 'LPG', 6),
  ('SPECIAL_TEA', 'KULHAD', 1),
  ('MANCHURIAN', 'VEG', 150),
  ('MANCHURIAN', 'MAIDA', 20),
  ('MANCHURIAN', 'CORNFLOUR', 20),
  ('MANCHURIAN', 'OIL', 35),
  ('MANCHURIAN', 'SAUCES', 40),
  ('MANCHURIAN', 'ONION', 20),
  ('MANCHURIAN', 'GREENS', 8),
  ('MANCHURIAN', 'LPG', 18),
  ('MANCHURIAN', 'PLATE', 1),
  ('PERA', 'KHOYA', 70),
  ('PERA', 'SUGAR', 25),
  ('PERA', 'CHAIMASALA', 0.5),
  ('PERA', 'MILK', 10),
  ('PERA', 'LPG', 8),
  ('PERA', 'PLATE', 1)
) as v(item_code, material_code, qty)
join public.menu_items mi on mi.code = v.item_code
join public.materials_master mm on mm.code = v.material_code
on conflict (menu_item_id, material_id) do nothing;

-- ---------- integrity check ----------
do $$
begin
  if (select count(*) from public.assets_capex) <> 24 then raise exception 'expected 24 assets'; end if;
  if (select sum(total_cost) from public.assets_capex) <> 235000 then raise exception 'assets must total 235000'; end if;
  if (select count(*) from public.materials_master) <> 28 then raise exception 'expected 28 materials'; end if;
  if (select count(*) from public.menu_items) <> 11 then raise exception 'expected 11 menu items'; end if;
  if (select count(*) from public.recipe_bom) <> 84 then raise exception 'expected 84 BOM lines'; end if;
  if (select sum(monthly_amount) from public.fixed_costs) <> 91000 then raise exception 'fixed costs must total 91000'; end if;
end $$;

-- ---------- owner allowlist ----------
insert into public.app_users (email, role, display_name, is_active) values
  ('biterushh@gmail.com', 'owner', 'Bite Rushh Owner', true)
on conflict (email) do update
  set role = 'owner',
      is_active = true;

commit;

-- Additional staff accounts can be allowlisted after creating them in Supabase Auth:
-- insert into public.app_users (email, role) values ('counter@example.com', 'pos');
