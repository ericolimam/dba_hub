import { Errors } from "../../lib/errors.js";
import type { ListParams } from "../../lib/pagination.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { EnvironmentInput, EnvironmentRepository, EnvironmentSort } from "./environments.repository.js";

const MODULE = "environments";

export class EnvironmentService {
  constructor(
    private readonly repository: EnvironmentRepository,
    private readonly audit: AuditService,
  ) {}

  list(params: ListParams<EnvironmentSort>) {
    return this.repository.list(params);
  }

  options() {
    return this.repository.options();
  }

  async get(id: string) {
    const environment = await this.repository.findById(id);
    if (!environment) throw Errors.notFound("ENVIRONMENT_NOT_FOUND");
    return environment;
  }

  /**
   * Garante que o ambiente pode ser escolhido noutro registo: tem de existir e estar ativo,
   * exceto se já era o escolhido (os registos antigos continuam editáveis).
   */
  async assertSelectable(id: string, previousId?: string | null) {
    const environment = await this.repository.findById(id);
    if (!environment) throw Errors.badRequest("ENVIRONMENT_NOT_FOUND");
    if (!environment.active && id !== previousId) throw Errors.badRequest("ENVIRONMENT_INACTIVE");
  }

  async create(actor: Actor, input: EnvironmentInput) {
    await this.assertNameAvailable(input.name);
    const environment = await this.repository.create(input, actor.userId);
    await this.audit.created(actor, MODULE, environment, environment.name);
    return environment;
  }

  async update(actor: Actor, id: string, input: Partial<EnvironmentInput>) {
    const before = await this.get(id);
    if (input.name !== undefined) await this.assertNameAvailable(input.name, id);
    const environment = await this.repository.update(id, input);
    await this.audit.updated(actor, MODULE, before, environment, environment.name);
    return environment;
  }

  /** Só elimina ambientes sem servidores; caso contrário, inativar. */
  async remove(actor: Actor, id: string) {
    const environment = await this.get(id);
    if ((await this.repository.countDependents(id)) > 0) throw Errors.conflict("ENVIRONMENT_IN_USE");
    await this.repository.delete(id);
    await this.audit.deleted(actor, MODULE, environment, environment.name);
  }

  private async assertNameAvailable(name: string, exceptId?: string) {
    const existing = await this.repository.findByName(name);
    if (existing && existing.id !== exceptId) throw Errors.conflict("ENVIRONMENT_NAME_TAKEN");
  }
}
