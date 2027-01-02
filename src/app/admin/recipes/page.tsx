'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { STATION_LABELS, inr, num, pct } from '@/lib/format';
import DishVisual from '@/components/dish-visual';

type MenuItem = {
  id: number;
  code: string;
  name: string;
  portion: string;
  description: string | null;
  image_url: string | null;
  price: number;
  station: string;
  service_type: 'EXPRESS' | 'LIVE';
  is_active: boolean;
  is_available: boolean;
  evening_only: boolean;
  wastage_pct: number;
  sort_order: number;
};

type Margin = {
  menu_item_id: number;
  raw_food_cost: number;
  lpg_cost: number;
  packaging_cost: number;
  wastage_cost: number;
  var_cost: number;
  food_gm_pct: number | null;
  contribution_margin: number;
  cm_pct: number | null;
};

type Material = {
  id: number;
  code: string;
  name: string;
  category: 'grocery' | 'lpg' | 'packaging';
  base_unit: string;
  cost_per_base_unit: number;
};

type Bom = { id: number; menu_item_id: number; material_id: number; qty_per_unit: number };
type Line = { key: string; material_id: number | ''; qty: string };
type ItemDraft = Pick<MenuItem, 'name' | 'portion' | 'station' | 'service_type'> & {
  description: string;
  image_url: string;
  price: string;
  wastage_pct: string;
  sort_order: string;
};

const inputCls =
  'w-full min-w-0 rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-3 py-2 text-sm text-[#331207] tabular-nums transition-colors duration-150 focus:border-[#E84A0C] focus:outline-none';
const CATS = ['grocery', 'lpg', 'packaging'] as const;
let lineSeq = 0;
const newKey = () => `l${++lineSeq}`;

export default function RecipesPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#6E4F40]">Loading menu editor…</div>}>
      <RecipesWorkspace />
    </Suspense>
  );
}

