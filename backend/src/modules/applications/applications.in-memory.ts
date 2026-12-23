import { randomUUID } from "node:crypto";
import { listInMemory, sameText } from "../../lib/in-memory.js";
import { toOptions } from "../../lib/options.js";
import type { ListParams } from "../../lib/pagination.js";
import type {
  Application,
  ApplicationInput,
  ApplicationRepository,
  ApplicationSort,
} from "./applications.repository.js";

export class InMemoryApplicationRepository implements ApplicationRepository {
  public items: Application[] = [];
  /** Simula bases de dados hospedadas: applicationId -> quantidade. */
  public dependents = new Map<string, number>();

  async list(params: ListParams<ApplicationSort>) {
    return listInMemory(this.items, params, {
      defaultSort: "name",
      searchIn: (item) => [item.name, item.description ?? ""],
      sortValue: (item, sort) => item[sort] ?? "",
    });
  }

  async options() {
    return toOptions(this.items);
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

  async create(data: ApplicationInput, createdById: string) {
    const now = new Date();
    const item: Application = {
      id: randomUUID(),
      ...data,
      createdAt: now,
      updatedAt: now,
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.items.push(item);
    return { ...item };
  }

  async update(id: string, data: Partial<ApplicationInput>) {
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
