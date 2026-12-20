import { Errors } from "../../lib/errors.js";
import type { ListParams } from "../../lib/pagination.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { ServiceInput, ServiceRepository, ServiceSort } from "./services.repository.js";

const MODULE = "services";

export class ServiceService {
  constructor(
    private readonly repository: ServiceRepository,
    private readonly audit: AuditService,
  ) {}

  list(params: ListParams<ServiceSort>) {
    return this.repository.list(params);
  }

  options() {
    return this.repository.options();
  }

  async get(id: string) {
    const service = await this.repository.findById(id);
    if (!service) throw Errors.notFound("SERVICE_NOT_FOUND");
    return service;
  }

  /**
   * Garante que o serviço pode ser escolhido noutro registo: tem de existir e estar ativo,
   * exceto se já era o escolhido (os registos antigos continuam editáveis).
   */
  async assertSelectable(id: string, previousId?: string | null) {
    const service = await this.repository.findById(id);
    if (!service) throw Errors.badRequest("SERVICE_NOT_FOUND");
    if (!service.active && id !== previousId) throw Errors.badRequest("SERVICE_INACTIVE");
  }

  async create(actor: Actor, input: ServiceInput) {
    await this.assertNameAvailable(input.name);
    const service = await this.repository.create(input, actor.userId);
    await this.audit.created(actor, MODULE, service, service.name);
    return service;
  }

  async update(actor: Actor, id: string, input: Partial<ServiceInput>) {
    const before = await this.get(id);
    if (input.name !== undefined) await this.assertNameAvailable(input.name, id);
    const service = await this.repository.update(id, input);
    await this.audit.updated(actor, MODULE, before, service, service.name);
    return service;
  }

  /** Só elimina serviços sem bancos de dados; caso contrário, inativar. */
  async remove(actor: Actor, id: string) {
    const service = await this.get(id);
    if ((await this.repository.countDependents(id)) > 0) throw Errors.conflict("SERVICE_IN_USE");
    await this.repository.delete(id);
    await this.audit.deleted(actor, MODULE, service, service.name);
  }

  private async assertNameAvailable(name: string, exceptId?: string) {
    const existing = await this.repository.findByName(name);
    if (existing && existing.id !== exceptId) throw Errors.conflict("SERVICE_NAME_TAKEN");
  }
}
