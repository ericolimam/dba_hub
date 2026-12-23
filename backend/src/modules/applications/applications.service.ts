import { Errors } from "../../lib/errors.js";
import type { ListParams } from "../../lib/pagination.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { ApplicationInput, ApplicationRepository, ApplicationSort } from "./applications.repository.js";

const MODULE = "applications";

export class ApplicationService {
  constructor(
    private readonly repository: ApplicationRepository,
    private readonly audit: AuditService,
  ) {}

  list(params: ListParams<ApplicationSort>) {
    return this.repository.list(params);
  }

  options() {
    return this.repository.options();
  }

  async get(id: string) {
    const application = await this.repository.findById(id);
    if (!application) throw Errors.notFound("APPLICATION_NOT_FOUND");
    return application;
  }

  /**
   * Garante que a aplicação pode ser escolhida noutro registo: tem de existir e estar ativa,
   * exceto se já era a escolhida (os registos antigos continuam editáveis).
   */
  async assertSelectable(id: string, previousId?: string | null) {
    const application = await this.repository.findById(id);
    if (!application) throw Errors.badRequest("APPLICATION_NOT_FOUND");
    if (!application.active && id !== previousId) throw Errors.badRequest("APPLICATION_INACTIVE");
  }

  async create(actor: Actor, input: ApplicationInput) {
    await this.assertNameAvailable(input.name);
    const application = await this.repository.create(input, actor.userId);
    await this.audit.created(actor, MODULE, application, application.name);
    return application;
  }

  async update(actor: Actor, id: string, input: Partial<ApplicationInput>) {
    const before = await this.get(id);
    if (input.name !== undefined) await this.assertNameAvailable(input.name, id);
    const application = await this.repository.update(id, input);
    await this.audit.updated(actor, MODULE, before, application, application.name);
    return application;
  }

  /** Só elimina aplicações sem bases de dados associadas; caso contrário, inativar. */
  async remove(actor: Actor, id: string) {
    const application = await this.get(id);
    if ((await this.repository.countDependents(id)) > 0) throw Errors.conflict("APPLICATION_IN_USE");
    await this.repository.delete(id);
    await this.audit.deleted(actor, MODULE, application, application.name);
  }

  private async assertNameAvailable(name: string, exceptId?: string) {
    const existing = await this.repository.findByName(name);
    if (existing && existing.id !== exceptId) throw Errors.conflict("APPLICATION_NAME_TAKEN");
  }
}
