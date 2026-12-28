import { randomUUID } from "node:crypto";
import { listInMemory, sameText } from "../../lib/in-memory.js";
import type { ListParams } from "../../lib/pagination.js";
import type { DbmsRepository } from "../dbms/dbms.repository.js";
import type { OperatingSystemRepository } from "../operating-systems/operating-systems.repository.js";
import type { ServerRepository } from "../servers/servers.repository.js";
import type { ServiceRepository } from "../services/services.repository.js";
import type { ApplicationRepository } from "../applications/applications.repository.js";
import type {
  Database,
  DatabaseInput,
  DatabaseListParams,
  DatabaseRepository,
  DatabaseServiceEntry,
  DatabaseSort,
  DbmsVersionEntry,
  DbmsVersionInput,
  HostedDatabaseEntry,
  HostedDatabaseInput,
  OsVersionEntry,
  OsVersionInput,
} from "./databases.repository.js";

/** O que fica guardado; o resto (servidor, ambiente, SGBD, versões atuais) é calculado na leitura. */
type StoredDatabase = Pick<
  Database,
  "id" | "name" | "serverId" | "dbmsId" | "description" | "isBackup" | "isReplica" | "active" | "createdAt" | "updatedAt" | "createdBy"
>;
type StoredOsVersion = Omit<OsVersionEntry, "operatingSystem">;
type StoredService = Omit<DatabaseServiceEntry, "service">;

/** Mesma ordem do Prisma: data de aplicação (sem data no fim) e depois a mais recente registada. */
function byHistory(a: { appliedAt: Date | null; createdAt: Date }, b: { appliedAt: Date | null; createdAt: Date }) {
  if (a.appliedAt && b.appliedAt && a.appliedAt.getTime() !== b.appliedAt.getTime()) {
    return b.appliedAt.getTime() - a.appliedAt.getTime();
  }
  if (a.appliedAt && !b.appliedAt) return -1;
  if (!a.appliedAt && b.appliedAt) return 1;
  return b.createdAt.getTime() - a.createdAt.getTime();
}

export class InMemoryDatabaseRepository implements DatabaseRepository {
  public items: StoredDatabase[] = [];
  public dbmsVersionItems: DbmsVersionEntry[] = [];
  public osVersionItems: StoredOsVersion[] = [];
  public serviceItems: StoredService[] = [];
  public hostedDatabaseItems: HostedDatabaseEntry[] = [];
  /** Relógio interno, para as entradas criadas no mesmo instante ficarem ordenadas. */
  private tick = 0;

  constructor(
    private readonly deps: {
      servers: ServerRepository;
      dbms: DbmsRepository;
      operatingSystems: OperatingSystemRepository;
      services: ServiceRepository;
      /** Para o nome das aplicações das bases de dados (opcional nos testes que não as usam). */
      applications?: ApplicationRepository;
    },
  ) {}

  private async applicationRefs(ids: string[]) {
    const refs = await Promise.all(
      ids.map(async (id) => ({ id, name: (await this.deps.applications?.findById(id))?.name ?? "" })),
    );
    return refs.sort((a, b) => a.name.localeCompare(b.name));
  }

  async list(params: DatabaseListParams) {
    const all = await Promise.all(this.items.map((item) => this.expand(item)));
    return listInMemory(all, params as ListParams<DatabaseSort>, {
      defaultSort: "name",
      searchIn: (item) => [
        item.name,
        item.description ?? "",
        item.server.name,
        item.server.ipAddress,
        item.dbms.name,
        ...this.hostedDatabaseItems.filter((entry) => entry.databaseId === item.id).map((entry) => entry.name),
      ],
      sortValue: (item, sort) =>
        sort === "server"
          ? item.server.name
          : sort === "environment"
            ? item.environment.name
            : sort === "dbms"
              ? item.dbms.name
              : item[sort],
      where: (item) =>
        (!params.serverId || item.serverId === params.serverId) &&
        (!params.environmentId || item.environment.id === params.environmentId) &&
        (!params.dbmsId || item.dbmsId === params.dbmsId) &&
        (!params.serviceId || item.services.some((service) => service.id === params.serviceId)) &&
        (params.backup === undefined || item.isBackup === params.backup) &&
        (params.replica === undefined || item.isReplica === params.replica),
    });
  }

  async findById(id: string) {
    const item = this.items.find((candidate) => candidate.id === id);
    return item ? this.expand(item) : null;
  }

  async findByServerAndName(serverId: string, name: string) {
    const item = this.items.find((candidate) => candidate.serverId === serverId && sameText(candidate.name, name));
    return item ? this.expand(item) : null;
  }

