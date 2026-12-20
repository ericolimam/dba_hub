import { Errors } from "../../lib/errors.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { ImageService } from "../images/images.service.js";
import type { VendorService } from "../vendors/vendors.service.js";
import type {
  OperatingSystem,
  OperatingSystemInput,
  OperatingSystemListParams,
  OperatingSystemRepository,
} from "./operating-systems.repository.js";

const MODULE = "operatingSystems";

/** Nome legível na auditoria e nas mensagens: "Windows Server 2022". */
export const operatingSystemLabel = (os: Pick<OperatingSystem, "name" | "version">) => `${os.name} ${os.version}`;

export class OperatingSystemService {
  constructor(
    private readonly repository: OperatingSystemRepository,
    private readonly vendors: VendorService,
    private readonly images: ImageService,
    private readonly audit: AuditService,
  ) {}

  list(params: OperatingSystemListParams) {
    return this.repository.list(params);
  }

  options() {
    return this.repository.options();
  }

  async get(id: string) {
    const os = await this.repository.findById(id);
    if (!os) throw Errors.notFound("OPERATING_SYSTEM_NOT_FOUND");
    return os;
  }

  /**
   * Garante que o SO pode ser escolhido noutro registo: tem de existir e estar ativo,
   * exceto se já era o escolhido (os registos antigos continuam editáveis).
   */
  async assertSelectable(id: string, previousId?: string | null) {
    const os = await this.repository.findById(id);
    if (!os) throw Errors.badRequest("OPERATING_SYSTEM_NOT_FOUND");
    if (!os.active && id !== previousId) throw Errors.badRequest("OPERATING_SYSTEM_INACTIVE");
  }

  async create(actor: Actor, input: OperatingSystemInput) {
    await this.assertAvailable(input.name, input.version);
    await this.vendors.assertSelectable(input.vendorId);
    await this.images.assertExists(input.logoId);
    const os = await this.repository.create(input, actor.userId);
    await this.audit.created(actor, MODULE, os, operatingSystemLabel(os));
    return os;
  }

  async update(actor: Actor, id: string, input: Partial<OperatingSystemInput>) {
    const before = await this.get(id);
    if (input.name !== undefined || input.version !== undefined) {
      await this.assertAvailable(input.name ?? before.name, input.version ?? before.version, id);
    }
    if (input.vendorId !== undefined) await this.vendors.assertSelectable(input.vendorId, before.vendorId);
    if (input.logoId !== undefined) await this.images.assertExists(input.logoId);
    const os = await this.repository.update(id, input);
    if (input.logoId !== undefined) await this.images.release(before.logoId, os.logoId);
    await this.audit.updated(actor, MODULE, before, os, operatingSystemLabel(os));
    return os;
  }

  /** Só elimina SO sem servidores nem históricos de bancos de dados; caso contrário, inativar. */
  async remove(actor: Actor, id: string) {
    const os = await this.get(id);
    if ((await this.repository.countDependents(id)) > 0) throw Errors.conflict("OPERATING_SYSTEM_IN_USE");
    await this.repository.delete(id);
    await this.images.release(os.logoId, null);
    await this.audit.deleted(actor, MODULE, os, operatingSystemLabel(os));
  }

  private async assertAvailable(name: string, version: string, exceptId?: string) {
    const existing = await this.repository.findByNameAndVersion(name, version);
    if (existing && existing.id !== exceptId) throw Errors.conflict("OPERATING_SYSTEM_TAKEN");
  }
}
