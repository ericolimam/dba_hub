import { randomUUID } from "node:crypto";
import { listInMemory, sameText } from "../../lib/in-memory.js";
import { toOptions } from "../../lib/options.js";
import type { ListParams } from "../../lib/pagination.js";
import type { VendorRepository } from "../vendors/vendors.repository.js";
import type {
  Dbms,
  DbmsInput,
  DbmsListParams,
  DbmsRepository,
  DbmsSort,
} from "./dbms.repository.js";

export class InMemoryDbmsRepository implements DbmsRepository {
  public items: Dbms[] = [];
  /** Simula bancos de dados: dbmsId -> quantidade. */
  public dependents = new Map<string, number>();

  /** Os fornecedores vêm do repositório de fornecedores, para o nome ficar coerente. */
  constructor(private readonly vendors: VendorRepository) {}

  async list(params: DbmsListParams) {
    return listInMemory(this.items, params as ListParams<DbmsSort>, {
      defaultSort: "name",
      searchIn: (item) => [item.name, item.vendor?.name ?? ""],
      sortValue: (item, sort) => (sort === "vendor" ? item.vendor?.name : item[sort]),
      where: (item) => !params.vendorId || item.vendorId === params.vendorId,
    });
  }

  async options() {
    return toOptions(this.items, (item) => ({ logoId: item.logoId }));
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

  async create(data: DbmsInput, createdById: string) {
    const now = new Date();
    const item: Dbms = {
      id: randomUUID(),
      ...data,
      vendor: await this.vendorOf(data.vendorId),
      createdAt: now,
      updatedAt: now,
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.items.push(item);
    return { ...item };
  }

  async update(id: string, data: Partial<DbmsInput>) {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) throw new Error("not found");
    Object.assign(item, data, { updatedAt: new Date() });
    if (data.vendorId !== undefined) item.vendor = await this.vendorOf(data.vendorId);
    return { ...item };
  }

  async delete(id: string) {
    this.items = this.items.filter((item) => item.id !== id);
  }

  async countDependents(id: string) {
    return this.dependents.get(id) ?? 0;
  }

  private async vendorOf(vendorId: string | null) {
    if (!vendorId) return null;
    const vendor = await this.vendors.findById(vendorId);
    return { id: vendorId, name: vendor?.name ?? "?", logoId: vendor?.logoId ?? null };
  }
}
