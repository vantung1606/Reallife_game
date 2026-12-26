import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import type { Api, Parameter } from '../net/api';
import {
  BAGS,
  BANG_STYLES,
  BOTTOMS,
  defaultChibiStyle,
  DRESSES,
  EXPRESSIONS,
  EYE_COLORS,
  FABRIC_COLORS,
  GLASSES,
  HAIR_ACCS,
  HAIR_COLORS,
  HAIR_STYLES,
  HATS,
  PREVIEW_ANIMS,
  SHOES,
  TOPS,
  type ChibiAnim,
  type ChibiExpression,
  type ChibiStyle,
} from '../people/chibi-style';
import { renderChibiThumb } from '../people/chibi-thumbs';
import { sexOf, type CharacterLook, type Gender } from '../people/look';
import { BUILDS, LABELS } from './labels';

const TABS = [
  ['face', 'Khuôn mặt'],
  ['hair', 'Tóc'],
  ['wear', 'Trang phục'],
  ['body', 'Vóc dáng'],
] as const;

const FIRST: Record<'female' | 'male', string> = { female: 'fit_f04', male: 'fit_m05' };
const SIZES = {
  female: { 'body.height_cm': 160, 'body.weight_kg': 51 },
  male: { 'body.height_cm': 171, 'body.weight_kg': 65 },
};
const FACE_KEYS = [
  'skin.tone',
  'face.eye_size',
  'face.eye_spacing',
  'face.eye_tilt',
  'face.eye_height',
  'face.eyelid',
  'face.brow_height',
  'face.brow_thickness',
  'face.brow_angle',
  'face.nose_width',
  'face.mouth_width',
  'face.mouth_corner',
  'skin.freckles',
] as const;
const BODY_KEYS = [
  'body.height_cm',
  'body.weight_kg',
  'body.head_ratio',
  'body.shoulder_ratio',
  'body.waist_ratio',
  'body.hip_ratio',
  'body.leg_ratio',
] as const;

const kindOf = (g: Gender) => (g === 'male' ? 'male' : 'female');
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)]!;

function ThumbCard({
  cacheKey,
  label,
  active,
  look,
  style,
  focus,
  onClick,
}: {
  cacheKey: string;
  label: string;
  active: boolean;
  look: CharacterLook;
  style: ChibiStyle;
  focus: 'head' | 'body' | 'hat' | 'shoes' | 'bag';
  onClick: () => void;
}) {
  const src = useMemo(() => renderChibiThumb(cacheKey, look, style, focus), [cacheKey, focus]);
  return (
    <button type="button" class="cc-card" role="radio" aria-checked={active} onClick={onClick} title={label}>
      {src ? <img src={src} alt={label} loading="lazy" /> : <span class="cc-ph">{label}</span>}
      <small>{label}</small>
    </button>
  );
}

