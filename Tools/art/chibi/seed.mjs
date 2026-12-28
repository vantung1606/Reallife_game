// Writes Database/Seeds/0018_chibi_people.sql and 0025_vip_fashion.sql from the tables of the client (people/look.ts, people/wardrobe.ts, people/collections.ts).
// A seed that a database has seen can never change: once 0025 is out, new VIP pieces go into a new file.
// node Tools/art/chibi/seed.mjs      WebClient/tests/people.test.ts makes sure that both stay the same.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url)), web = `${root}WebClient`;
const { createServer } = await import(pathToFileURL(createRequire(`${web}/package.json`).resolve('vite')).href);
const vite = await createServer({ root: web, configFile: false, logLevel: 'error', server: { middlewareMode: true, watch: null }, optimizeDeps: { noDiscovery: true } });
const { PARAMETERS, DYES } = await vite.ssrLoadModule('/src/people/look.ts'), { GARMENTS, HAIR, itemCode } = await vite.ssrLoadModule('/src/people/wardrobe.ts'), { COLLECTIONS } = await vite.ssrLoadModule('/src/people/collections.ts'); await vite.close();

const text = s => `'${s.replaceAll("'", "''")}'`, list = all => `ARRAY[${all.map(q => (typeof q === 'number' ? q : text(q))).join(',')}]`;
const dyed = name => { const i = DYES.findIndex(d => d[0] === name); if (i < 0) throw new Error(name); return i; }, cut = code => { const i = HAIR.findIndex(h => h.code === code); if (i < 0) throw new Error(code); return i; };
/** All colors of some garments. */
const all = (...codes) => codes.flatMap(c => { const q = GARMENTS.find(g => g.code === c); if (!q) throw new Error(c); return q.hues.map((_, i) => itemCode(q, i)); });

const parameters = PARAMETERS.map(p => `(${[text(p.key), text(p.category), text(p.unit), p.min, p.max, p.usual, p.step].join(',')})`).join(',\n');
const clothes = GARMENTS.filter(q => q.way !== 'vip').flatMap(q => q.hues.map((hue, i) => `(${[text(itemCode(q, i)), text(q.slot), text(`${q.name} ${hue[0]}`), q.price, q.way === 'free', q.way === 'shop'].join(',')},'final')`)).join(',\n');

/** What somebody paid for or earned before, and what it is now: never worth less. */
const NOW = {
  fit_f14: ['ao_vest-3', 'ao_vest-1', 'ao_vest-2'], fit_m02: ['ao_vest-1', 'ao_vest-2', 'ao_vest-3'], fit_m10: ['ao_vest-3', 'ao_vest-1', 'ao_vest-2'],
  fit_f15: ['y_ta-1', 'mu_y_ta-1'], fit_f16: ['bac_si-1', 'y_ta-2'], fit_m19: ['bac_si-1', 'dau_bep-1'], fit_f17: ['dau_bep-1', 'mu_dau_bep-1'],
  fit_f18: ['canh_sat-1', 'mu_canh_sat-1'], fit_m20: ['canh_sat-1', 'mu_canh_sat-1'], fit_m24: ['canh_sat-1', 'mu_canh_sat-1'],
  fit_m17: ['cong_nhan-1', 'mu_bao_ho-1'], fit_m18: ['cong_nhan-2', 'mu_bao_ho-2'], fit_m23: ['balo_gau-1']
};
const price = code => GARMENTS.flatMap(q => q.hues.map((_, i) => [itemCode(q, i), q.price])).find(q => q[0] === code)[1];
const WORTH = { fit_f14: 160000, fit_m02: 160000, fit_m10: 160000, fit_f15: 60000, fit_f16: 90000, fit_m19: 90000, fit_f17: 55000, fit_f18: 70000, fit_m20: 70000, fit_m24: 70000, fit_m17: 65000, fit_m18: 65000, fit_m23: 45000 };
for (const [old, items] of Object.entries(NOW)) if (items.reduce((s, c) => s + price(c), 0) < WORTH[old]) throw new Error(`${old} would lose its worth`);

