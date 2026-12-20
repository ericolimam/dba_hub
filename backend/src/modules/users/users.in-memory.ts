import { randomUUID } from "node:crypto";
import { listInMemory } from "../../lib/in-memory.js";
import type { ProfileRepository } from "../profiles/profiles.repository.js";
import type { User, UserInput, UserListParams, UserRepository } from "./users.repository.js";

export class InMemoryUserRepository implements UserRepository {
  public items: User[] = [];
  public passwords = new Map<string, string>();
  /** Simula a atividade (registos de auditoria): userId -> quantidade. */
  public activity = new Map<string, number>();

  /** Os perfis vêm do repositório de perfis, para o nome e o isSystem ficarem coerentes. */
  constructor(private readonly profiles: ProfileRepository) {}

  async list(params: UserListParams) {
    return listInMemory(this.items, params, {
      defaultSort: "name",
      searchIn: (item) => [item.name, item.email],
      sortValue: (item, sort) => item[sort],
      where: (item) => !params.profileId || item.profileId === params.profileId,
    });
  }

  async findById(id: string) {
    const item = this.items.find((candidate) => candidate.id === id);
    return item ? { ...item } : null;
  }

  async findIdByEmail(email: string) {
    return this.items.find((candidate) => candidate.email === email.toLowerCase())?.id ?? null;
  }

  async create({ passwordHash, ...data }: UserInput & { passwordHash: string }, createdById: string) {
    const now = new Date();
    const item: User = {
      id: randomUUID(),
      ...data,
      profile: await this.profileOf(data.profileId),
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.items.push(item);
    this.passwords.set(item.id, passwordHash);
    return { ...item };
  }

  async update(id: string, data: Partial<UserInput>) {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) throw new Error("not found");
    Object.assign(item, data, { updatedAt: new Date() });
    if (data.profileId) item.profile = await this.profileOf(data.profileId);
    return { ...item };
  }

  async delete(id: string) {
    this.items = this.items.filter((item) => item.id !== id);
  }

  async getPasswordHash(id: string) {
    return this.passwords.get(id) ?? null;
  }

  async setPasswordHash(id: string, passwordHash: string) {
    this.passwords.set(id, passwordHash);
  }

  async countActivity(id: string) {
    return this.activity.get(id) ?? 0;
  }

  async countActiveAdmins() {
    return this.items.filter((item) => item.active && item.profile.isSystem).length;
  }

  private async profileOf(profileId: string) {
    const profile = await this.profiles.findById(profileId);
    return { id: profileId, name: profile?.name ?? "?", isSystem: profile?.isSystem ?? false };
  }
}