function ColorRow({ label, colors, value, onPick }: { label: string; colors: readonly string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div class="cc-group">
      <h3>{label}</h3>
      <div class="cc-swatches" role="radiogroup" aria-label={label}>
        {colors.map(c => (
          <button
            type="button"
            key={c}
            role="radio"
            aria-checked={value.toLowerCase() === c.toLowerCase()}
            class="cc-swatch"
            style={{ background: c }}
            onClick={() => onPick(c)}
            aria-label={c}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Premium Cozy Farming 3D Chibi Character Creator — backed by real `chibi_base_body.glb`
 * mesh, 10 layered hairstyles, modular conforming outfits, real 3D Chibi thumbnails,
 * 360° orbit camera, 8 live expressions & 7 animation previews.
 */
export function Creator({
  game,
  api,
  starters,
  onDone,
  onCancel,
}: {
  game: Game;
  api: Api;
  starters: string[];
  onDone: (id: string) => void;
  onCancel?: () => void;
}) {
  const [parameters, setParameters] = useState<Parameter[]>([]);
  const [gender, setGender] = useState<Gender>('female');
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('face');
  const [values, setValues] = useState<Record<string, number>>({});
  const [items, setItems] = useState([FIRST.female]);
  const [style, setStyle] = useState<ChibiStyle>(() => defaultChibiStyle({ gender: 'female', appearance: {}, items: [FIRST.female] }));
  const [expr, setExpr] = useState<ChibiExpression>('calm');
  const [anim, setAnim] = useState<ChibiAnim>('idle');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const look: CharacterLook = useMemo(() => ({ gender, appearance: values, items }), [gender, values, items]);
  const [readyThumbs, setReadyThumbs] = useState(0);

  useEffect(() => {
    api.parameters().then(
      p => {
        setParameters(p);
        setValues({ ...Object.fromEntries(p.map(k => [k.key, k.default])), ...SIZES.female, 'face.person': 1, 'skin.tone': 0.35 });
      },
      e => setError(e.message),
    );
  }, []);

  useEffect(() => {
    if (!parameters.length) return;
    void game.showStudio(look, tab === 'face' || tab === 'hair', style).then(() => setReadyThumbs(n => n + 1));
  }, [look, style, tab, parameters]);

  useEffect(() => {
    game.setStudioExpression(expr);
  }, [expr]);
  useEffect(() => {
    game.setStudioAnim(anim);
  }, [anim]);

  const set = (more: Record<string, number>) => setValues(v => ({ ...v, ...more }));
  const patchStyle = (more: Partial<ChibiStyle>) => setStyle(s => ({ ...s, ...more }));

  const chooseGender = (g: Gender) => {
    const nextItem = FIRST[kindOf(g)];
    setGender(g);
    setItems([nextItem]);
    set({ ...SIZES[kindOf(g)], 'face.person': 1 });
    setStyle(defaultChibiStyle({ gender: g, appearance: values, items: [nextItem] }));
  };

  const surprise = () => {
    const fits = game.pack.clothes.filter(c => c.sex === sexOf(gender) && starters.includes(c.code));
    if (fits.length) setItems([pick(fits).code]);
    const nextHair = pick(HAIR_STYLES).id;
    const nextDress = gender === 'male' ? 'none' : Math.random() > 0.45 ? pick(DRESSES).id : 'none';
    patchStyle({
      hairStyle: nextHair,
      bangStyle: pick(BANG_STYLES).id,
      hairColor: pick(HAIR_COLORS),
      hairAcc: pick(HAIR_ACCS).id,
      dress: nextDress,
      dressColor: pick(FABRIC_COLORS),
      top: pick(TOPS).id,
      topColor: pick(FABRIC_COLORS),
      bottom: pick(BOTTOMS).id,
      bottomColor: pick(FABRIC_COLORS),
      shoes: pick(SHOES).id,
      shoeColor: pick(['#fffdf9', '#5e4030', '#34476b', '#f2a1b4']),
      hat: Math.random() > 0.6 ? pick(HATS).id : 'none',
      hatColor: pick(['#ebd09b', '#ff8da1', '#3b74c2', '#52ab82']),
      glasses: Math.random() > 0.78 ? pick(GLASSES).id : 'none',
      bag: Math.random() > 0.7 ? pick(BAGS).id : 'none',
      eyeColorIndex: Math.floor(Math.random() * EYE_COLORS.length),
      blush: +(0.35 + Math.random() * 0.45).toFixed(2),
    });
    set({
      'skin.tone': +(0.18 + Math.random() * 0.42).toFixed(2),
      'face.eye_size': +((Math.random() - 0.5) * 0.5).toFixed(2),
      'body.head_ratio': +(0.96 + Math.random() * 0.08).toFixed(2),
    });
  };

  const save = async (e: Event) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget as HTMLFormElement);
    setBusy(true);
    setError('');
    try {
      const c = await api.createCharacter({
        name: String(f.get('name')).trim(),
        age: Number(f.get('age')),
        displayGender: gender,
        appearance: values,
      });
      await api.wear(c.character.id, 'Mặc hằng ngày', items);
      game.persistChibiStyle(c.character.id, gender, items[0] ?? 'default', style);
      onDone(c.character.id);
    } catch (x) {
      setError((x as Error).message);
      setBusy(false);
    }
  };

  const slidersFor = (keys: readonly string[]) =>
    keys
      .map(k => parameters.find(p => p.key === k))
      .filter((p): p is Parameter => !!p);

  const thumbBaseStyle = useMemo(
    () => ({ ...style, hat: 'none' as const, glasses: 'none' as const }),
    [style.hairColor, style.top, style.topColor, style.dress, style.dressColor, style.bottom, style.bottomColor, style.eyeColorIndex],
  );

  return (
    <>
      <div class="cc-stage-bar" aria-label="Điều khiển góc nhìn và thử biểu cảm">
        <div class="cc-pill-row">
          <span class="cc-hint">Kéo xoay 360° • Cuộn zoom</span>
          {([['front', 'Trước'], ['threeQuarter', '3/4'], ['side', 'Bên'], ['back', 'Sau']] as const).map(([v, lbl]) => (
            <button type="button" key={v} onClick={() => game.setStudioView(v)}>
              {lbl}
            </button>
          ))}
        </div>
        <div class="cc-pill-row">
          {EXPRESSIONS.map(e => (
            <button type="button" key={e.id} aria-pressed={expr === e.id} onClick={() => setExpr(e.id)}>
              {e.label}
            </button>
          ))}
        </div>
        <div class="cc-pill-row">
          {PREVIEW_ANIMS.map(a => (
            <button type="button" key={a.id} aria-pressed={anim === a.id} onClick={() => setAnim(a.id)}>
              {a.label}
            </button>
          ))}
        </div>
      </div>

      <section class="creator" aria-label="Tạo nhân vật">
        <header>
          <h2>Tạo nhân vật</h2>
          <button type="button" onClick={surprise}>Ngẫu nhiên</button>
        </header>

        <div class="choice" role="radiogroup" aria-label="Dáng người">
          {([['female', 'Nữ'], ['male', 'Nam'], ['unspecified', 'Không nêu']] as const).map(([g, n]) => (
            <button type="button" key={g} role="radio" aria-checked={gender === g} onClick={() => chooseGender(g)}>
              {n}
            </button>
          ))}
        </div>

        <div class="tabs" role="tablist">
          {TABS.map(([k, n]) => (
            <button type="button" key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {n}
            </button>
          ))}
        </div>

        <div class="fields" key={`${tab}_${readyThumbs > 0 ? 1 : 0}`}>
          {tab === 'face' && (
            <>
              <div class="cc-group">
                <h3>Màu mắt</h3>
                <div class="cc-swatches" role="radiogroup" aria-label="Màu mắt">
                  {EYE_COLORS.map((ec, i) => (
                    <button
                      type="button"
                      key={ec.label}
                      role="radio"
                      aria-checked={style.eyeColorIndex === i}
                      class="cc-swatch"
                      title={ec.label}
                      style={{ background: `radial-gradient(circle at 35% 35%, ${ec.glow}, ${ec.light} 45%, ${ec.dark})` }}
                      onClick={() => {
                        patchStyle({ eyeColorIndex: i });
                        set({ 'eyes.color': +(i / (EYE_COLORS.length - 1)).toFixed(2) });
                      }}
                    />
                  ))}
                </div>
              </div>
              <label class="slider">
                <span>Má hồng</span>
                <output>{Math.round(style.blush * 100)}%</output>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={style.blush}
                  onInput={e => patchStyle({ blush: Number((e.currentTarget as HTMLInputElement).value) })}
                />
              </label>
              {slidersFor(FACE_KEYS).map(p => (
                <label class={`slider ${p.key.replace('.', '-')}`} key={p.key}>
                  <span>{LABELS[p.key] ?? p.key}</span>
                  <output>{Number(values[p.key] ?? p.default).toFixed(2)}</output>
                  <input
                    type="range"
                    min={p.min}
                    max={p.max}
                    step={p.step}
                    value={values[p.key] ?? p.default}
                    onInput={e => set({ [p.key]: Number((e.currentTarget as HTMLInputElement).value) })}
                  />
                </label>
              ))}
            </>
          )}

          {tab === 'hair' && (
            <>
              <div class="cc-group">
                <h3>Kiểu tóc ({HAIR_STYLES.length} mẫu)</h3>
                <div class="cc-grid" role="radiogroup" aria-label="Kiểu tóc">
                  {HAIR_STYLES.map(h => (
                    <ThumbCard
                      key={h.id}
                      cacheKey={`hair_${gender}_${h.id}_${style.bangStyle}_${style.hairColor}`}
                      label={h.label}
                      active={style.hairStyle === h.id}
                      look={look}
                      style={{ ...thumbBaseStyle, hairStyle: h.id }}
                      focus="head"
                      onClick={() => {
                        patchStyle({ hairStyle: h.id });
                        set({ 'hair.style': HAIR_STYLES.indexOf(h) });
                      }}
                    />
                  ))}
                </div>
              </div>
              <div class="cc-group">
                <h3>Kiểu mái</h3>
                <div class="cc-chips">
                  {BANG_STYLES.map(b => (
                    <button type="button" key={b.id} aria-pressed={style.bangStyle === b.id} onClick={() => patchStyle({ bangStyle: b.id })}>
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
              <ColorRow
                label="Màu tóc"
                colors={HAIR_COLORS}
                value={style.hairColor}
                onPick={c => {
                  patchStyle({ hairColor: c });
                  set({ 'hair.color_hue': HAIR_COLORS.indexOf(c) * 28 });
                }}
              />
              <div class="cc-group">
                <h3>Phụ kiện tóc</h3>
                <div class="cc-chips">
                  {HAIR_ACCS.map(a => (
                    <button type="button" key={a.id} aria-pressed={style.hairAcc === a.id} onClick={() => patchStyle({ hairAcc: a.id })}>
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'wear' && (
            <>
              <div class="cc-group">
                <h3>Bộ váy / Yếm</h3>
                <div class="cc-grid" role="radiogroup" aria-label="Bộ váy">
                  {DRESSES.map(d => (
                    <ThumbCard
                      key={d.id}
                      cacheKey={`dress_${gender}_${d.id}_${style.dressColor}_${style.top}_${style.topColor}_${style.bottom}_${style.bottomColor}`}
                      label={d.label}
                      active={style.dress === d.id}
                      look={look}
                      style={{ ...style, dress: d.id }}
                      focus="body"
                      onClick={() => patchStyle({ dress: d.id })}
                    />
                  ))}
                </div>
              </div>
              {style.dress !== 'none' ? (
                <ColorRow label="Màu váy / yếm" colors={FABRIC_COLORS} value={style.dressColor} onPick={c => patchStyle({ dressColor: c })} />
              ) : (
                <>
                  <div class="cc-group">
                    <h3>Áo</h3>
                    <div class="cc-chips">
                      {TOPS.map(t => (
                        <button type="button" key={t.id} aria-pressed={style.top === t.id} onClick={() => patchStyle({ top: t.id })}>
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ColorRow label="Màu áo" colors={FABRIC_COLORS} value={style.topColor} onPick={c => patchStyle({ topColor: c })} />
                  <div class="cc-group">
                    <h3>Quần / Chân váy</h3>
                    <div class="cc-chips">
                      {BOTTOMS.map(b => (
                        <button type="button" key={b.id} aria-pressed={style.bottom === b.id} onClick={() => patchStyle({ bottom: b.id })}>
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ColorRow label="Màu quần / váy" colors={FABRIC_COLORS} value={style.bottomColor} onPick={c => patchStyle({ bottomColor: c })} />
                </>
              )}
              <div class="cc-group">
                <h3>Giày dép</h3>
                <div class="cc-grid" role="radiogroup" aria-label="Giày">
                  {SHOES.map(sh => (
                    <ThumbCard
                      key={sh.id}
                      cacheKey={`shoe_${sh.id}_${style.shoeColor}`}
                      label={sh.label}
                      active={style.shoes === sh.id}
                      look={look}
                      style={{ ...style, shoes: sh.id }}
                      focus="shoes"
                      onClick={() => patchStyle({ shoes: sh.id })}
                    />
                  ))}
                </div>
              </div>
              <ColorRow label="Màu giày" colors={FABRIC_COLORS} value={style.shoeColor} onPick={c => patchStyle({ shoeColor: c })} />
              <div class="cc-group">
                <h3>Mũ</h3>
                <div class="cc-grid" role="radiogroup" aria-label="Mũ">
                  {HATS.map(h => (
                    <ThumbCard
                      key={h.id}
                      cacheKey={`hat_${gender}_${h.id}_${style.hatColor}_${style.hairStyle}`}
                      label={h.label}
                      active={style.hat === h.id}
                      look={look}
                      style={{ ...style, hat: h.id }}
                      focus="hat"
                      onClick={() => patchStyle({ hat: h.id })}
                    />
                  ))}
                </div>
              </div>
              {style.hat !== 'none' && <ColorRow label="Màu mũ" colors={FABRIC_COLORS} value={style.hatColor} onPick={c => patchStyle({ hatColor: c })} />}
              <div class="cc-group">
                <h3>Kính</h3>
                <div class="cc-chips">
                  {GLASSES.map(gl => (
                    <button type="button" key={gl.id} aria-pressed={style.glasses === gl.id} onClick={() => patchStyle({ glasses: gl.id })}>
                      {gl.label}
                    </button>
                  ))}
                </div>
              </div>
              <div class="cc-group">
                <h3>Túi & Ba lô</h3>
                <div class="cc-grid" role="radiogroup" aria-label="Túi">
                  {BAGS.map(bg => (
                    <ThumbCard
                      key={bg.id}
                      cacheKey={`bag_${bg.id}_${style.topColor}`}
                      label={bg.label}
                      active={style.bag === bg.id}
                      look={look}
                      style={{ ...style, bag: bg.id }}
                      focus="bag"
                      onClick={() => patchStyle({ bag: bg.id })}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'body' && (
            <>
              <div class="grid">
                {BUILDS[kindOf(gender)].map(([n, cm, kg]) => (
                  <button
                    type="button"
                    key={n}
                    aria-pressed={values['body.height_cm'] === cm && values['body.weight_kg'] === kg}
                    onClick={() => set({ 'body.height_cm': cm, 'body.weight_kg': kg })}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {slidersFor(BODY_KEYS).map(p => (
                <label class={`slider ${p.key.replace('.', '-')}`} key={p.key}>
                  <span>{LABELS[p.key] ?? p.key}</span>
                  <output>{p.key.startsWith('body.height') || p.key.startsWith('body.weight') ? values[p.key] : Number(values[p.key] ?? p.default).toFixed(2)}</output>
                  <input
                    type="range"
                    min={p.min}
                    max={p.max}
                    step={p.step}
                    value={values[p.key] ?? p.default}
                    onInput={e => set({ [p.key]: Number((e.currentTarget as HTMLInputElement).value) })}
                  />
                </label>
              ))}
            </>
          )}
        </div>

        <form onSubmit={save}>
          <label>
            Tên nhân vật
            <input name="name" minLength={2} maxLength={40} required placeholder="Nguyễn Minh Anh" />
          </label>
          <label class="age">
            Tuổi
            <input name="age" type="number" min={18} max={100} defaultValue="25" required />
          </label>
          {error && <p class="error" role="alert">{error}</p>}
          <button class="primary" disabled={busy || !parameters.length}>Bắt đầu cuộc sống</button>
          {onCancel && <button type="button" onClick={onCancel}>Quay lại</button>}
        </form>
      </section>
    </>
  );
}
