import { Errors } from "../../lib/errors.js";
import type { Actor } from "../auth/auth.service.js";
import type { PreferenceRepository, PreferenceValue } from "./preferences.repository.js";

/** Máximo de preferências por utilizador (uma por lista, mais algumas folgas). */
export const MAX_PREFERENCES = 200;

/**
 * Preferências da interface do próprio utilizador (colunas das listas, etc.).
 * Não registam auditoria: não alteram dados do catálogo e mudam a cada clique.
 */
export class PreferenceService {
  constructor(private readonly repository: PreferenceRepository) {}

  list(actor: Actor) {
    return this.repository.all(actor.userId);
  }

  /** Grava (ou apaga, com `null`) a preferência `key` do utilizador. */
  async save(actor: Actor, key: string, value: PreferenceValue | null) {
    if (value === null) {
      await this.repository.remove(actor.userId, key);
      return;
    }
    const exists = await this.repository.has(actor.userId, key);
    if (!exists && (await this.repository.count(actor.userId)) >= MAX_PREFERENCES) {
      throw Errors.badRequest("PREFERENCE_LIMIT_REACHED");
    }
    await this.repository.set(actor.userId, key, value);
  }
}