const men = HAIR.flatMap((h, i) => (h.of !== 'girl' && h.code !== 'toc_ong' ? [i] : [])), women = HAIR.flatMap((h, i) => (h.of !== 'boy' && h.code !== 'toc_ong' ? [i] : [])), buns = HAIR.flatMap((h, i) => (/bui/.test(h.code) ? [i] : [])); if (!buns.length) throw new Error('No buns');
// How people dress in the streets: no uniforms, no wings, nothing for the bed.
const HER = { top: all('ao_thun', 'ao_thun_tim', 'ao_thun_meo', 'ao_so_mi', 'ao_so_mi_ngan', 'ao_len', 'ao_len_tim', 'hoodie', 'ao_khoac_jean', 'ao_yem', 'ao_yem', 'ao_polo'), bottom: all('quan_jean', 'quan_short_jean', 'chan_vay_xoe', 'chan_vay_xep_ly', 'chan_vay_dai', 'chan_vay_dai', 'quan_yem', 'quan_dai', 'quan_jogger'), dress: all('dam_hoa', 'dam_hoa', 'dam_hai_day', 'ao_dai', 'nong_dan', 'the_thao'), shoes: all('giay_the_thao', 'giay_co_cao', 'giay_vai', 'giay_bup_be', 'giay_bup_be', 'dep'), hat: all('non_la', 'mu_rom', 'mu_len', 'mu_beret', 'no_cai', 'hoa_cai', 'mu_luoi_trai') };
const HIM = { top: all('ao_thun', 'ao_thun_sao', 'ao_thun_meo', 'ao_polo', 'ao_polo', 'ao_so_mi', 'ao_so_mi', 'ao_so_mi_ngan', 'ao_len', 'hoodie', 'ao_khoac_jean', 'ao_bomber', 'ao_vest'), bottom: all('quan_jean', 'quan_jean', 'quan_dai', 'quan_jogger', 'quan_short', 'quan_yem'), dress: all('nong_dan', 'the_thao'), shoes: all('giay_the_thao', 'giay_the_thao', 'giay_co_cao', 'giay_vai', 'giay_tay', 'dep'), hat: all('non_la', 'mu_rom', 'mu_luoi_trai', 'mu_luoi_trai', 'mu_len') };
const OLD = { herTop: all('ao_ba_ba', 'ao_ba_ba', 'ao_len', 'ao_so_mi'), herBottom: all('quan_dai', 'chan_vay_dai'), himTop: all('ao_ba_ba', 'ao_so_mi', 'ao_so_mi_ngan', 'ao_len', 'ao_polo'), himBottom: all('quan_dai'), shoes: all('dep', 'giay_vai', 'dep_to_ong'), hat: all('non_la', 'non_la', 'mu_len', 'mu_beret') };
const either = (salt, her, him) => `CASE WHEN f THEN pg_temp.one(${list(her)}, k, ${text(salt)}) ELSE pg_temp.one(${list(him)}, k, ${text(salt)}) END`, soft = (key, much) => `${text(key)}, round(((pg_temp.draw(k, ${text(`${key}1`)}) + pg_temp.draw(k, ${text(`${key}2`)}) - 1) * ${much})::numeric, 2)`, within = (key, value) => { const p = PARAMETERS.find(q => q.key === key); return `least(${p.max}, greatest(${p.min}, ${value}))`; };

