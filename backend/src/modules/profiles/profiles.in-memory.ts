import { randomUUID } from "node:crypto";
import { listInMemory, sameText } from "../../lib/in-memory.js";
import type { ListParams } from "../../lib/pagination.js";
import { normalizeMatrix } from "../../shared/modules.js";
import type { Profile, ProfileInput, ProfileRepository, ProfileSort } from "./profiles.repository.js";

export class InMemoryProfileRepository implements ProfileRepository {
  public items: Profile[] = [];

  async list(params: ListParams<ProfileSort>) {
    return listInMemory(this.items, params, {
      defaultSort: "name",
      searchIn: (item) => [item.name, item.description ?? ""],
      sortValue: (item, sort) => item[sort],
    });
  }

  async options() {
    return [...this.items]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ id, name, active }) => ({ id, name, active }));
  }

  // Devolve cópias, como o Prisma: o service compara o registo antes e depois de alterar.
  async findById(id: string) {
    const item = this.items.find((candidate) => candidate.id === id);
    return item ? copy(item) : null;
  }

  async findByName(name: string) {
    const item = this.items.find((candidate) => sameText(candidate.name, name));
    return item ? copy(item) : null;
  }

  async create(data: ProfileInput, createdById: string) {
    const now = new Date();
    const item: Profile = {
      id: randomUUID(),
      ...data,
      permissions: normalizeMatrix(data.permissions),
      isSystem: false,
      userCount: 0,
      createdAt: now,
      updatedAt: now,
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.items.push(item);
    return copy(item);
  }

  async update(id: string, data: Partial<ProfileInput>) {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) throw new Error("not found");
    Object.assign(item, data, { updatedAt: new Date() });
    return copy(item);
  }

  async delete(id: string) {
    this.items = this.items.filter((item) => item.id !== id);
  }
}

function copy(profile: Profile): Profile {
  return { ...profile, permissions: profile.permissions.map((row) => ({ ...row })) };
}
