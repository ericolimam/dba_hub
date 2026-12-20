/** Validação de IPv4/IPv6 no browser (o backend valida com `node:net`). */
const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export function isIpAddress(value: string): boolean {
  const text = value.trim();
  if (IPV4.test(text)) return true;
  // IPv6: o URL do browser normaliza e rejeita endereços inválidos
  if (!text.includes(":") || !/^[0-9a-fA-F:.]+$/.test(text)) return false;
  try {
    new URL(`http://[${text}]/`);
    return true;
  } catch {
    return false;
  }
}
