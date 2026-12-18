import { Errors } from "../../lib/errors.js";
import type { Actor } from "../auth/auth.service.js";
import type { ImageRepository } from "./images.repository.js";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/**
 * Tipos aceites, detetados pelos primeiros bytes (o mimetype enviado pelo cliente não é confiável).
 * SVG excluído: pode conter scripts.
 */
const SIGNATURES: { mimeType: string; matches: (b: Buffer) => boolean }[] = [
  {
    mimeType: "image/png",
    matches: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  { mimeType: "image/jpeg", matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mimeType: "image/webp",
    matches: (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
  },
  { mimeType: "image/gif", matches: (b) => ["GIF87a", "GIF89a"].includes(b.toString("ascii", 0, 6)) },
];

export function detectImageType(buffer: Buffer): string | null {
  return SIGNATURES.find((signature) => signature.matches(buffer))?.mimeType ?? null;
}

/**
 * Imagens (logótipos e fotos) guardadas na base de dados.
 * Cada imagem pertence a um único registo: quando o registo a troca ou é eliminado, a imagem é apagada.
 */
export class ImageService {
  constructor(private readonly repository: ImageRepository) {}

  async upload(actor: Actor, buffer: Buffer): Promise<{ id: string }> {
    if (buffer.length === 0) throw Errors.badRequest("FILE_EMPTY");
    if (buffer.length > MAX_IMAGE_BYTES) throw Errors.badRequest("FILE_TOO_LARGE");
    const mimeType = detectImageType(buffer);
    if (!mimeType) throw Errors.badRequest("FILE_TYPE_NOT_ALLOWED");
    return this.repository.create({ data: buffer, mimeType, createdById: actor.userId });
  }

  async get(id: string) {
    const image = await this.repository.findById(id);
    if (!image) throw Errors.notFound("IMAGE_NOT_FOUND");
    return image;
  }

  /** Valida uma referência a imagem recebida num formulário. */
  async assertExists(id: string | null | undefined) {
    if (id && !(await this.repository.exists(id))) throw Errors.badRequest("IMAGE_NOT_FOUND");
  }

  /** Apaga a imagem anterior de um registo quando foi trocada ou removida. */
  async release(previousId: string | null | undefined, currentId: string | null | undefined) {
    if (previousId && previousId !== currentId) await this.repository.delete(previousId);
  }
}
