'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export type Row = Record<string, unknown> & { id: number };

export type Column = {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'select' | 'bool' | 'date';
  options?: readonly string[];
  readOnly?: boolean; // generated / computed columns
  required?: boolean;
  step?: string;
  render?: (row: Row) => React.ReactNode;
  width?: string;
};

type Props = {
  table: string;
  columns: Column[];
  orderBy: string;
  defaults?: Record<string, unknown>;
  onRows?: (rows: Row[]) => void;
  footer?: (rows: Row[]) => React.ReactNode;
};

type Draft = Record<string, unknown>;

const inputCls =
  'w-full min-w-0 rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-2.5 py-1.5 text-sm text-[#331207] tabular-nums transition-colors duration-150 focus:border-[#E84A0C] focus:outline-none';

/** Generic inline-editable Supabase table (owner CRUD, RLS enforced server-side). */
export default function CrudTable({ table, columns, orderBy, defaults = {}, onRows, footer }: Props) {
  const supabase = createClient();
  const [rows, setRows] = useState<Row[]>([]);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [newRow, setNewRow] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onRowsRef = useRef(onRows);
  onRowsRef.current = onRows;

  const editable = columns.filter((c) => !c.readOnly);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from(table).select('*').order(orderBy);
    if (e) return setError(e.message);
    const list = (data ?? []) as Row[];
    setRows(list);
    onRowsRef.current?.(list);
  }, [supabase, table, orderBy]);

  useEffect(() => {
    void load();
  }, [load]);

  const toPayload = (src: Draft): Draft | string => {
    const out: Draft = {};
    for (const c of editable) {
      if (!(c.key in src)) continue;
      let v = src[c.key];
      if (c.type === 'number') v = v === '' || v === null ? null : Number(v);
      if (c.type === 'date' || c.type === 'text' || !c.type) v = v === '' ? null : v;
      if (c.required && (v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))))
        return `${c.label} is required`;
      if (typeof v === 'number' && Number.isNaN(v)) return `${c.label} must be a number`;
      out[c.key] = v;
    }
    return out;
  };

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true);
    setError(null);
    const { error: e } = await fn();
    setBusy(false);
    if (e) {
      setError(e.message);
      return false;
    }
    await load();
    return true;
  };

  const saveRow = async (id: number) => {
    const payload = toPayload(drafts[id] ?? {});
    if (typeof payload === 'string') return setError(payload);
    if (await run(() => supabase.from(table).update(payload).eq('id', id)))
      setDrafts(({ [id]: _, ...rest }) => rest);
  };

  const addRow = async () => {
    const full: Draft = { ...defaults, ...newRow };
    for (const c of editable) if (!(c.key in full)) full[c.key] = c.type === 'bool' ? false : '';
    const payload = toPayload(full);
    if (typeof payload === 'string') return setError(payload);
    if (await run(() => supabase.from(table).insert(payload))) setNewRow({});
  };

  const deleteRow = async (row: Row) => {
    if (!confirm(`Delete "${String(row.name ?? row.code ?? row.id)}"?`)) return;
    await run(() => supabase.from(table).delete().eq('id', row.id));
  };

  const renderInput = (c: Column, value: unknown, set: (v: unknown) => void) => {
    if (c.type === 'bool')
      return <input type="checkbox" className="size-4 accent-[#E84A0C]" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} />;
    if (c.type === 'select')
      return (
        <select className={inputCls} value={String(value ?? '')} onChange={(e) => set(e.target.value)}>
          <option value="" disabled>
            —
          </option>
          {c.options?.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    return (
      <input
        className={inputCls}
        type={c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : 'text'}
        step={c.step ?? (c.type === 'number' ? 'any' : undefined)}
        inputMode={c.type === 'number' ? 'decimal' : undefined}
        value={value === null || value === undefined ? '' : String(value)}
        onChange={(e) => set(e.target.value)}
      />
    );
  };

  return (
    <div className="space-y-2.5">
      {error && <p className="rounded-xl border border-[#DC2626]/20 bg-[#FEE2E2] px-3.5 py-2 text-sm font-medium text-[#DC2626]">{error}</p>}
      <div className="overflow-x-auto rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] shadow-sm">
        <table className="w-full text-sm tabular-nums">
          <thead className="border-b border-[#EADFD2] bg-[#FAF4EC] text-left text-xs text-[#6E4F40] uppercase">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="px-2.5 py-2.5 font-semibold whitespace-nowrap" style={{ minWidth: c.width }}>
                  {c.label}
                </th>
              ))}
              <th className="w-24 px-2.5 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EADFD2]/60">
            {rows.map((row) => {
              const d = drafts[row.id];
              return (
                <tr key={row.id} className={d ? 'bg-[#FEF3C7]/60' : 'transition-colors duration-150 hover:bg-[#FAF4EC]/40'}>
                  {columns.map((c) => (
                    <td key={c.key} className="px-2.5 py-1.5 align-middle">
                      {c.readOnly
                        ? (c.render?.(row) ?? String(row[c.key] ?? ''))
                        : renderInput(c, d && c.key in d ? d[c.key] : row[c.key], (v) =>
                            setDrafts((p) => ({ ...p, [row.id]: { ...p[row.id], [c.key]: v } })),
                          )}
                    </td>
                  ))}
                  <td className="px-2.5 py-1.5 whitespace-nowrap">
                    {d ? (
                      <>
                        <button title="Save" disabled={busy} onClick={() => saveRow(row.id)} className="rounded-lg p-1.5 text-[#16A34A] transition-colors duration-150 hover:bg-[#DCFCE7]">
                          <Save className="size-4" />
                        </button>
                        <button title="Undo" onClick={() => setDrafts(({ [row.id]: _, ...rest }) => rest)} className="rounded-lg p-1.5 text-[#6E4F40] transition-colors duration-150 hover:bg-[#FAF4EC]">
                          <RotateCcw className="size-4" />
                        </button>
                      </>
                    ) : (
                      <button title="Delete" disabled={busy} onClick={() => deleteRow(row)} className="rounded-lg p-1.5 text-[#6E4F40]/60 transition-colors duration-150 hover:bg-[#FEE2E2] hover:text-[#DC2626]">
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            <tr className="bg-[#FAF4EC]/70">
              {columns.map((c) => (
                <td key={c.key} className="px-2.5 py-2">
                  {c.readOnly ? null : renderInput(c, newRow[c.key] ?? defaults[c.key], (v) => setNewRow((p) => ({ ...p, [c.key]: v })))}
                </td>
              ))}
              <td className="px-2.5 py-2">
                <button disabled={busy} onClick={addRow} className="inline-flex items-center gap-1 rounded-xl bg-[#E84A0C] px-3 py-1.5 text-xs font-bold text-white transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50">
                  <Plus className="size-3.5" /> Add
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {footer && <div className="text-sm text-[#6E4F40] tabular-nums">{footer(rows)}</div>}
    </div>
  );
}
