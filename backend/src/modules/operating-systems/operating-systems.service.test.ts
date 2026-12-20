import { beforeEach, describe, expect, it } from "vitest";
import { LIST_ALL, PNG_1X1, actorWith } from "../../test/helpers.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryDbmsRepository } from "../dbms/dbms.in-memory.js";
import { DbmsService } from "../dbms/dbms.service.js";
import { InMemoryImageRepository } from "../images/images.repository.js";
import { ImageService } from "../images/images.service.js";
import { InMemoryVendorRepository } from "../vendors/vendors.in-memory.js";
import { VendorService } from "../vendors/vendors.service.js";
import { InMemoryOperatingSystemRepository } from "./operating-systems.in-memory.js";
import { OperatingSystemService } from "./operating-systems.service.js";

const actor = actorWith();

describe("OperatingSystemService e DbmsService", () => {
  let vendors: InMemoryVendorRepository;
  let images: InMemoryImageRepository;
  let audit: InMemoryAuditRepository;
  let repository: InMemoryOperatingSystemRepository;
  let service: OperatingSystemService;
  let dbms: DbmsService;
  let microsoft: string;
  let redHat: string;

  beforeEach(async () => {
    vendors = new InMemoryVendorRepository();
    images = new InMemoryImageRepository();
    audit = new InMemoryAuditRepository();
    const imageService = new ImageService(images);
    const auditService = new AuditService(audit);
    const vendorService = new VendorService(vendors, imageService, auditService);
    repository = new InMemoryOperatingSystemRepository(vendors);
    service = new OperatingSystemService(repository, vendorService, imageService, auditService);
    dbms = new DbmsService(new InMemoryDbmsRepository(vendors), vendorService, imageService, auditService);
    microsoft = (await vendors.create({ name: "Microsoft", logoId: null, active: true }, actor.userId)).id;
    redHat = (await vendors.create({ name: "Red Hat", logoId: null, active: true }, actor.userId)).id;
  });

  const os = (overrides: Record<string, unknown> = {}) => ({
    name: "Windows Server",
    version: "2022",
    vendorId: microsoft,
    logoId: null,
    active: true,
    ...overrides,
  });

  it("nome + versão únicos (sem distinguir maiúsculas); a mesma família com outra versão é permitida", async () => {
    await service.create(actor, os());
    await expect(service.create(actor, os({ name: "WINDOWS SERVER" }))).rejects.toMatchObject({
      code: "OPERATING_SYSTEM_TAKEN",
    });
    const older = await service.create(actor, os({ version: "2019" }));
    await expect(service.update(actor, older.id, { version: "2022" })).rejects.toMatchObject({
      code: "OPERATING_SYSTEM_TAKEN",
    });
    expect(audit.entries[0]).toMatchObject({ action: "CREATE", entityLabel: "Windows Server 2022" });
  });

  it("pesquisa pelo fornecedor, filtra por fornecedor e ordena pelo nome do fornecedor", async () => {
    await service.create(actor, os());
    await service.create(actor, os({ name: "Red Hat Enterprise Linux", version: "9", vendorId: redHat }));
    expect((await service.list({ ...LIST_ALL, q: "red hat" })).data.map((item) => item.version)).toEqual(["9"]);
    expect((await service.list({ ...LIST_ALL, vendorId: microsoft })).total).toBe(1);
    expect(
      (await service.list({ ...LIST_ALL, sort: "vendor", order: "desc" })).data.map((item) => item.vendor.name),
    ).toEqual(["Red Hat", "Microsoft"]);
  });

  it("o fornecedor tem de existir e estar ativo quando é escolhido", async () => {
    await expect(service.create(actor, os({ vendorId: "00000000-0000-4000-8000-000000000000" }))).rejects.toMatchObject({
      code: "VENDOR_NOT_FOUND",
    });
    const created = await service.create(actor, os());
    await vendors.update(microsoft, { active: false });
    await expect(service.create(actor, os({ version: "2025" }))).rejects.toMatchObject({ code: "VENDOR_INACTIVE" });
    // O registo antigo continua editável com o fornecedor que já tinha
    await expect(service.update(actor, created.id, { vendorId: microsoft, version: "2022 R2" })).resolves.toMatchObject({
      version: "2022 R2",
    });
  });

  it("não elimina SO em uso e apaga o logótipo ao eliminar", async () => {
    const logo = await images.create({ data: PNG_1X1, mimeType: "image/png", createdById: actor.userId });
    const created = await service.create(actor, os({ logoId: logo.id }));
    repository.dependents.set(created.id, 1);
    await expect(service.remove(actor, created.id)).rejects.toMatchObject({ code: "OPERATING_SYSTEM_IN_USE" });
    repository.dependents.clear();
    await service.remove(actor, created.id);
    expect(await images.exists(logo.id)).toBe(false);
  });

  it("SGBD: fornecedor opcional, nome único e fornecedor removível", async () => {
    const postgres = await dbms.create(actor, { name: "PostgreSQL", vendorId: null, logoId: null, active: true });
    expect(postgres.vendor).toBeNull();
    await expect(dbms.create(actor, { name: "postgresql", vendorId: null, logoId: null, active: true })).rejects.toMatchObject({
      code: "DBMS_NAME_TAKEN",
    });
    const sqlServer = await dbms.create(actor, { name: "SQL Server", vendorId: microsoft, logoId: null, active: true });
    expect(sqlServer.vendor?.name).toBe("Microsoft");
    await expect(dbms.update(actor, sqlServer.id, { vendorId: null })).resolves.toMatchObject({ vendor: null });
    expect(audit.entries.at(-1)).toMatchObject({ action: "UPDATE", before: { vendorId: microsoft }, after: { vendorId: null } });
  });
});
