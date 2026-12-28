import { Errors } from "../../lib/errors.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { DbmsService } from "../dbms/dbms.service.js";
import type { OperatingSystemService } from "../operating-systems/operating-systems.service.js";
import { operatingSystemLabel } from "../operating-systems/operating-systems.service.js";
import type { ServerService } from "../servers/servers.service.js";
import type { ServiceService } from "../services/services.service.js";
import type { ApplicationService } from "../applications/applications.service.js";
import type {
  Database,
  DatabaseInput,
  DatabaseListParams,
  DatabaseRepository,
  DbmsVersionInput,
  HostedDatabaseEntry,
  HostedDatabaseInput,
  OsVersionInput,
} from "./databases.repository.js";

const MODULE = "databases";

/** Limite de bancos de dados numa exportação (muito acima do catálogo atual). */
export const EXPORT_MAX_DATABASES = 5000;

export type DatabaseExportParams = Omit<DatabaseListParams, "limit" | "offset">;

/** Banco de dados exportado, com as suas bases de dados. */
export interface DatabaseExportRow extends Database {
  hostedDatabases: HostedDatabaseEntry[];
}

/**
 * Bancos de dados e as suas sublistas (histórico de versões do SGBD e do SO, serviços associados).
 * As sublistas fazem parte do banco de dados: ver exige `databases.view` e alterar `databases.edit`.
 * Cada alteração numa sublista fica na auditoria do módulo, com o nome do banco de dados.
 */
export class DatabaseService {
  constructor(
    private readonly repository: DatabaseRepository,
    private readonly deps: {
      servers: ServerService;
      dbms: DbmsService;
      operatingSystems: OperatingSystemService;
      services: ServiceService;
      applications: ApplicationService;
      audit: AuditService;
    },
  ) {}

  private get audit() {
    return this.deps.audit;
  }

  list(params: DatabaseListParams) {
    return this.repository.list(params);
  }

  /**
   * Todos os bancos de dados que correspondem aos filtros da lista (sem paginação), pela mesma ordem,
   * cada um com as suas bases de dados. O frontend gera o Excel a partir daqui.
   */
  async export(params: DatabaseExportParams): Promise<{ data: DatabaseExportRow[]; total: number }> {
    const { data, total } = await this.repository.list({ ...params, limit: EXPORT_MAX_DATABASES, offset: 0 });
    const hosted = await this.repository.hostedDatabasesOf(data.map((database) => database.id));
    const byDatabase = new Map<string, HostedDatabaseEntry[]>();
    for (const entry of hosted) byDatabase.set(entry.databaseId, [...(byDatabase.get(entry.databaseId) ?? []), entry]);
    return {
      data: data.map((database) => ({ ...database, hostedDatabases: byDatabase.get(database.id) ?? [] })),
      total,
    };
  }

  async get(id: string) {
    const database = await this.repository.findById(id);
    if (!database) throw Errors.notFound("DATABASE_NOT_FOUND");
    return database;
  }

  async create(actor: Actor, input: DatabaseInput) {
    await this.deps.servers.assertSelectable(input.serverId);
    await this.deps.dbms.assertSelectable(input.dbmsId);
    await this.assertNameAvailable(input.serverId, input.name);
    const database = await this.repository.create(input, actor.userId);
    await this.audit.created(actor, MODULE, database, database.name);
    return database;
  }

  async update(actor: Actor, id: string, input: Partial<DatabaseInput>) {
    const before = await this.get(id);
    if (input.serverId !== undefined) await this.deps.servers.assertSelectable(input.serverId, before.serverId);
    if (input.dbmsId !== undefined) await this.deps.dbms.assertSelectable(input.dbmsId, before.dbmsId);
    if (input.name !== undefined || input.serverId !== undefined) {
      await this.assertNameAvailable(input.serverId ?? before.serverId, input.name ?? before.name, id);
    }
    const database = await this.repository.update(id, input);
    await this.audit.updated(actor, MODULE, before, database, database.name);
    return database;
  }

  /** Elimina o banco de dados com o seu histórico (nada mais o referencia). */
  async remove(actor: Actor, id: string) {
    const database = await this.get(id);
    await this.repository.delete(id);
    await this.audit.deleted(actor, MODULE, database, database.name);
  }

  // ---- Histórico de versões do SGBD ----

  async dbmsVersions(databaseId: string) {
    await this.get(databaseId);
    return this.repository.dbmsVersions(databaseId);
  }