  async create(data: DatabaseInput, createdById: string) {
    const now = this.now();
    const item: StoredDatabase = {
      id: randomUUID(),
      ...data,
      createdAt: now,
      updatedAt: now,
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.items.push(item);
    return this.expand(item);
  }

  async update(id: string, data: Partial<DatabaseInput>) {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item) throw new Error("not found");
    Object.assign(item, data, { updatedAt: this.now() });
    return this.expand(item);
  }

  async delete(id: string) {
    this.items = this.items.filter((item) => item.id !== id);
    this.dbmsVersionItems = this.dbmsVersionItems.filter((entry) => entry.databaseId !== id);
    this.osVersionItems = this.osVersionItems.filter((entry) => entry.databaseId !== id);
    this.serviceItems = this.serviceItems.filter((entry) => entry.databaseId !== id);
    this.hostedDatabaseItems = this.hostedDatabaseItems.filter((entry) => entry.databaseId !== id);
  }

  // ---- Histórico de versões do SGBD ----

  async dbmsVersions(databaseId: string) {
    return this.dbmsVersionItems
      .filter((entry) => entry.databaseId === databaseId)
      .sort(byHistory)
      .map((entry) => ({ ...entry }));
  }

  async findDbmsVersion(databaseId: string, id: string) {
    const entry = this.dbmsVersionItems.find((item) => item.id === id && item.databaseId === databaseId);
    return entry ? { ...entry } : null;
  }

