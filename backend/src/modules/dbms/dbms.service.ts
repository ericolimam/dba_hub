import { Errors } from "../../lib/errors.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { ImageService } from "../images/images.service.js";
import type { VendorService } from "../vendors/vendors.service.js";
import type { DbmsInput, DbmsListParams, DbmsRepository } from "./dbms.repository.js";

const MODULE = "dbms";

export class DbmsService {
  constructor(
    private readonly repository: DbmsRepository,
    private readonly vendors: VendorService,
    private readonly images: ImageService,
    private readonly audit: AuditService,
  ) {}

  list(params: DbmsListParams) {
    return this.repository.list(params);
  }

  options() {
    return this.repository.options();
  }

  async get(id: string) {
    const dbms = await this.repository.findById(id);
    if (!dbms) throw Errors.notFound("DBMS_NOT_FOUND");
    return dbms;
  }

  /**
   * Garante que o SGBD pode ser escolhido noutro registo: tem de existir e estar ativo,
   * exceto se já era o escolhido (os registos antigos continuam editáveis).
   */
  async assertSelectable(id: string, previousId?: string | null) {
    const dbms = await this.repository.findById(id);
    if (!dbms) throw Errors.badRequest("DBMS_NOT_FOUND");
    if (!dbms.active && id !== previousId) throw Errors.badRequest("DBMS_INACTIVE");
  }

  async create(actor: Actor, input: DbmsInput) {
    await this.assertNameAvailable(input.name);
    if (input.vendorId) await this.vendors.assertSelectable(input.vendorId);
    await this.images.assertExists(input.logoId);
    const dbms = await this.repository.create(input, actor.userId);
    await this.audit.created(actor, MODULE, dbms, dbms.name);
    return dbms;
  }

  async update(actor: Actor, id: string, input: Partial<DbmsInput>) {
    const before = await this.get(id);
    if (input.name !== undefined) await this.assertNameAvailable(input.name, id);
    if (input.vendorId) await this.vendors.assertSelectable(input.vendorId, before.vendorId);
    if (input.logoId !== undefined) await this.images.assertExists(input.logoId);
    const dbms = await this.repository.update(id, input);
    if (input.logoId !== undefined) await this.images.release(before.logoId, dbms.logoId);
    await this.audit.updated(actor, MODULE, before, dbms, dbms.name);
    return dbms;
  }

  /** Só elimina SGBD sem bancos de dados; caso contrário, inativar. */
  async remove(actor: Actor, id: string) {
    const dbms = await this.get(id);
    if ((await this.repository.countDependents(id)) > 0) throw Errors.conflict("DBMS_IN_USE");
    await this.repository.delete(id);
    await this.images.release(dbms.logoId, null);
    await this.audit.deleted(actor, MODULE, dbms, dbms.name);
  }

  private async assertNameAvailable(name: string, exceptId?: string) {
    const existing = await this.repository.findByName(name);
    if (existing && existing.id !== exceptId) throw Errors.conflict("DBMS_NAME_TAKEN");
  }
}
