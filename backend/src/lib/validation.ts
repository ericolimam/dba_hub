import { isIP } from "node:net";
import { z } from "zod";

/** Cor em hexadecimal #rrggbb, guardada em minúsculas. */
export const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida (use #rrggbb)")
  .transform((value) => value.toLowerCase());

/** Endereço IPv4 ou IPv6. */
export const ipAddressSchema = z
  .string()
  .trim()
  .refine((value) => isIP(value) !== 0, "Endereço IP inválido");

export const idParams = z.object({ id: z.uuid() });

/** Para PATCH: todos os campos opcionais, mas pelo menos um. */
export function nonEmptyPatch<T extends z.ZodObject>(schema: T) {
  return schema.partial().refine((body) => Object.keys(body).length > 0, "Nada para atualizar");
}
