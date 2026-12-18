/**
 * Dados iniciais (idempotente: pode correr várias vezes).
 * - Perfil "Administrador" (sistema, acesso total) e "Consulta" (só leitura)
 * - Utilizador admin@dbahub.local com a password de SEED_ADMIN_PASSWORD
 * - Ambientes, fornecedores, sistemas operacionais, SGBDs e serviços de exemplo
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password.js";
import { MODULES, fullAccess } from "../src/shared/modules.js";

const prisma = new PrismaClient();

async function main() {
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password || password.length < 8) throw new Error("Defina SEED_ADMIN_PASSWORD (mín. 8 caracteres) em backend/.env");

  const admin = await prisma.profile.upsert({
    where: { name: "Administrador" },
    update: { isSystem: true, active: true },
    create: { name: "Administrador", description: "Acesso total ao sistema", isSystem: true },
  });
  for (const permission of fullAccess()) {
    await prisma.profilePermission.upsert({
      where: { profileId_module: { profileId: admin.id, module: permission.module } },
      update: permission,
      create: { profileId: admin.id, ...permission },
    });
  }

  const readOnly = await prisma.profile.upsert({
    where: { name: "Consulta" },
    update: {},
    create: { name: "Consulta", description: "Apenas leitura dos cadastros operacionais" },
  });
  const operational = MODULES.filter((module) => !["users", "profiles", "audit"].includes(module));
  for (const module of operational) {
    await prisma.profilePermission.upsert({
      where: { profileId_module: { profileId: readOnly.id, module } },
      update: {},
      create: { profileId: readOnly.id, module, canView: true },
    });
  }

  await prisma.user.upsert({
    where: { email: "admin@dbahub.local" },
    update: {},
    create: {
      name: "Administrador",
      email: "admin@dbahub.local",
      passwordHash: await hashPassword(password),
      profileId: admin.id,
    },
  });

  const environments = [
    { name: "Produção", color: "#dc2626" },
    { name: "Homologação", color: "#f59e0b" },
    { name: "Desenvolvimento", color: "#16a34a" },
  ];
  for (const environment of environments) {
    await prisma.environment.upsert({ where: { name: environment.name }, update: {}, create: environment });
  }

  const vendorNames = ["Microsoft", "Oracle", "PostgreSQL Global Development Group", "Red Hat", "Canonical", "MongoDB Inc."];
  const vendors = new Map<string, string>();
  for (const name of vendorNames) {
    const vendor = await prisma.vendor.upsert({ where: { name }, update: {}, create: { name } });
    vendors.set(name, vendor.id);
  }

  const operatingSystems = [
    { name: "Windows Server", version: "2022", vendor: "Microsoft" },
    { name: "Windows Server", version: "2019", vendor: "Microsoft" },
    { name: "Red Hat Enterprise Linux", version: "9", vendor: "Red Hat" },
    { name: "Ubuntu Server", version: "24.04 LTS", vendor: "Canonical" },
    { name: "Oracle Linux", version: "8", vendor: "Oracle" },
  ];
  for (const os of operatingSystems) {
    await prisma.operatingSystem.upsert({
      where: { name_version: { name: os.name, version: os.version } },
      update: {},
      create: { name: os.name, version: os.version, vendorId: vendors.get(os.vendor)! },
    });
  }

  const dbms = [
    { name: "SQL Server", vendor: "Microsoft" },
    { name: "Oracle Database", vendor: "Oracle" },
    { name: "PostgreSQL", vendor: "PostgreSQL Global Development Group" },
    { name: "MySQL", vendor: "Oracle" },
    { name: "MongoDB", vendor: "MongoDB Inc." },
  ];
  for (const item of dbms) {
    await prisma.dbms.upsert({
      where: { name: item.name },
      update: {},
      create: { name: item.name, vendorId: vendors.get(item.vendor)! },
    });
  }

  const services = ["SQL Server Agent", "Replicação", "Always On", "Backup", "Monitorização", "Data Guard", "Reporting Services"];
  for (const name of services) {
    await prisma.service.upsert({ where: { name }, update: {}, create: { name } });
  }

  console.log("Seed concluído. Login: admin@dbahub.local / SEED_ADMIN_PASSWORD");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
