import { randomUUID } from "node:crypto";
import { listInMemory, sameText } from "../../lib/in-memory.js";
import { toOptions } from "../../lib/options.js";
import type { ListParams } from "../../lib/pagination.js";
import type {
  Environment,
  EnvironmentInput,
  EnvironmentRepository,
  EnvironmentSort,
} from "./environments.repository.js";

export class InMemoryEnvironmentRepository implements EnvironmentRepository {
  public items: Environment[] = [];
  /** Simula servidores: environmentId -> quantidade. */
  public dependents = new Map<string, number>();

  async list(params: ListParams<EnvironmentSort>) {
    return listInMemory(this.items, params, {
      defaultSort: "name",
      searchIn: (item) => [item.name],
      sortValue: (item, sort) => item[sort],
    });
  }

  async options() {
    return toOptions(this.items, (item) => ({ color: item.color }));
  }

  // Devolve cópias, como o Prisma: o service compara o registo antes e depois de alterar.
  async findById(id: string) {
    const item = this.items.find((candidate) => candidate.id === id);
    return item ? { ...item } : null;
  }

  async findByName(name: string) {
    const item = this.items.find((candidate) => sameText(candidate.name, name));
    return item ? { ...item } : null;
  }

  async create(data: EnvironmentInput, createdById: string) {
    const now = new Date();
    const item: Environment = {
      id: randomUUID(),
      ...data,
      createdAt: now,
      updatedAt: now,
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.items.push(item);
    return { ...item };
  }

  async update(id: string, data: Partial<EnvironmentInput>) {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) throw new Error("not found");
    Object.assign(item, data, { updatedAt: new Date() });
    return { ...item };
  }

  async delete(id: string) {
    this.items = this.items.filter((item) => item.id !== id);
  }

  async countDependents(id: string) {
    return this.dependents.get(id) ?? 0;
  }
}
