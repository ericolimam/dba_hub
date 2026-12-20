import { Errors } from "../../lib/errors.js";
import type { ListParams } from "../../lib/pagination.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { ImageService } from "../images/images.service.js";
import type { VendorInput, VendorRepository, VendorSort } from "./vendors.repository.js";

const MODULE = "vendors";

export class VendorService {
  constructor(
    private readonly repository: VendorRepository,
    private readonly images: ImageService,
    private readonly audit: AuditService,
  ) {}

  list(params: ListParams<VendorSort>) {
    return this.repository.list(params);
  }

  options() {
    return this.repository.options();
  }

  async get(id: string) {
    const vendor = await this.repository.findById(id);
    if (!vendor) throw Errors.notFound("VENDOR_NOT_FOUND");
    return vendor;
  }

  async create(actor: Actor, input: VendorInput) {
    await this.assertNameAvailable(input.name);
    await this.images.assertExists(input.logoId);
    const vendor = await this.repository.create(input, actor.userId);
    await this.audit.created(actor, MODULE, vendor, vendor.name);
    return vendor;
  }

  async update(actor: Actor, id: string, input: Partial<VendorInput>) {
    const before = await this.get(id);
    if (input.name !== undefined) await this.assertNameAvailable(input.name, id);
    if (input.logoId !== undefined) await this.images.assertExists(input.logoId);
    const vendor = await this.repository.update(id, input);
    if (input.logoId !== undefined) await this.images.release(before.logoId, vendor.logoId);
    await this.audit.updated(actor, MODULE, before, vendor, vendor.name);
    return vendor;
  }

  /** Só elimina fornecedores sem sistemas operacionais nem SGBDs; caso contrário, inativar. */
  async remove(actor: Actor, id: string) {
    const vendor = await this.get(id);
    if ((await this.repository.countDependents(id)) > 0) throw Errors.conflict("VENDOR_IN_USE");
    await this.repository.delete(id);
    await this.images.release(vendor.logoId, null);
    await this.audit.deleted(actor, MODULE, vendor, vendor.name);
  }

  /**
   * Fornecedor escolhido noutro cadastro (SO, SGBD): tem de existir e, se mudou, estar ativo
   * (um registo antigo com um fornecedor entretanto inativado continua editável).
   */
  async assertSelectable(id: string, previousId?: string | null) {
    const vendor = await this.repository.findById(id);
    if (!vendor) throw Errors.badRequest("VENDOR_NOT_FOUND");
    if (!vendor.active && id !== previousId) throw Errors.badRequest("VENDOR_INACTIVE");
  }

  private async assertNameAvailable(name: string, exceptId?: string) {
    const existing = await this.repository.findByName(name);
    if (existing && existing.id !== exceptId) throw Errors.conflict("VENDOR_NAME_TAKEN");
  }
}
