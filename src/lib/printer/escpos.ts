/**
 * 58mm ESC/POS thermal printing.
 * Primary: Web Bluetooth (HTTPS, Chrome/Android). Fallback: Android RawBT intent.
 */
import { STATION_LABELS } from '@/lib/format';

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;
const WIDTH = 32; // Font A, 58mm paper

export type PrintLine = { name: string; qty: number; price?: number | null; station: string };

export type PrintOrder = {
  shopName: string;
  token: number | null;
  ref: string;
  createdAt: Date;
  payment: string | null;
  total: number;
  note?: string | null;
  items: PrintLine[];
};

const ascii = (s: string) =>
  s
    .replace(/₹/g, 'Rs.')
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '');

const money = (n: number) => `Rs.${Math.round(n * 100) / 100}`;

class Builder {
  private buf: number[] = [];
  private width = WIDTH;

  raw(...b: number[]) {
    this.buf.push(...b);
    return this;
  }
  init() {
    this.width = WIDTH;
    return this.raw(ESC, 0x40);
  }
  align(a: 'left' | 'center' | 'right') {
    return this.raw(ESC, 0x61, a === 'left' ? 0 : a === 'center' ? 1 : 2);
  }
  bold(on: boolean) {
    return this.raw(ESC, 0x45, on ? 1 : 0);
  }
  size(w: 1 | 2, h: 1 | 2) {
    this.width = Math.floor(WIDTH / w);
    return this.raw(GS, 0x21, ((w - 1) << 4) | (h - 1));
  }
  text(s: string) {
    for (const ch of ascii(s)) this.buf.push(ch.charCodeAt(0));
    return this;
  }
  line(s = '') {
    return this.text(s).raw(LF);
  }
  rule(ch = '-') {
    return this.line(ch.repeat(this.width));
  }
  cols(left: string, right: string) {
    const r = ascii(right);
    const room = Math.max(this.width - r.length - 1, 1);
    const l = ascii(left);
    const first = l.length > room ? l.slice(0, room) : l.padEnd(room);
    return this.line(`${first} ${r}`);
  }
  wrap(s: string) {
    const words = ascii(s).split(/\s+/);
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > this.width) {
        this.line(cur);
        cur = w;
      } else cur = (cur + ' ' + w).trim();
    }
    return cur ? this.line(cur) : this;
  }
  feed(n = 3) {
    return this.raw(ESC, 0x64, n);
  }
  cut() {
    return this.raw(GS, 0x56, 0x42, 0x00);
  }
  bytes() {
    return Uint8Array.from(this.buf);
  }
}

const istStamp = (d: Date) =>
  d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

const tokenLabel = (t: number | null) => (t === null ? 'PENDING' : `#${String(t).padStart(2, '0')}`);

/** Customer token slip and/or one KOT per kitchen station, as a single ESC/POS stream. */
export function buildReceipt(o: PrintOrder, opts: { customer?: boolean; kot?: boolean } = {}): Uint8Array {
  const { customer = true, kot = true } = opts;
  const b = new Builder();
  const stamp = istStamp(o.createdAt);

  if (customer) {
    b.init().align('center').bold(true).line(o.shopName).bold(false).line(stamp).rule();
    b.line('YOUR TOKEN').size(2, 2).bold(true).line(tokenLabel(o.token)).bold(false).size(1, 1);
    if (o.token === null) b.line('OFFLINE - token assigned on sync');
    b.line(`Ref ${o.ref}`).align('left').rule();
    for (const it of o.items) {
      b.cols(`${it.qty} x ${it.name}`, it.price != null ? money(it.qty * it.price) : '');
    }
    b.rule().bold(true).cols('TOTAL', money(o.total)).bold(false);
    if (o.payment) b.cols('Paid by', o.payment);
    if (o.note) b.wrap(`Note: ${o.note}`);
    b.align('center').line().line('Watch the token board.').line('Thank you!').feed(3).cut();
  }

  if (kot) {
    const byStation = new Map<string, PrintLine[]>();
    for (const it of o.items) byStation.set(it.station, [...(byStation.get(it.station) ?? []), it]);
    for (const [station, lines] of byStation) {
      b.init().align('center').bold(true).line(`KOT - ${STATION_LABELS[station] ?? station}`).bold(false);
      b.size(2, 2).bold(true).line(tokenLabel(o.token)).bold(false).size(1, 1);
      b.line(`${stamp}  Ref ${o.ref}`).align('left').rule();
      b.size(1, 2).bold(true);
      for (const it of lines) b.line(`${it.qty} x ${it.name}`);
      b.bold(false).size(1, 1);
      if (o.note) b.rule().wrap(`NOTE: ${o.note}`);
      b.feed(3).cut();
    }
  }
  return b.bytes();
}

