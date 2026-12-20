import { randomUUID } from "node:crypto";
import { listInMemory, sameText } from "../../lib/in-memory.js";
import { toOptions } from "../../lib/options.js";
import type { ListParams } from "../../lib/pagination.js";
import type { VendorRepository } from "../vendors/vendors.repository.js";
import type {
  OperatingSystem,
  OperatingSystemInput,
  OperatingSystemListParams,
  OperatingSystemRepository,
  OperatingSystemSort,
} from "./operating-systems.repository.js";

export class InMemoryOperatingSystemRepository implements OperatingSystemRepository {
  public items: OperatingSystem[] = [];
  /** Simula servidores e históricos: operatingSystemId -> quantidade. */
  public dependents = new Map<string, number>();

  /** Os fornecedores vêm do repositório de fornecedores, para o nome ficar coerente. */
  constructor(private readonly vendors: VendorRepository) {}

  async list(params: OperatingSystemListParams) {
    return listInMemory(this.items, params as ListParams<OperatingSystemSort>, {
      defaultSort: "name",
      searchIn: (item) => [item.name, item.version, item.vendor.name],
      sortValue: (item, sort) => (sort === "vendor" ? item.vendor.name : item[sort]),
      where: (item) => !params.vendorId || item.vendorId === params.vendorId,
    });
  }

  async options() {
    return toOptions(this.items, (item) => ({ version: item.version, logoId: item.logoId }));
  }

  // Devolve cópias, como o Prisma: o service compara o registo antes e depois de alterar.
  async findById(id: string) {
    const item = this.items.find((candidate) => candidate.id === id);
    return item ? { ...item } : null;
  }

  async findByNameAndVersion(name: string, version: string) {
    const item = this.items.find((candidate) => sameText(candidate.name, name) && sameText(candidate.version, version));
    return item ? { ...item } : null;
  }

  async create(data: OperatingSystemInput, createdById: string) {
    const now = new Date();
    const item: OperatingSystem = {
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

  async update(id: string, data: Partial<OperatingSystemInput>) {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) throw new Error("not found");
    Object.assign(item, data, { updatedAt: new Date() });
    if (data.vendorId) item.vendor = await this.vendorOf(data.vendorId);
    return { ...item };
  }

  async delete(id: string) {
    this.items = this.items.filter((item) => item.id !== id);
  }

  async countDependents(id: string) {
    return this.dependents.get(id) ?? 0;
  }

  private async vendorOf(vendorId: string) {
    const vendor = await this.vendors.findById(vendorId);
    return { id: vendorId, name: vendor?.name ?? "?", logoId: vendor?.logoId ?? null };
  }
}