const sql = `-- Everybody becomes small and round. Written by Tools/art/chibi/seed.mjs from WebClient/src/people/look.ts and wardrobe.ts.
CREATE FUNCTION pg_temp.draw(k text, salt text) RETURNS float8 LANGUAGE sql IMMUTABLE AS $$ SELECT ((get_byte(h, 0) * 65536 + get_byte(h, 1) * 256 + get_byte(h, 2)) / 16777216.0)::float8 FROM (SELECT decode(md5(k || '/' || salt), 'hex') AS h) x $$;
CREATE FUNCTION pg_temp.one(list anyarray, k text, salt text) RETURNS anyelement LANGUAGE sql IMMUTABLE AS $$ SELECT list[1 + floor(pg_temp.draw(k, salt) * array_length(list, 1))::int] $$;

-- What can be chosen about a person.
DELETE FROM appearance_parameters;
INSERT INTO appearance_parameters(key, category, unit, min_value, max_value, default_value, step) VALUES
${parameters};

-- What there is to wear. The clothes of before stay in the books of their owners, but nobody can put them on any more.
UPDATE clothing_items SET is_starter = false, for_sale = false, asset_status = 'missing';
INSERT INTO clothing_items(code, slot, name, reference_price, is_starter, for_sale, asset_status) VALUES
${clothes}
ON CONFLICT (code) DO UPDATE SET slot = excluded.slot, name = excluded.name, reference_price = excluded.reference_price, is_starter = excluded.is_starter, for_sale = excluded.for_sale, asset_status = excluded.asset_status;

-- A face, hair and build drawn from a key, so the same person always comes out. Height, weight and color of the skin stay as they were.
CREATE FUNCTION pg_temp.chibi(k text, f boolean, old boolean, before jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'face.shape', floor(pg_temp.draw(k, 'shape') * 8)::int, 'face.eye_style', floor(pg_temp.draw(k, 'eyes') * 10)::int, 'eyes.iris', pg_temp.one(ARRAY[0,0,0,0,1,1,1,1,1,2,2,3,3,4,5,6,7,10], k, 'iris'),
    'face.lash_style', CASE WHEN f THEN floor(pg_temp.draw(k, 'lash') * 5)::int ELSE 0 END, 'face.brow_style', CASE WHEN f THEN pg_temp.one(ARRAY[0,1,2,4,5,5,7], k, 'brow') ELSE pg_temp.one(ARRAY[1,3,3,6,7,0], k, 'brow') END, 'face.mouth_style', pg_temp.one(ARRAY[0,0,0,1,1,2,3,3,4,5,6], k, 'mouth'),
    ${soft('face.eye_size', 0.7)}, ${soft('face.eye_spacing', 0.6)}, ${soft('face.eye_tilt', 0.7)}, ${soft('face.eye_height', 0.6)}, ${soft('face.brow_height', 0.6)}, ${soft('face.mouth_width', 0.6)}, ${soft('face.nose_size', 0.8)}, ${soft('face.ear_size', 0.7)})
  || jsonb_build_object(
    'skin.tone', ${within('skin.tone', "round(coalesce((before->>'skin.tone')::numeric, 0.25), 2)")}, 'skin.blush', round((0.25 + pg_temp.draw(k, 'blush') * 0.5)::numeric, 2), 'skin.freckles', CASE WHEN pg_temp.draw(k, 'freckles') < 0.08 THEN 0.7 ELSE 0 END,
    'hair.style', CASE WHEN f AND old THEN pg_temp.one(${list(buns)}, k, 'hair') WHEN f THEN pg_temp.one(${list(women)}, k, 'hair') WHEN old THEN pg_temp.one(${list([cut('toc_ong'), cut('toc_ong'), cut('toc_cua'), cut('toc_chai_nguoc')])}, k, 'hair') ELSE pg_temp.one(${list(men)}, k, 'hair') END,
    'hair.dye', CASE WHEN old THEN pg_temp.one(${list([dyed('Bạc'), dyed('Bạc'), dyed('Xám khói')])}, k, 'dye') WHEN pg_temp.draw(k, 'bright') < 0.1 THEN pg_temp.one(${list(['Vàng nắng', 'Cam', 'Hung đỏ', 'Hồng đậm', 'Oải hương', 'Xanh dương', 'Bạc hà'].map(dyed))}, k, 'dye') ELSE pg_temp.one(${list(['Đen', 'Đen', 'Đen', 'Nâu đen', 'Nâu đen', 'Hạt dẻ', 'Hạt dẻ', 'Nâu', 'Nâu', 'Nâu sáng', 'Mật ong'].map(dyed))}, k, 'dye') END,
    'hair.tips', 0, 'hair.ribbon', floor(pg_temp.draw(k, 'ribbon') * 10)::int,
    'body.height_cm', ${within('body.height_cm', "round(coalesce((before->>'body.height_cm')::numeric, CASE WHEN f THEN 160 ELSE 171 END))")}, 'body.weight_kg', ${within('body.weight_kg', "round(coalesce((before->>'body.weight_kg')::numeric, CASE WHEN f THEN 51 ELSE 64 END))")}, 'body.head_ratio', round((0.96 + pg_temp.draw(k, 'head') * 0.08)::numeric, 2)) $$;
-- What somebody wears from one day to the next.
CREATE FUNCTION pg_temp.dressed(k text, f boolean, old boolean) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN old THEN ARRAY[${either('top', OLD.herTop, OLD.himTop)}, ${either('bottom', OLD.herBottom, OLD.himBottom)}, pg_temp.one(${list(OLD.shoes)}, k, 'shoes')]
      WHEN pg_temp.draw(k, 'whole') < CASE WHEN f THEN 0.36 ELSE 0.16 END THEN ARRAY[${either('dress', HER.dress, HIM.dress)}, ${either('shoes', HER.shoes, HIM.shoes)}]
      ELSE ARRAY[${either('top', HER.top, HIM.top)}, ${either('bottom', HER.bottom, HIM.bottom)}, ${either('shoes', HER.shoes, HIM.shoes)}] END
    || CASE WHEN pg_temp.draw(k, 'hatted') >= CASE WHEN f THEN 0.3 ELSE 0.24 END THEN '{}'::text[] WHEN old THEN ARRAY[pg_temp.one(${list(OLD.hat)}, k, 'hat')] ELSE ARRAY[${either('hat', HER.hat, HIM.hat)}] END
    || CASE WHEN pg_temp.draw(k, 'glasses') < CASE WHEN old THEN 0.45 ELSE 0.14 END THEN ARRAY[pg_temp.one(${list(all('kinh_tron', 'kinh_vuong'))}, k, 'frame')] ELSE '{}'::text[] END
    || CASE WHEN pg_temp.draw(k, 'bag') < 0.2 THEN ARRAY[pg_temp.one(${list(all('tui_cheo', 'balo', 'gui_tre'))}, k, 'which')] ELSE '{}'::text[] END
    || CASE WHEN pg_temp.draw(k, 'scarf') < 0.08 THEN ARRAY[pg_temp.one(${list(all('khan_ran', 'khan_quang'))}, k, 'scarves')] ELSE '{}'::text[] END $$;

-- The people of the city, by their number, so they are the same in every copy of it.
UPDATE npc_profiles n SET appearance = pg_temp.chibi(p.k, p.f, p.old, n.appearance), clothing = pg_temp.dressed(p.k, p.f, p.old)
FROM (SELECT id, coalesce(arrival::text, name) AS k, gender <> 'male' AS f, coalesce((appearance->>'skin.ageing')::numeric, 0) > 0.74 AS old FROM npc_profiles) p WHERE p.id = n.id;

-- The players: everything that is free, and something of the same worth for what they had paid for or earned.
INSERT INTO character_clothing(character_id, item_code) SELECT c.id, i.code FROM characters c CROSS JOIN clothing_items i WHERE i.is_starter ON CONFLICT DO NOTHING;
CREATE TEMP TABLE now_worn(old text PRIMARY KEY, items text[] NOT NULL) ON COMMIT DROP;
INSERT INTO now_worn VALUES
${Object.entries(NOW).map(([o, items]) => `(${text(o)}, ${list(items)})`).join(',\n')};
INSERT INTO character_clothing(character_id, item_code) SELECT DISTINCT o.character_id, i FROM character_clothing o JOIN now_worn n ON n.old = o.item_code CROSS JOIN unnest(n.items) i ON CONFLICT DO NOTHING;
UPDATE character_appearances a SET parameters = pg_temp.chibi(c.id::text, c.display_gender <> 'male', coalesce((a.parameters->>'skin.ageing')::numeric, 0) > 0.8 OR c.age >= 65, a.parameters) FROM characters c WHERE c.id = a.character_id;
-- One outfit remains, the one they stand in; the lists of before are kept in earlier_looks.
CREATE TEMP TABLE worn_before ON COMMIT DROP AS SELECT o.character_id, min(n.old) AS old FROM character_outfits o JOIN character_outfit_items i ON i.outfit_id = o.id JOIN now_worn n ON n.old = i.item_code WHERE o.is_equipped GROUP BY o.character_id;
DELETE FROM character_outfits;
INSERT INTO character_outfits(character_id, name, is_equipped) SELECT id, 'Mặc hằng ngày', true FROM characters;
CREATE TEMP TABLE worn_now ON COMMIT DROP AS SELECT DISTINCT o.id AS outfit_id, o.character_id, i AS item_code FROM character_outfits o JOIN characters c ON c.id = o.character_id LEFT JOIN worn_before b ON b.character_id = c.id LEFT JOIN now_worn n ON n.old = b.old
CROSS JOIN LATERAL unnest(CASE WHEN n.items[1] LIKE 'ao\\_vest%' THEN ARRAY[n.items[1], 'quan_dai-1', 'giay_tay-1'] WHEN n.items[1] LIKE 'balo%' THEN ARRAY['nong_dan-1', 'ung-1', n.items[1]] WHEN n.items IS NOT NULL THEN array_append((SELECT array_agg(q.code) FROM clothing_items q WHERE q.code = ANY(n.items) AND NOT (q.slot = 'dress' AND q.code <> n.items[1])), 'giay_the_thao-1')
  ELSE pg_temp.dressed(c.id::text, c.display_gender <> 'male', c.age >= 65) END) i;
-- What they stand in belongs to them, also where others have to buy it.
INSERT INTO character_clothing(character_id, item_code) SELECT character_id, item_code FROM worn_now ON CONFLICT DO NOTHING;
INSERT INTO character_outfit_items(outfit_id, character_id, item_code) SELECT outfit_id, character_id, item_code FROM worn_now;
`;
writeFileSync(`${root}Database/Seeds/0018_chibi_people.sql`, sql); console.log(`${PARAMETERS.length} parameters, ${clothes.split('\n').length} clothes, ${(sql.length / 1024).toFixed(0)} KB`);

