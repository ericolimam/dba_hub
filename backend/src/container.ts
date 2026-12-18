import type { PrismaClient } from "@prisma/client";
import type { AppDeps } from "./app.js";
import { PrismaAuditRepository } from "./modules/audit/audit.repository.js";
import { PrismaAuthRepository } from "./modules/auth/auth.repository.js";
import { PrismaImageRepository } from "./modules/images/images.repository.js";
import { PrismaVendorRepository } from "./modules/vendors/vendors.repository.js";

/** Dependências reais (PostgreSQL via Prisma). */
export function createPrismaDeps(prisma: PrismaClient): AppDeps {
  return {
    authRepository: new PrismaAuthRepository(prisma),
    auditRepository: new PrismaAuditRepository(prisma),
    imageRepository: new PrismaImageRepository(prisma),
    vendorRepository: new PrismaVendorRepository(prisma),
    checkDatabase: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
    onClose: () => prisma.$disconnect(),
  };
}
