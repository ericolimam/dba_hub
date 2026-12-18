import { beforeEach, describe, expect, it } from "vitest";
import { LIST_ALL, PNG_1X1, actorWith } from "../../test/helpers.js";
import { InMemoryAuditRepository } from "../audit/audit.repository.js";
import { AuditService } from "../audit/audit.service.js";
import { InMemoryImageRepository } from "../images/images.repository.js";
import { ImageService } from "../images/images.service.js";
import { InMemoryVendorRepository } from "./vendors.in-memory.js";
import { VendorService } from "./vendors.service.js";

const actor = actorWith();
const base = { logoId: null, active: true };

describe("VendorService", () => {
  let repository: InMemoryVendorRepository;
  let images: InMemoryImageRepository;
  let audit: InMemoryAuditRepository;
  let imageService: ImageService;
  let service: VendorService;

  beforeEach(() => {
    repository = new InMemoryVendorRepository();
    images = new InMemoryImageRepository();
    audit = new InMemoryAuditRepository();
    imageService = new ImageService(images);
    service = new VendorService(repository, imageService, new AuditService(audit));
  });

  it("cria, pesquisa, filtra por estado e ordena", async () => {
    await service.create(actor, { ...base, name: "Oracle" });
    await service.create(actor, { ...base, name: "Microsoft", active: false });

    expect((await service.list({ ...LIST_ALL, q: "orac" })).data.map((v) => v.name)).toEqual(["Oracle"]);
    expect((await service.list({ ...LIST_ALL, active: false })).data.map((v) => v.name)).toEqual(["Microsoft"]);
    expect((await service.list({ ...LIST_ALL, sort: "name", order: "desc" })).data.map((v) => v.name)).toEqual([
      "Oracle",
      "Microsoft",
    ]);
  });

  it("guarda o utilizador de cadastro", async () => {
    const vendor = await service.create(actor, { ...base, name: "Oracle" });
    expect(vendor.createdBy?.id).toBe(actor.userId);
  });

  it("impede nomes repetidos sem distinguir maiúsculas", async () => {
    const oracle = await service.create(actor, { ...base, name: "Oracle" });
    await expect(service.create(actor, { ...base, name: "ORACLE" })).rejects.toMatchObject({
      code: "VENDOR_NAME_TAKEN",
    });
    const other = await service.create(actor, { ...base, name: "IBM" });
    await expect(service.update(actor, other.id, { name: "oracle" })).rejects.toMatchObject({
      code: "VENDOR_NAME_TAKEN",
    });
    // Renomear para o próprio nome (outra capitalização) é permitido
    await expect(service.update(actor, oracle.id, { name: "ORACLE" })).resolves.toMatchObject({ name: "ORACLE" });
  });

  it("valida o logótipo e apaga o anterior quando é trocado ou removido", async () => {
    await expect(
      service.create(actor, { ...base, name: "Oracle", logoId: "00000000-0000-4000-8000-000000000000" }),
    ).rejects.toMatchObject({ code: "IMAGE_NOT_FOUND" });

    const first = await imageService.upload(actor, PNG_1X1);
    const second = await imageService.upload(actor, PNG_1X1);
    const vendor = await service.create(actor, { ...base, name: "Oracle", logoId: first.id });

    await service.update(actor, vendor.id, { logoId: second.id });
    expect(images.items.has(first.id)).toBe(false);
    expect(images.items.has(second.id)).toBe(true);

    await service.update(actor, vendor.id, { name: "Oracle Corp." });
    expect(images.items.has(second.id)).toBe(true);

    await service.update(actor, vendor.id, { logoId: null });
    expect(images.items.size).toBe(0);
  });

  it("não elimina fornecedores em uso e apaga o logótipo ao eliminar", async () => {
    const logo = await imageService.upload(actor, PNG_1X1);
    const vendor = await service.create(actor, { ...base, name: "Oracle", logoId: logo.id });
    repository.dependents.set(vendor.id, 2);
    await expect(service.remove(actor, vendor.id)).rejects.toMatchObject({ code: "VENDOR_IN_USE" });

    repository.dependents.delete(vendor.id);
    await service.remove(actor, vendor.id);
    expect((await service.list(LIST_ALL)).total).toBe(0);
    expect(images.items.size).toBe(0);
    await expect(service.get(vendor.id)).rejects.toMatchObject({ code: "VENDOR_NOT_FOUND" });
  });

  it("regista criação, alteração (só os campos alterados) e eliminação na auditoria", async () => {
    const vendor = await service.create(actor, { ...base, name: "Oracle" });
    await service.update(actor, vendor.id, { name: "Oracle", active: true }); // sem alterações: não regista
    await service.update(actor, vendor.id, { active: false });
    await service.remove(actor, vendor.id);

    expect(audit.entries.map((entry) => entry.action)).toEqual(["CREATE", "UPDATE", "DELETE"]);
    expect(audit.entries.every((entry) => entry.module === "vendors" && entry.entityId === vendor.id)).toBe(true);
    expect(audit.entries[1]).toMatchObject({
      userName: actor.name,
      entityLabel: "Oracle",
      before: { active: true },
      after: { active: false },
    });
  });
});