  async addDbmsVersion(actor: Actor, databaseId: string, input: DbmsVersionInput) {
    const database = await this.get(databaseId);
    // A primeira versão registada é sempre a atual
    const isFirst = (await this.repository.dbmsVersions(databaseId)).length === 0;
    const entry = await this.repository.createDbmsVersion(
      databaseId,
      { ...input, isCurrent: input.isCurrent || isFirst },
      actor.userId,
    );
    await this.audit.created(actor, MODULE, entry, dbmsVersionLabel(database, entry.version));
    return entry;
  }

  async updateDbmsVersion(actor: Actor, databaseId: string, id: string, input: Partial<DbmsVersionInput>) {
    const database = await this.get(databaseId);
    const before = await this.repository.findDbmsVersion(databaseId, id);
    if (!before) throw Errors.notFound("DBMS_VERSION_NOT_FOUND");
    // A versão atual só deixa de o ser quando outra é marcada como atual
    if (before.isCurrent && input.isCurrent === false) throw Errors.badRequest("CURRENT_VERSION_REQUIRED");
    const entry = await this.repository.updateDbmsVersion(databaseId, id, input);
    await this.audit.updated(actor, MODULE, before, entry, dbmsVersionLabel(database, entry.version));
    return entry;
  }

  async removeDbmsVersion(actor: Actor, databaseId: string, id: string) {
    const database = await this.get(databaseId);
    const entry = await this.repository.findDbmsVersion(databaseId, id);
    if (!entry) throw Errors.notFound("DBMS_VERSION_NOT_FOUND");
    await this.repository.deleteDbmsVersion(databaseId, id);
    await this.audit.deleted(actor, MODULE, entry, dbmsVersionLabel(database, entry.version));
  }

  // ---- Histórico de versões do SO ----

  async osVersions(databaseId: string) {
    await this.get(databaseId);
    return this.repository.osVersions(databaseId);
  }

  async addOsVersion(actor: Actor, databaseId: string, input: OsVersionInput) {
    const database = await this.get(databaseId);
    await this.deps.operatingSystems.assertSelectable(input.operatingSystemId);
    const isFirst = (await this.repository.osVersions(databaseId)).length === 0;
    const entry = await this.repository.createOsVersion(
      databaseId,
      { ...input, isCurrent: input.isCurrent || isFirst },
      actor.userId,
    );
    await this.audit.created(actor, MODULE, entry, osVersionLabel(database, entry.operatingSystem));
    return entry;
  }

  async updateOsVersion(actor: Actor, databaseId: string, id: string, input: Partial<OsVersionInput>) {
    const database = await this.get(databaseId);
    const before = await this.repository.findOsVersion(databaseId, id);
    if (!before) throw Errors.notFound("OS_VERSION_NOT_FOUND");
    if (before.isCurrent && input.isCurrent === false) throw Errors.badRequest("CURRENT_VERSION_REQUIRED");
    if (input.operatingSystemId !== undefined) {
      await this.deps.operatingSystems.assertSelectable(input.operatingSystemId, before.operatingSystemId);
    }
    const entry = await this.repository.updateOsVersion(databaseId, id, input);
    await this.audit.updated(actor, MODULE, before, entry, osVersionLabel(database, entry.operatingSystem));
    return entry;
  }

  async removeOsVersion(actor: Actor, databaseId: string, id: string) {
    const database = await this.get(databaseId);
    const entry = await this.repository.findOsVersion(databaseId, id);
    if (!entry) throw Errors.notFound("OS_VERSION_NOT_FOUND");
    await this.repository.deleteOsVersion(databaseId, id);
    await this.audit.deleted(actor, MODULE, entry, osVersionLabel(database, entry.operatingSystem));
  }

  // ---- Bases de dados da instância ----

  async hostedDatabases(databaseId: string) {
    await this.get(databaseId);
    return this.repository.hostedDatabases(databaseId);
  }

  async addHostedDatabase(actor: Actor, databaseId: string, input: HostedDatabaseInput) {
    const database = await this.get(databaseId);
    await this.assertHostedNameAvailable(databaseId, input.name);
    await this.assertApplicationsSelectable(input.applicationIds);
    const entry = await this.repository.createHostedDatabase(databaseId, input, actor.userId);
    await this.audit.created(actor, MODULE, entry, `${database.name} · ${entry.name}`);
    return entry;
  }