// VIP fashion. A garment that only limited collections have is sold as long as they are.
const vip = GARMENTS.filter(q => q.way === 'vip'), until = q => { const all = COLLECTIONS.filter(c => c.items.some(i => i.startsWith(`${q.code}-`))); return all.length && all.every(c => c.until) ? all.map(c => c.until).sort().at(-1) : null; }, day = d => (d ? text(d) : 'NULL');
writeFileSync(`${root}Database/Seeds/0025_vip_fashion.sql`, `-- VIP pieces and collections. Written by Tools/art/chibi/seed.mjs from WebClient/src/people/wardrobe.ts and collections.ts.
INSERT INTO clothing_items(code, slot, name, reference_price, vip, sold_until, asset_status) VALUES
${vip.flatMap(q => q.hues.map((hue, i) => `(${[text(itemCode(q, i)), text(q.slot), text(`${q.name} ${hue[0]}`), q.price, true, day(until(q))].join(',')},'final')`)).join(',\n')};
INSERT INTO fashion_collections(code, name, about, rarity, style, worn_by, sold_until, sort_order) VALUES
${COLLECTIONS.map((c, i) => `(${[text(c.code), text(c.name), text(c.about), text(c.rarity), text(c.style), text(c.of), day(c.until), i + 1].join(',')})`).join(',\n')};
INSERT INTO fashion_collection_items(collection_code, item_code, sort_order) VALUES
${COLLECTIONS.flatMap(c => c.items.map((item, i) => `(${[text(c.code), text(item), i + 1].join(',')})`)).join(',\n')};
`);
