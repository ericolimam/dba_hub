import { Errors } from "../../lib/errors.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { EnvironmentService } from "../environments/environments.service.js";
import type { OperatingSystemService } from "../operating-systems/operating-systems.service.js";
import type { ServerInput, ServerListParams, ServerRepository } from "./servers.repository.js";

const MODULE = "servers";

export class ServerService {
  constructor(
    private readonly repository: ServerRepository,
    private readonly environments: EnvironmentService,
    private readonly operatingSystems: OperatingSystemService,
    private readonly audit: AuditService,
  ) {}

  list(params: ServerListParams) {
    return this.repository.list(params);
  }

  options() {
    return this.repository.options();
  }

  async get(id: string) {
    const server = await this.repository.findById(id);
    if (!server) throw Errors.notFound("SERVER_NOT_FOUND");
    return server;
  }

  /** Para os bancos de dados: o servidor tem de existir e estar ativo (exceto se já era o escolhido). */
  async assertSelectable(id: string, previousId?: string | null) {
    const server = await this.repository.findById(id);
    if (!server) throw Errors.badRequest("SERVER_NOT_FOUND");
    if (!server.active && id !== previousId) throw Errors.badRequest("SERVER_INACTIVE");
  }

  async create(actor: Actor, input: ServerInput) {
    await this.assertNameAvailable(input.name);
    await this.environments.assertSelectable(input.environmentId);
    await this.operatingSystems.assertSelectable(input.operatingSystemId);
    const server = await this.repository.create(input, actor.userId);
    await this.audit.created(actor, MODULE, server, server.name);
    return server;
  }

  async update(actor: Actor, id: string, input: Partial<ServerInput>) {
    const before = await this.get(id);
    if (input.name !== undefined) await this.assertNameAvailable(input.name, id);
    if (input.environmentId !== undefined) {
      await this.environments.assertSelectable(input.environmentId, before.environmentId);
    }
    if (input.operatingSystemId !== undefined) {
      await this.operatingSystems.assertSelectable(input.operatingSystemId, before.operatingSystemId);
    }
    const server = await this.repository.update(id, input);
    await this.audit.updated(actor, MODULE, before, server, server.name);
    return server;
  }

  /** Só elimina servidores sem bancos de dados; caso contrário, inativar. */
  async remove(actor: Actor, id: string) {
    const server = await this.get(id);
    if (server.databaseCount > 0) throw Errors.conflict("SERVER_IN_USE");
    await this.repository.delete(id);
    await this.audit.deleted(actor, MODULE, server, server.name);
  }

  private async assertNameAvailable(name: string, exceptId?: string) {
    const existing = await this.repository.findByName(name);
    if (existing && existing.id !== exceptId) throw Errors.conflict("SERVER_NAME_TAKEN");
  }
}
