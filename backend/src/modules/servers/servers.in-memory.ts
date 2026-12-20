import { randomUUID } from "node:crypto";
import { listInMemory, sameText } from "../../lib/in-memory.js";
import { toOptions } from "../../lib/options.js";
import type { ListParams } from "../../lib/pagination.js";
import type { EnvironmentRepository } from "../environments/environments.repository.js";
import type { OperatingSystemRepository } from "../operating-systems/operating-systems.repository.js";
import type { Server, ServerInput, ServerListParams, ServerRepository, ServerSort } from "./servers.repository.js";

export class InMemoryServerRepository implements ServerRepository {
  public items: Server[] = [];

  /** Ambientes e SO vêm dos respetivos repositórios, para os nomes ficarem coerentes. */
  constructor(
    private readonly environments: EnvironmentRepository,
    private readonly operatingSystems: OperatingSystemRepository,
  ) {}

  async list(params: ServerListParams) {
    return listInMemory(this.items, params as ListParams<ServerSort>, {
      defaultSort: "name",
      searchIn: (item) => [item.name, item.ipAddress, item.environment.name, item.operatingSystem.name],
      sortValue: (item, sort) =>
        sort === "environment"
          ? item.environment.name
          : sort === "operatingSystem"
            ? `${item.operatingSystem.name} ${item.operatingSystem.version}`
            : item[sort],
      where: (item) =>
        (!params.environmentId || item.environmentId === params.environmentId) &&
        (!params.operatingSystemId || item.operatingSystemId === params.operatingSystemId) &&
        (!params.infraType || item.infraType === params.infraType),
    });
  }

  async options() {
    return toOptions(this.items, (item) => ({
      ipAddress: item.ipAddress,
      environment: { name: item.environment.name, color: item.environment.color },
    }));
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

  async create(data: ServerInput, createdById: string) {
    const now = new Date();
    const item: Server = {
      id: randomUUID(),
      ...data,
      environment: await this.environmentOf(data.environmentId),
      operatingSystem: await this.operatingSystemOf(data.operatingSystemId),
      createdAt: now,
      updatedAt: now,
      createdBy: { id: createdById, name: "Utilizador Teste" },
      databaseCount: 0,
    };
    this.items.push(item);
    return { ...item };
  }

  async update(id: string, data: Partial<ServerInput>) {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) throw new Error("not found");
    Object.assign(item, data, { updatedAt: new Date() });
    if (data.environmentId) item.environment = await this.environmentOf(data.environmentId);
    if (data.operatingSystemId) item.operatingSystem = await this.operatingSystemOf(data.operatingSystemId);
    return { ...item };
  }

  async delete(id: string) {
    this.items = this.items.filter((item) => item.id !== id);
  }

  private async environmentOf(id: string) {
    const environment = await this.environments.findById(id);
    return { id, name: environment?.name ?? "?", color: environment?.color ?? "#000000" };
  }

  private async operatingSystemOf(id: string) {
    const os = await this.operatingSystems.findById(id);
    return { id, name: os?.name ?? "?", version: os?.version ?? "?", logoId: os?.logoId ?? null };
  }
}