function RecipesWorkspace() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const editParam = searchParams.get('edit');

  const [items, setItems] = useState<MenuItem[]>([]);
  const [margins, setMargins] = useState<Record<number, Margin>>({});
  const [materials, setMaterials] = useState<Material[]>([]);
  const [bom, setBom] = useState<Bom[]>([]);
  const [target, setTarget] = useState(58);
  const [selected, setSelected] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const appliedParamRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    const [i, m, mat, b, t] = await Promise.all([
      supabase.from('menu_items').select('*').order('sort_order').order('id'),
      supabase.from('v_menu_margins').select('*'),
      supabase
        .from('materials_master')
        .select('id,code,name,category,base_unit,cost_per_base_unit')
        .order('category')
        .order('name'),
      supabase.from('recipe_bom').select('id,menu_item_id,material_id,qty_per_unit'),
      supabase.from('app_settings').select('value').eq('key', 'target_cm_pct').maybeSingle(),
    ]);
    const e = i.error ?? m.error ?? mat.error ?? b.error ?? t.error;
    if (e) return setError(e.message);
    setItems((i.data ?? []) as MenuItem[]);
    setMargins(Object.fromEntries(((m.data ?? []) as Margin[]).map((r) => [r.menu_item_id, r])));
    setMaterials((mat.data ?? []) as Material[]);
    setBom((b.data ?? []) as Bom[]);
    if (t.data) setTarget(num(t.data.value) || 58);
  }, [supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!editParam || !items.length || appliedParamRef.current === editParam) return;
    const id = Number(editParam);
    if (items.some((it) => it.id === id)) {
      appliedParamRef.current = editParam;
      setSelected(id);
      setTimeout(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    }
  }, [editParam, items]);

  const selectItem = (id: number) => {
    setSelected(id);
    setNotice(null);
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const toggle = async (item: MenuItem, field: 'is_active' | 'evening_only' | 'is_available') => {
    setError(null);
    const { error: e } = await supabase
      .from('menu_items')
      .update({ [field]: !item[field] })
      .eq('id', item.id);
    if (e) setError(e.message);
    await load();
  };

  const createNewDish = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    const nextOrder = items.length ? Math.max(...items.map((x) => x.sort_order)) + 1 : 1;
    const code = `ITEM_${Date.now().toString(36).toUpperCase()}`;
    const { data, error: e } = await supabase
      .from('menu_items')
      .insert({
        code,
        name: 'New Special Dish',
        portion: '1 plate',
        description: 'Freshly prepared Bite Rushh Cafe special.',
        price: 50,
        station: 'chaat_bhunja',
        service_type: 'EXPRESS',
        is_active: true,
        is_available: true,
        evening_only: false,
        wastage_pct: 3,
        sort_order: nextOrder,
      })
      .select('id')
      .single();
    setCreating(false);
    if (e || !data) return setError(e?.message ?? 'Could not create dish');
    await load();
    selectItem(data.id as number);
  };

  const active = items.filter((i) => i.is_active);
  const avgCm = active.length ? active.reduce((s, i) => s + num(margins[i.id]?.cm_pct), 0) / active.length : 0;
  const bomCount = bom.length;
  const selItem = items.find((i) => i.id === selected) ?? null;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#331207]">
            Menu Cards, Recipes &amp; Pricing
          </h1>
          <p className="text-sm text-[#6E4F40] tabular-nums">
            Edit photos, names, descriptions, ₹ prices &amp; BOM — updates live on Home Page &amp; QR Menu
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-3.5 py-2 text-sm shadow-sm tabular-nums">
            Avg CM <b className={avgCm >= target ? 'text-[#16A34A]' : 'text-[#DC2626]'}>{pct(avgCm)}</b>
            <span className="text-[#6E4F40]"> / {pct(target)}</span>
          </div>
          <button
            onClick={() => void createNewDish()}
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E84A0C] px-3.5 py-2 text-sm font-bold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50"
          >
            <Plus className="size-4" /> {creating ? 'Adding…' : 'New Dish'}
          </button>
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3.5 py-2 text-sm font-bold text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60"
          >
            <ExternalLink className="size-4 text-[#E84A0C]" /> View Home Page
          </Link>
        </div>
      </header>

      {error && (
        <p className="rounded-xl border border-[#DC2626]/20 bg-[#FEE2E2] px-3.5 py-2.5 text-sm font-medium text-[#DC2626]">
          {error}
        </p>
      )}
      {notice && (
        <p className="inline-flex items-center gap-2 rounded-xl border border-[#16A34A]/30 bg-[#DCFCE7] px-3.5 py-2 text-sm font-bold text-[#16A34A]">
          <CheckCircle2 className="size-4" /> {notice}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] shadow-sm">
        <table className="w-full text-sm tabular-nums">
          <thead className="border-b border-[#EADFD2] bg-[#FAF4EC] text-right text-xs text-[#6E4F40] uppercase">
            <tr>
              <th className="px-3.5 py-2.5 text-left font-semibold">Card &amp; Dish</th>
              <th className="px-2 py-2.5 font-semibold">Price</th>
              <th className="hidden px-2 py-2.5 font-semibold md:table-cell">Var cost</th>
              <th className="hidden px-2 py-2.5 font-semibold lg:table-cell">CM ₹</th>
              <th className="px-2 py-2.5 font-semibold">CM %</th>
              <th className="px-2 py-2.5 text-center font-semibold">Active</th>
              <th className="px-2 py-2.5 text-center font-semibold">Stock</th>
              <th className="px-2 py-2.5 text-center font-semibold">5 PM</th>
              <th className="px-3 py-2.5 text-right font-semibold">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EADFD2]/60 text-right">
            {items.map((it) => {
              const m = margins[it.id];
              const low = num(m?.cm_pct) < target;
              return (
                <tr
                  key={it.id}
                  onClick={() => selectItem(it.id)}
                  className={`cursor-pointer transition-colors duration-150 hover:bg-[#FAF4EC]/70 ${
                    selected === it.id ? 'bg-[#FAF4EC]' : ''
                  } ${it.is_active ? '' : 'opacity-50'}`}
                >
                  <td className="px-3.5 py-2.5 text-left">
                    <div className="flex items-center gap-3">
                      <DishVisual
                        name={it.name}
                        code={it.code}
                        station={it.station}
                        imageUrl={it.image_url}
                        compact
                        className="size-12 shrink-0 rounded-xl border border-[#EADFD2]"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#331207]">{it.name}</p>
                        <p className="truncate text-xs text-[#6E4F40]">
                          {it.portion} · {STATION_LABELS[it.station]} ·{' '}
                          <span
                            className={`font-bold ${
                              it.service_type === 'LIVE' ? 'text-[#E84A0C]' : 'text-[#F57C1F]'
                            }`}
                          >
                            {it.service_type}
                          </span>
                        </p>
                        {it.description && (
                          <p className="mt-0.5 max-w-xs truncate text-[11px] text-[#6E4F40]/80 lg:max-w-md">
                            {it.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-2 font-bold text-[#E84A0C]">{inr(it.price)}</td>
                  <td className="hidden px-2 md:table-cell">{inr(m?.var_cost, 2)}</td>
                  <td className="hidden px-2 font-medium lg:table-cell">{inr(m?.contribution_margin, 2)}</td>
                  <td className={`px-2 font-bold ${low ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>{pct(m?.cm_pct)}</td>
                  {(['is_active', 'is_available', 'evening_only'] as const).map((f) => (
                    <td key={f} className="px-2 text-center" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        className="size-4 accent-[#E84A0C]"
                        checked={it[f]}
                        onChange={() => void toggle(it, f)}
                      />
                    </td>
                  ))}
                  <td className="px-3 text-right">
                    <span className="inline-block rounded-lg border border-[#EADFD2] bg-[#FAF4EC] px-2.5 py-1 text-xs font-bold text-[#331207]">
                      Edit
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[#6E4F40] tabular-nums">
        Tap any row to customize its Home Page card photo, description, ₹ price, and {bomCount}-line recipe BOM.
      </p>

      <div ref={editorRef}>
        {selItem && (
          <BomEditor
            key={selItem.id}
            item={selItem}
            saved={margins[selItem.id]}
            lines={bom.filter((b) => b.menu_item_id === selItem.id)}
            materials={materials}
            target={target}
            onClose={() => setSelected(null)}
            onSaved={async (msg) => {
              await load();
              setNotice(msg);
            }}
          />
        )}
      </div>
    </div>
  );
}

function BomEditor(props: {
  item: MenuItem;
  saved: Margin | undefined;
  lines: Bom[];
  materials: Material[];
  target: number;
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
}) {
  const { item, saved, materials, target } = props;
  const supabase = createClient();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const initItem = (): ItemDraft => ({
    name: item.name,
    portion: item.portion,
    description: item.description ?? '',
    image_url: item.image_url ?? '',
    station: item.station,
    service_type: item.service_type,
    price: String(item.price),
    wastage_pct: String(item.wastage_pct),
    sort_order: String(item.sort_order),
  });
  const initLines = (): Line[] =>
    props.lines.map((b) => ({ key: newKey(), material_id: b.material_id, qty: String(b.qty_per_unit) }));

  const [draft, setDraft] = useState<ItemDraft>(initItem);
  const [lines, setLines] = useState<Line[]>(initLines);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const matById = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);

  // Live what-if calculator — mirrors v_menu_margins formula; DB stays source of truth after save.
  const calc = useMemo(() => {
    const sums = { grocery: 0, lpg: 0, packaging: 0 };
    for (const l of lines) {
      const m = l.material_id === '' ? undefined : matById.get(l.material_id);
      if (m) sums[m.category] += num(l.qty) * num(m.cost_per_base_unit);
    }
    const price = num(draft.price);
    const wastage = (sums.grocery * num(draft.wastage_pct)) / 100;
    const varCost = sums.grocery + wastage + sums.lpg + sums.packaging;
    const cm = price - varCost;
    const targetPrice = target < 100 ? Math.ceil(varCost / (1 - target / 100) / 5) * 5 : 0;
    return {
      raw: sums.grocery,
      lpg: sums.lpg,
      pack: sums.packaging,
      wastage,
      varCost,
      cm,
      cmPct: price > 0 ? (cm / price) * 100 : null,
      foodGm: price > 0 ? ((price - sums.grocery) / price) * 100 : null,
      targetPrice,
    };
  }, [lines, draft.price, draft.wastage_pct, matById, target]);

  const setLine = (key: string, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const reset = () => {
    setDraft(initItem());
    setLines(initLines());
    setError(null);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      return setError('Image must be 5 MB or smaller (JPG, PNG, WEBP, or AVIF).');
    }

    setError(null);
    setUploading(true);
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `dishes/${item.code.toLowerCase()}-${Date.now()}.${ext || 'jpg'}`;

    const { error: upErr } = await supabase.storage.from('menu-images').upload(path, file, {
      cacheControl: '3600',
      upsert: true,
      contentType: file.type || 'image/jpeg',
    });

    setUploading(false);
    if (upErr) return setError(`Image upload failed: ${upErr.message}`);

    const { data } = supabase.storage.from('menu-images').getPublicUrl(path);
    setDraft((prev) => ({ ...prev, image_url: data.publicUrl }));
  };

  const save = async () => {
    setError(null);
    const price = num(draft.price);
    const wastage = Number(draft.wastage_pct);
    if (!draft.name.trim() || !draft.portion.trim()) return setError('Name and portion are required');
    if (!(price > 0)) return setError('Price must be greater than 0');
    if (!(wastage >= 0 && wastage <= 100)) return setError('Wastage % must be between 0 and 100');

    const filled = lines.filter((l) => l.material_id !== '');
    if (filled.some((l) => !(num(l.qty) > 0))) return setError('Every BOM line needs a quantity > 0');
    const ids = filled.map((l) => l.material_id as number);
    if (new Set(ids).size !== ids.length) return setError('Each material can appear only once per recipe');

    setBusy(true);
    const upd = await supabase
      .from('menu_items')
      .update({
        name: draft.name.trim(),
        portion: draft.portion.trim(),
        description: draft.description.trim() ? draft.description.trim() : null,
        image_url: draft.image_url.trim() ? draft.image_url.trim() : null,
        station: draft.station,
        service_type: draft.service_type,
        price,
        wastage_pct: wastage,
        sort_order: Math.trunc(num(draft.sort_order)),
      })
      .eq('id', item.id);
    let e = upd.error;

    const keep = new Set(ids);
    const removed = props.lines.filter((b) => !keep.has(b.material_id)).map((b) => b.id);
    if (!e && removed.length) e = (await supabase.from('recipe_bom').delete().in('id', removed)).error;
    if (!e && filled.length)
      e = (
        await supabase
          .from('recipe_bom')
          .upsert(
            filled.map((l) => ({ menu_item_id: item.id, material_id: l.material_id, qty_per_unit: num(l.qty) })),
            { onConflict: 'menu_item_id,material_id' },
          )
      ).error;
    setBusy(false);
    if (e) return setError(e.message);
    await props.onSaved(`Saved "${draft.name.trim()}" — live on Home Page & Menu`);
  };

  const cmColor = (v: number | null | undefined) => (num(v) >= target ? 'text-[#16A34A]' : 'text-[#DC2626]');
  const row = (label: string, draftV: string, savedV: string, strong = false, cls = '') => (
    <tr className={strong ? 'font-bold text-[#331207]' : ''}>
      <td className="py-1 text-[#6E4F40]">{label}</td>
      <td className={`py-1 text-right ${cls}`}>{draftV}</td>
      <td className="py-1 text-right text-[#6E4F40]/70">{savedV}</td>
    </tr>
  );

  return (
    <section className="rounded-2xl border-2 border-[#E84A0C]/40 bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#EADFD2] pb-3">
        <div>
          <p className="text-xs font-bold tracking-wider text-[#E84A0C] uppercase">Editing Home &amp; Menu Card</p>
          <h2 className="font-display text-xl font-extrabold text-[#331207]">
            {draft.name || item.name}{' '}
            <span className="font-sans text-sm font-medium text-[#6E4F40]">({item.code})</span>
          </h2>
        </div>
        <button
          onClick={props.onClose}
          className="rounded-xl p-2 text-[#6E4F40] transition-colors duration-150 hover:bg-[#FAF4EC] hover:text-[#331207]"
          title="Close"
        >
          <X className="size-5" />
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-xl border border-[#DC2626]/20 bg-[#FEE2E2] px-3.5 py-2.5 text-sm font-medium text-[#DC2626]">
          {error}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          {/* Card Details: Name, Price, Portion, Station, Service */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <Field label="Dish Name">
                <input
                  className={inputCls}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="e.g. Special Masala Kulhad Chai"
                />
              </Field>
            </div>
            <Field label="Selling Price (₹)">
              <input
                className={inputCls}
                type="number"
                inputMode="decimal"
                min="1"
                value={draft.price}
                onChange={(e) => setDraft({ ...draft, price: e.target.value })}
              />
            </Field>
            <Field label="Portion / Serving">
              <input
                className={inputCls}
                value={draft.portion}
                onChange={(e) => setDraft({ ...draft, portion: e.target.value })}
                placeholder="e.g. 6 pcs / 1 plate"
              />
            </Field>
          </div>

          {/* Description */}
          <Field label="Card Description (shown on Home Page & QR Menu)">
            <textarea
              rows={2}
              maxLength={280}
              className={`${inputCls} resize-y`}
              placeholder="Write a short, appetizing description of ingredients & taste…"
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
          </Field>

          {/* Image Upload & Image URL */}
          <div className="rounded-xl border border-[#EADFD2] bg-[#FAF4EC] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#331207]">Dish Card Image</p>
                <p className="text-[11px] text-[#6E4F40]">
                  Upload a photo (JPG, PNG, WEBP up to 5 MB) or paste any image URL
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => void handleImageUpload(e)}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#331207] px-3 py-2 text-xs font-bold text-white transition-colors duration-150 hover:bg-[#220C05] disabled:opacity-50"
                >
                  {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                  {uploading ? 'Uploading…' : 'Upload Photo'}
                </button>
                {draft.image_url && (
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, image_url: '' })}
                    className="rounded-xl border border-[#EADFD2] bg-white px-2.5 py-2 text-xs font-semibold text-[#6E4F40] transition-colors duration-150 hover:text-[#DC2626]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <input
              type="url"
              placeholder="https://… (auto-filled when you upload a photo)"
              value={draft.image_url}
              onChange={(e) => setDraft({ ...draft, image_url: e.target.value })}
              className={`${inputCls} mt-2.5`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Kitchen Station">
              <select
                className={inputCls}
                value={draft.station}
                onChange={(e) => setDraft({ ...draft, station: e.target.value })}
              >
                {Object.entries(STATION_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Service Speed">
              <select
                className={inputCls}
                value={draft.service_type}
                onChange={(e) =>
                  setDraft({ ...draft, service_type: e.target.value as MenuItem['service_type'] })
                }
              >
                <option value="EXPRESS">⚡ EXPRESS</option>
                <option value="LIVE">🔥 LIVE</option>
              </select>
            </Field>
            <Field label="Wastage %">
              <input
                className={inputCls}
                type="number"
                inputMode="decimal"
                min="0"
                max="100"
                step="0.5"
                value={draft.wastage_pct}
                onChange={(e) => setDraft({ ...draft, wastage_pct: e.target.value })}
              />
            </Field>
            <Field label="Display Order">
              <input
                className={inputCls}
                type="number"
                step="1"
                value={draft.sort_order}
                onChange={(e) => setDraft({ ...draft, sort_order: e.target.value })}
              />
            </Field>
          </div>

          {/* Recipe BOM Table */}
          <div className="overflow-x-auto rounded-xl border border-[#EADFD2]">
            <div className="border-b border-[#EADFD2] bg-[#FAF4EC] px-3 py-2 text-xs font-bold text-[#6E4F40] uppercase">
              Recipe Bill of Materials (Costing)
            </div>
            <table className="w-full text-sm tabular-nums">
              <thead className="border-b border-[#EADFD2] bg-[#FFFDF9] text-xs text-[#6E4F40] uppercase">
                <tr>
                  <th className="px-2.5 py-2 text-left font-semibold">Material</th>
                  <th className="px-2.5 py-2 text-left font-semibold">Qty / serving</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Rate</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Line ₹</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EADFD2]/60">
                {lines.map((l) => {
                  const m = l.material_id === '' ? undefined : matById.get(l.material_id);
                  return (
                    <tr key={l.key}>
                      <td className="px-2.5 py-1.5">
                        <select
                          className={`${inputCls} min-w-44`}
                          value={l.material_id}
                          onChange={(e) =>
                            setLine(l.key, { material_id: e.target.value ? Number(e.target.value) : '' })
                          }
                        >
                          <option value="">Select material…</option>
                          {CATS.map((c) => (
                            <optgroup key={c} label={c.toUpperCase()}>
                              {materials
                                .filter((x) => x.category === c)
                                .map((x) => (
                                  <option key={x.id} value={x.id}>
                                    {x.name}
                                  </option>
                                ))}
                            </optgroup>
                          ))}
                        </select>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            className={`${inputCls} w-24`}
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="any"
                            value={l.qty}
                            onChange={(e) => setLine(l.key, { qty: e.target.value })}
                          />
                          <span className="text-xs font-medium text-[#6E4F40]">{m?.base_unit}</span>
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-xs text-[#6E4F40]">
                        {m ? `${inr(m.cost_per_base_unit, 4)}/${m.base_unit}` : ''}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-medium text-[#331207]">
                        {m ? inr(num(l.qty) * num(m.cost_per_base_unit), 2) : ''}
                      </td>
                      <td className="px-1">
                        <button
                          title="Remove"
                          onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                          className="rounded-lg p-1.5 text-[#6E4F40]/60 transition-colors duration-150 hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button
              onClick={() => setLines((ls) => [...ls, { key: newKey(), material_id: '', qty: '' }])}
              className="m-2.5 inline-flex items-center gap-1 rounded-xl border border-dashed border-[#EADFD2] bg-[#FAF4EC]/60 px-3 py-1.5 text-xs font-semibold text-[#331207] transition-colors duration-150 hover:bg-[#FAF4EC]"
            >
              <Plus className="size-3.5" /> Add ingredient
            </button>
          </div>
        </div>

        {/* Right Rail: Live Card Preview + Live Margin Calculator */}
        <aside className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[#EADFD2] bg-white shadow-sm">
            <div className="border-b border-[#EADFD2] bg-[#FAF4EC] px-3.5 py-2 text-[11px] font-extrabold tracking-wider text-[#6E4F40] uppercase">
              Live Home Card Preview
            </div>
            <div className="group relative">
              <DishVisual
                name={draft.name || 'Dish'}
                code={item.code}
                station={draft.station}
                imageUrl={draft.image_url}
                className="h-40 w-full"
              />
              <span
                className={`absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase shadow-sm ${
                  draft.service_type === 'EXPRESS' ? 'bg-[#F57C1F]' : 'bg-[#331207]'
                }`}
              >
                {draft.service_type === 'EXPRESS' ? '⚡ EXPRESS' : '🔥 LIVE'}
              </span>
            </div>
            <div className="p-3.5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-extrabold text-[#331207]">
                  {draft.name || 'Untitled Dish'}
                </h3>
                <span className="shrink-0 rounded-full border border-[#EADFD2] bg-[#FAF4EC] px-2 py-0.5 text-[11px] font-bold text-[#6E4F40]">
                  {draft.portion || '1 serving'}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#6E4F40]">
                {draft.description || 'Add a short description to highlight flavours and ingredients.'}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-[#EADFD2] pt-2.5">
                <span className="font-display text-xl font-extrabold text-[#E84A0C] tabular-nums">
                  {inr(num(draft.price))}
                </span>
                <span className="rounded-xl bg-[#E84A0C] px-3 py-1.5 text-xs font-extrabold text-white">
                  + Order
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-[#EADFD2] bg-[#FAF4EC] p-3.5">
            <p className="text-xs font-bold tracking-wide text-[#6E4F40] uppercase">Live margin calculator</p>
            <table className="w-full text-sm tabular-nums">
              <thead className="text-xs text-[#6E4F40]">
                <tr>
                  <th />
                  <th className="text-right font-semibold">Draft</th>
                  <th className="text-right font-semibold">Saved</th>
                </tr>
              </thead>
              <tbody>
                {row('Selling price', inr(draft.price), inr(item.price), true)}
                {row('Raw food', inr(calc.raw, 2), inr(saved?.raw_food_cost, 2))}
                {row('Wastage', inr(calc.wastage, 2), inr(saved?.wastage_cost, 2))}
                {row('Commercial LPG', inr(calc.lpg, 2), inr(saved?.lpg_cost, 2))}
                {row('Packaging', inr(calc.pack, 2), inr(saved?.packaging_cost, 2))}
                {row('Variable cost', inr(calc.varCost, 2), inr(saved?.var_cost, 2), true)}
                {row('Food GM', pct(calc.foodGm), pct(saved?.food_gm_pct))}
                {row('Contribution ₹', inr(calc.cm, 2), inr(saved?.contribution_margin, 2), true)}
                {row('Contribution %', pct(calc.cmPct), pct(saved?.cm_pct), true, cmColor(calc.cmPct))}
              </tbody>
            </table>
            <p className="text-xs text-[#6E4F40] tabular-nums">
              Price for {pct(target, 0)} CM: <b className="text-[#331207]">{inr(calc.targetPrice)}</b>
            </p>
            <div className="flex gap-2">
              <button
                disabled={busy || uploading}
                onClick={() => void save()}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E84A0C] px-3 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50"
              >
                <Save className="size-4" /> {busy ? 'Saving…' : 'Save Card & BOM'}
              </button>
              <button
                onClick={reset}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-3 py-2 text-sm font-semibold text-[#331207] transition-colors duration-150 hover:bg-[#FFFDF9]"
              >
                <RotateCcw className="size-4" /> Reset
              </button>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[#6E4F40]">{label}</span>
      {children}
    </label>
  );
}