// ---------------------------------------------------------------------
// Web Bluetooth transport (minimal local typings; not in TS DOM lib)
// ---------------------------------------------------------------------
type BtChar = {
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValue(d: Uint8Array): Promise<void>;
  writeValueWithoutResponse?(d: Uint8Array): Promise<void>;
};
type BtService = { getCharacteristics(): Promise<BtChar[]> };
type BtServer = { connected: boolean; connect(): Promise<BtServer>; getPrimaryServices(): Promise<BtService[]> };
type BtDevice = { name?: string; gatt?: BtServer; addEventListener(t: string, cb: () => void): void };
type BtNavigator = { bluetooth?: { requestDevice(o: unknown): Promise<BtDevice> } };

// Common service UUIDs used by cheap 58mm BLE printers.
const PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

let device: BtDevice | null = null;
let characteristic: BtChar | null = null;

export const supportsWebBluetooth = () =>
  typeof navigator !== 'undefined' && Boolean((navigator as unknown as BtNavigator).bluetooth);

export const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

export const isPrinterConnected = () => Boolean(characteristic && device?.gatt?.connected);

export const printerName = () => device?.name ?? null;

async function findWritable(server: BtServer): Promise<BtChar> {
  for (const svc of await server.getPrimaryServices()) {
    for (const c of await svc.getCharacteristics()) {
      if (c.properties.writeWithoutResponse || c.properties.write) return c;
    }
  }
  throw new Error('No writable characteristic found on printer');
}

/** Must be called from a user gesture. Returns the printer name. */
export async function connectPrinter(): Promise<string> {
  const bt = (navigator as unknown as BtNavigator).bluetooth;
  if (!bt) throw new Error('Web Bluetooth not supported (use Chrome on Android over HTTPS)');
  device = await bt.requestDevice({ acceptAllDevices: true, optionalServices: PRINTER_SERVICES });
  device.addEventListener('gattserverdisconnected', () => {
    characteristic = null;
  });
  if (!device.gatt) throw new Error('Printer has no GATT server');
  const server = await device.gatt.connect();
  characteristic = await findWritable(server);
  return device.name ?? 'Printer';
}

async function ensureConnected(): Promise<BtChar | null> {
  if (characteristic && device?.gatt?.connected) return characteristic;
  if (device?.gatt) {
    try {
      characteristic = await findWritable(await device.gatt.connect());
      return characteristic;
    } catch {
      characteristic = null;
    }
  }
  return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function writeBluetooth(c: BtChar, bytes: Uint8Array) {
  const CHUNK = 100;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const part = bytes.slice(i, i + CHUNK);
    if (c.properties.writeWithoutResponse && c.writeValueWithoutResponse) await c.writeValueWithoutResponse(part);
    else await c.writeValue(part);
    await sleep(20);
  }
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Android RawBT app fallback (handles Classic-BT printers too). */
export function printViaRawBT(bytes: Uint8Array) {
  window.location.href = `intent:base64,${toBase64(bytes)}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
}

export async function printBytes(bytes: Uint8Array): Promise<'bluetooth' | 'rawbt'> {
  const c = await ensureConnected();
  if (c) {
    await writeBluetooth(c, bytes);
    return 'bluetooth';
  }
  if (isAndroid()) {
    printViaRawBT(bytes);
    return 'rawbt';
  }
  throw new Error('No printer connected');
}
