// Largura e altura de uma imagem guardada no R2, lidas do cabeçalho do arquivo
// (sem baixar a imagem inteira). Servem para o <img> já nascer com o espaço
// reservado e a página não "pular" quando a foto termina de carregar (CLS).

const CACHE = 'imgsize:';

/** Lê as dimensões de JPEG, PNG, GIF ou WebP a partir dos primeiros bytes. */
export function parseSize(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const u16be = (i) => (b[i] << 8) | b[i + 1];
  const u16le = (i) => b[i] | (b[i + 1] << 8);
  const u24le = (i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  const u32be = (i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  // PNG
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { width: u32be(16), height: u32be(20) };
  // GIF
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { width: u16le(6), height: u16le(8) };
  // WebP
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (chunk === 'VP8 ') return { width: u16le(26) & 0x3fff, height: u16le(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') return { width: u24le(24) + 1, height: u24le(27) + 1 };
    return null;
  }
  // JPEG: procura o marcador SOF (início do quadro), que traz altura e largura.
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      const len = u16be(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { width: u16be(i + 7), height: u16be(i + 5) };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** Dimensões de uma mídia do R2 (com cache no KV). Devolve null se não der para ler. */
export async function imageSize(env, key) {
  if (!key) return null;
  try {
    const cached = await env.KV.get(`${CACHE}${key}`, 'json');
    if (cached) return cached.width ? cached : null;
    const obj = await env.MEDIA.get(key, { range: { offset: 0, length: 131072 } });
    if (!obj) return null;
    const size = parseSize(new Uint8Array(await obj.arrayBuffer()));
    const ok = size && size.width > 0 && size.height > 0 ? size : null;
    await env.KV.put(`${CACHE}${key}`, JSON.stringify(ok || {}), { expirationTtl: 90 * 86400 });
    return ok;
  } catch {
    return null;
  }
}