  async createDbmsVersion(databaseId: string, data: DbmsVersionInput, createdById: string) {
    if (data.isCurrent) this.clearCurrent(this.dbmsVersionItems, databaseId);
    const entry: DbmsVersionEntry = {
      id: randomUUID(),
      databaseId,
      ...data,
      createdAt: this.now(),
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.dbmsVersionItems.push(entry);
    return { ...entry };
  }

  async updateDbmsVersion(databaseId: string, id: string, data: Partial<DbmsVersionInput>) {
    if (data.isCurrent) this.clearCurrent(this.dbmsVersionItems, databaseId);
    const entry = this.dbmsVersionItems.find((item) => item.id === id);
    if (!entry) throw new Error("not found");
    Object.assign(entry, data);
    return { ...entry };
  }

  async deleteDbmsVersion(databaseId: string, id: string) {
    this.dbmsVersionItems = this.removeEntry(this.dbmsVersionItems, databaseId, id);
  }

  // ---- Histórico de versões do SO ----

  async osVersions(databaseId: string) {
    const entries = this.osVersionItems.filter((entry) => entry.databaseId === databaseId).sort(byHistory);
    return Promise.all(entries.map((entry) => this.expandOs(entry)));
  }

  async findOsVersion(databaseId: string, id: string) {
    const entry = this.osVersionItems.find((item) => item.id === id && item.databaseId === databaseId);
    return entry ? this.expandOs(entry) : null;
  }

  async createOsVersion(databaseId: string, data: OsVersionInput, createdById: string) {
    if (data.isCurrent) this.clearCurrent(this.osVersionItems, databaseId);
    const entry: StoredOsVersion = {
      id: randomUUID(),
      databaseId,
      ...data,
      createdAt: this.now(),
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.osVersionItems.push(entry);
    return this.expandOs(entry);
  }

  async updateOsVersion(databaseId: string, id: string, data: Partial<OsVersionInput>) {
    if (data.isCurrent) this.clearCurrent(this.osVersionItems, databaseId);
    const entry = this.osVersionItems.find((item) => item.id === id);
    if (!entry) throw new Error("not found");
    Object.assign(entry, data);
    return this.expandOs(entry);
  }

  async deleteOsVersion(databaseId: string, id: string) {
    this.osVersionItems = this.removeEntry(this.osVersionItems, databaseId, id);
  }

  // ---- Bases de dados da instância ----

  async hostedDatabases(databaseId: string) {
    return this.hostedDatabaseItems
      .filter((entry) => entry.databaseId === databaseId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((entry) => ({ ...entry }));
  }

  async hostedDatabasesOf(databaseIds: string[]) {
    const ids = new Set(databaseIds);
    return this.hostedDatabaseItems
      .filter((entry) => ids.has(entry.databaseId))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((entry) => ({ ...entry }));
  }

  async findHostedDatabase(databaseId: string, id: string) {
    const entry = this.hostedDatabaseItems.find((item) => item.id === id && item.databaseId === databaseId);
    return entry ? { ...entry } : null;
  }

  async findHostedDatabaseByName(databaseId: string, name: string) {
    const entry = this.hostedDatabaseItems.find((item) => item.databaseId === databaseId && sameText(item.name, name));
    return entry ? { ...entry } : null;
  }

  async createHostedDatabase(databaseId: string, { applicationIds, ...data }: HostedDatabaseInput, createdById: string) {
    const entry: HostedDatabaseEntry = {
      id: randomUUID(),
      databaseId,
      ...data,
      applications: await this.applicationRefs(applicationIds),
      createdAt: this.now(),
      createdBy: { id: createdById, name: "Utilizador Teste" },
    };
    this.hostedDatabaseItems.push(entry);
    return { ...entry };
  }

  async updateHostedDatabase(id: string, { applicationIds, ...data }: Partial<HostedDatabaseInput>) {
    const entry = this.hostedDatabaseItems.find((item) => item.id === id);
    if (!entry) throw new Error("not found");
    Object.assign(entry, data);
    if (applicationIds) entry.applications = await this.applicationRefs(applicationIds);
    return { ...entry };
  }

  async deleteHostedDatabase(id: string) {
    this.hostedDatabaseItems = this.hostedDatabaseItems.filter((item) => item.id !== id);
  }

  // ---- Serviços associados ----

  async services(databaseId: string) {
    const entries = await Promise.all(
      this.serviceItems.filter((entry) => entry.databaseId === databaseId).map((entry) => this.expandService(entry)),
    );
    return entries.sort((a, b) => a.service.name.localeCompare(b.service.name));
  }

  async findService(databaseId: string, serviceId: string) {
    const entry = this.serviceItems.find((item) => item.databaseId === databaseId && item.serviceId === serviceId);
    return entry ? this.expandService(entry) : null;
  }

  async addService(databaseId: string, serviceId: string, notes: string | null) {
    const entry: StoredService = { databaseId, serviceId, notes, createdAt: this.now() };
    this.serviceItems.push(entry);
    return this.expandService(entry);
  }

  async updateService(databaseId: string, serviceId: string, notes: string | null) {
    const entry = this.serviceItems.find((item) => item.databaseId === databaseId && item.serviceId === serviceId);
    if (!entry) throw new Error("not found");
    entry.notes = notes;
    return this.expandService(entry);
  }

  async removeService(databaseId: string, serviceId: string) {
    this.serviceItems = this.serviceItems.filter(
      (item) => !(item.databaseId === databaseId && item.serviceId === serviceId),
    );
  }

  // ---- Auxiliares ----

  private now() {
    return new Date(Date.now() + this.tick++);
  }

  private clearCurrent(entries: { databaseId: string; isCurrent: boolean }[], databaseId: string) {
    for (const entry of entries) if (entry.databaseId === databaseId) entry.isCurrent = false;
  }

  /** Remove a entrada; se era a atual, a mais recente das restantes passa a atual. */
  private removeEntry<T extends { id: string; databaseId: string; isCurrent: boolean; appliedAt: Date | null; createdAt: Date }>(
    entries: T[],
    databaseId: string,
    id: string,
  ) {
    const removed = entries.find((entry) => entry.id === id);
    const rest = entries.filter((entry) => entry.id !== id);
    if (removed?.isCurrent) {
      const next = rest.filter((entry) => entry.databaseId === databaseId).sort(byHistory)[0];
      if (next) next.isCurrent = true;
    }
    return rest;
  }

  private async expand(item: StoredDatabase): Promise<Database> {
    const server = await this.deps.servers.findById(item.serverId);
    const dbms = await this.deps.dbms.findById(item.dbmsId);
    const currentDbms = this.dbmsVersionItems.find((entry) => entry.databaseId === item.id && entry.isCurrent);
    const currentOs = this.osVersionItems.find((entry) => entry.databaseId === item.id && entry.isCurrent);
    const services = await this.services(item.id);
    return {
      ...item,
      server: { id: item.serverId, name: server?.name ?? "?", ipAddress: server?.ipAddress ?? "?" },
      environment: server?.environment ?? { id: "?", name: "?", color: "#000000" },
      dbms: { id: item.dbmsId, name: dbms?.name ?? "?", logoId: dbms?.logoId ?? null },
      currentDbmsVersion: currentDbms?.version ?? null,
      currentOperatingSystem: currentOs ? (await this.expandOs(currentOs)).operatingSystem : null,
      services: services.map((entry) => entry.service),
      hostedDatabaseCount: this.hostedDatabaseItems.filter((entry) => entry.databaseId === item.id).length,
    };
  }

  private async expandOs(entry: StoredOsVersion): Promise<OsVersionEntry> {
    const os = await this.deps.operatingSystems.findById(entry.operatingSystemId);
    return {
      ...entry,
      operatingSystem: {
        id: entry.operatingSystemId,
        name: os?.name ?? "?",
        version: os?.version ?? "?",
        logoId: os?.logoId ?? null,
      },
    };
  }

  private async expandService(entry: StoredService): Promise<DatabaseServiceEntry> {
    const service = await this.deps.services.findById(entry.serviceId);
    return { ...entry, service: { id: entry.serviceId, name: service?.name ?? "?" } };
  }
}
