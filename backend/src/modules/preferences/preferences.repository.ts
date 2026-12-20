import type { Prisma, PrismaClient } from "@prisma/client";

/** Valor JSON de uma preferência (null não é guardado: significa apagar). */
export type PreferenceValue = Prisma.InputJsonValue;

export interface PreferenceRepository {
  /** Todas as preferências do utilizador, por chave. */
  all(userId: string): Promise<Record<string, unknown>>;
  has(userId: string, key: string): Promise<boolean>;
  count(userId: string): Promise<number>;
  set(userId: string, key: string, value: PreferenceValue): Promise<void>;
  remove(userId: string, key: string): Promise<void>;
}

export class PrismaPreferenceRepository implements PreferenceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async all(userId: string) {
    const rows = await this.prisma.userPreference.findMany({ where: { userId }, select: { key: true, value: true } });
    return Object.fromEntries(rows.map((row) => [row.key, row.value]));
  }

  async has(userId: string, key: string) {
    return (await this.prisma.userPreference.count({ where: { userId, key } })) > 0;
  }

  count(userId: string) {
    return this.prisma.userPreference.count({ where: { userId } });
  }

  async set(userId: string, key: string, value: PreferenceValue) {
    await this.prisma.userPreference.upsert({
      where: { userId_key: { userId, key } },
      update: { value },
      create: { userId, key, value },
    });
  }

  async remove(userId: string, key: string) {
    await this.prisma.userPreference.deleteMany({ where: { userId, key } });
  }
}

/** Versão em memória (testes). */
export class InMemoryPreferenceRepository implements PreferenceRepository {
  private readonly items = new Map<string, Map<string, PreferenceValue>>();

  private of(userId: string) {
    let map = this.items.get(userId);
    if (!map) {
      map = new Map();
      this.items.set(userId, map);
    }
    return map;
  }

  async all(userId: string) {
    // Cópia profunda, como se viesse da base de dados
    return Object.fromEntries([...this.of(userId)].map(([key, value]) => [key, structuredClone(value)]));
  }

  async has(userId: string, key: string) {
    return this.of(userId).has(key);
  }

  async count(userId: string) {
    return this.of(userId).size;
  }

  async set(userId: string, key: string, value: PreferenceValue) {
    this.of(userId).set(key, structuredClone(value));
  }

  async remove(userId: string, key: string) {
    this.of(userId).delete(key);
  }
}