  async updateHostedDatabase(actor: Actor, databaseId: string, id: string, input: Partial<HostedDatabaseInput>) {
    const database = await this.get(databaseId);
    const before = await this.repository.findHostedDatabase(databaseId, id);
    if (!before) throw Errors.notFound("HOSTED_DATABASE_NOT_FOUND");
    if (input.name !== undefined) await this.assertHostedNameAvailable(databaseId, input.name, id);
    if (input.applicationIds) {
      await this.assertApplicationsSelectable(
        input.applicationIds,
        before.applications.map((application) => application.id),
      );
    }
    const entry = await this.repository.updateHostedDatabase(id, input);
    await this.audit.updated(actor, MODULE, before, entry, `${database.name} · ${entry.name}`);
    return entry;
  }

  async removeHostedDatabase(actor: Actor, databaseId: string, id: string) {
    const database = await this.get(databaseId);
    const entry = await this.repository.findHostedDatabase(databaseId, id);
    if (!entry) throw Errors.notFound("HOSTED_DATABASE_NOT_FOUND");
    await this.repository.deleteHostedDatabase(id);
    await this.audit.deleted(actor, MODULE, entry, `${database.name} · ${entry.name}`);
  }

  /** As aplicações têm de existir e estar ativas (as que já estavam associadas mantêm-se, mesmo inativas). */
  private async assertApplicationsSelectable(ids: string[], previousIds: string[] = []) {
    for (const id of ids) {
      await this.deps.applications.assertSelectable(id, previousIds.includes(id) ? id : null);
    }
  }

  private async assertHostedNameAvailable(databaseId: string, name: string, exceptId?: string) {
    const existing = await this.repository.findHostedDatabaseByName(databaseId, name);
    if (existing && existing.id !== exceptId) throw Errors.conflict("HOSTED_DATABASE_NAME_TAKEN");
  }

  // ---- Serviços associados ----

  async services(databaseId: string) {
    await this.get(databaseId);
    return this.repository.services(databaseId);
  }

  async addService(actor: Actor, databaseId: string, serviceId: string, notes: string | null) {
    const database = await this.get(databaseId);
    await this.deps.services.assertSelectable(serviceId);
    if (await this.repository.findService(databaseId, serviceId)) throw Errors.conflict("DATABASE_SERVICE_EXISTS");
    const entry = await this.repository.addService(databaseId, serviceId, notes);
    await this.audit.created(actor, MODULE, serviceAuditView(entry), serviceLabel(database, entry.service.name));
    return entry;
  }

  async updateService(actor: Actor, databaseId: string, serviceId: string, notes: string | null) {
    const database = await this.get(databaseId);
    const before = await this.repository.findService(databaseId, serviceId);
    if (!before) throw Errors.notFound("DATABASE_SERVICE_NOT_FOUND");
    const entry = await this.repository.updateService(databaseId, serviceId, notes);
    await this.audit.updated(
      actor,
      MODULE,
      serviceAuditView(before),
      serviceAuditView(entry),
      serviceLabel(database, entry.service.name),
    );
    return entry;
  }

  async removeService(actor: Actor, databaseId: string, serviceId: string) {
    const database = await this.get(databaseId);
    const entry = await this.repository.findService(databaseId, serviceId);
    if (!entry) throw Errors.notFound("DATABASE_SERVICE_NOT_FOUND");
    await this.repository.removeService(databaseId, serviceId);
    await this.audit.deleted(actor, MODULE, serviceAuditView(entry), serviceLabel(database, entry.service.name));
  }

  private async assertNameAvailable(serverId: string, name: string, exceptId?: string) {
    const existing = await this.repository.findByServerAndName(serverId, name);
    if (existing && existing.id !== exceptId) throw Errors.conflict("DATABASE_NAME_TAKEN");
  }
}

// Rótulos na auditoria: "ERP · SGBD 16.2", "ERP · SO Windows Server 2022", "ERP · Backup"
const dbmsVersionLabel = (database: Database, version: string) => `${database.name} · ${database.dbms.name} ${version}`;
const osVersionLabel = (database: Database, os: { name: string; version: string }) =>
  `${database.name} · ${operatingSystemLabel(os)}`;
const serviceLabel = (database: Database, service: string) => `${database.name} · ${service}`;

/** A associação não tem id próprio: na auditoria fica com o id do banco de dados. */
const serviceAuditView = (entry: { databaseId: string; service: { id: string; name: string }; notes: string | null }) => ({
  id: entry.databaseId,
  service: entry.service,
  notes: entry.notes,
});
