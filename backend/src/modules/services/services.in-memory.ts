import { randomUUID } from "node:crypto";
import { listInMemory, sameText } from "../../lib/in-memory.js";
import { toOptions } from "../../lib/options.js";
import type { ListParams } from "../../lib/pagination.js";
import type {
  Service,
  ServiceInput,
  ServiceRepository,
  ServiceSort,
} from "./services.repository.js";

export class InMemoryServiceRepository implements ServiceRepository {
  public items: Service[] = [];
  /** Simula bancos de dados: serviceId -> quantidade. */
  public dependents = new Map<string, number>();

  async list(params: ListParams<ServiceSort>) {
    return listInMemory(this.items, params, {
      defaultSort: "name",
      searchIn: (item) => [item.name],
      sortValue: (item, sort) => item[sort],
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

  async create(data: ServiceInput, createdById: string) {
    const now = new Date();
    const item: Service = {
      id: randomUUID(),
      ...data,
      createdAt: now,
      updatedAt: now,
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.items.push(item);
    return { ...item };
  }

  async update(id: string, data: Partial<ServiceInput>) {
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
