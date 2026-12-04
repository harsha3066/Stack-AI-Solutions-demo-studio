// Server-only: the link a phone can open for a demo page, and its QR code.
//
//  1. DEMO_PUBLIC_URL (e.g. https://demos.stackaisolutions.com) when set: the live site, works anywhere.
//  2. The site's own address when it is already opened by a real hostname or IP (deployed, or opened over Wi-Fi).
//  3. On localhost: this computer's Wi-Fi / LAN address (http://192.168.x.x:3000/...), for phones on the same Wi-Fi.

import os from "node:os";
import QRCode from "qrcode";

export type ShareKind = "public" | "wifi" | "local-only";
export type ShareLink = { url: string; kind: ShareKind; svg: string };

const VIRTUAL = /(vethernet|wsl|virtualbox|vmware|hyper-v|docker|loopback|tailscale|zerotier|vpn|bluetooth)/i;
const isPrivate = (ip: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const isLocalHost = (host: string) => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1|0\.0\.0\.0)$/i.test(host);

/** This computer's address on the local network (Wi-Fi or Ethernet), or null. */
export function lanAddress(): string | null {
  const found: { name: string; ip: string }[] = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family === "IPv4" && !a.internal && isPrivate(a.address) && !VIRTUAL.test(name)) found.push({ name, ip: a.address });
    }
  }
  // Prefer Wi-Fi / Ethernet adapters, then home-router style 192.168.x.x addresses.
  found.sort(
    (a, b) =>
      Number(/wi-?fi|wlan|ethernet|en\d/i.test(b.name)) - Number(/wi-?fi|wlan|ethernet|en\d/i.test(a.name)) ||
      Number(b.ip.startsWith("192.168.")) - Number(a.ip.startsWith("192.168.")),
  );
  return found[0]?.ip ?? null;
}

/** `path` must be a page of this site (e.g. "/demos/whatsapp"). `requestUrl` is the URL the page was opened with. */
export async function shareLink(path: string, requestUrl: string): Promise<ShareLink> {
  const here = new URL(requestUrl);
  const publicBase = process.env.DEMO_PUBLIC_URL?.trim().replace(/\/$/, "");
  let url: string;
  let kind: ShareKind;
  if (publicBase) {
    url = `${publicBase}${path}`;
    kind = "public";
  } else if (!isLocalHost(here.hostname)) {
    url = `${here.origin}${path}`;
    kind = isPrivate(here.hostname) ? "wifi" : "public";
  } else {
    const ip = lanAddress();
    url = ip ? `${here.protocol}//${ip}${here.port ? `:${here.port}` : ""}${path}` : `${here.origin}${path}`;
    kind = ip ? "wifi" : "local-only";
  }
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b141a", light: "#ffffff" } });
  return { url, kind, svg };
}
