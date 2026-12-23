import type { PrismaClient } from "@prisma/client";
import type { AppDeps } from "./app.js";
import { PrismaAuditRepository } from "./modules/audit/audit.repository.js";
import { PrismaAuthRepository } from "./modules/auth/auth.repository.js";
import { PrismaImageRepository } from "./modules/images/images.repository.js";
import { PrismaProfileRepository } from "./modules/profiles/profiles.repository.js";
import { PrismaUserRepository } from "./modules/users/users.repository.js";
import { PrismaEnvironmentRepository } from "./modules/environments/environments.repository.js";
import { PrismaServiceRepository } from "./modules/services/services.repository.js";
import { PrismaApplicationRepository } from "./modules/applications/applications.repository.js";
import { PrismaOperatingSystemRepository } from "./modules/operating-systems/operating-systems.repository.js";
import { PrismaDbmsRepository } from "./modules/dbms/dbms.repository.js";
import { PrismaServerRepository } from "./modules/servers/servers.repository.js";
import { PrismaDatabaseRepository } from "./modules/databases/databases.repository.js";
import { PrismaDashboardRepository } from "./modules/dashboard/dashboard.repository.js";
import { PrismaInfrastructureRepository } from "./modules/infrastructure/infrastructure.repository.js";
import { PrismaNoteRepository } from "./modules/notes/notes.repository.js";
import { PrismaPreferenceRepository } from "./modules/preferences/preferences.repository.js";
import { PrismaVendorRepository } from "./modules/vendors/vendors.repository.js";

/** Dependências reais (PostgreSQL via Prisma). */
export function createPrismaDeps(prisma: PrismaClient): AppDeps {
  return {
    authRepository: new PrismaAuthRepository(prisma),
    auditRepository: new PrismaAuditRepository(prisma),
    imageRepository: new PrismaImageRepository(prisma),
    vendorRepository: new PrismaVendorRepository(prisma),
    profileRepository: new PrismaProfileRepository(prisma),
    userRepository: new PrismaUserRepository(prisma),
    environmentRepository: new PrismaEnvironmentRepository(prisma),
    serviceRepository: new PrismaServiceRepository(prisma),
    applicationRepository: new PrismaApplicationRepository(prisma),
    operatingSystemRepository: new PrismaOperatingSystemRepository(prisma),
    dbmsRepository: new PrismaDbmsRepository(prisma),
    serverRepository: new PrismaServerRepository(prisma),
    databaseRepository: new PrismaDatabaseRepository(prisma),
    noteRepository: new PrismaNoteRepository(prisma),
    dashboardRepository: new PrismaDashboardRepository(prisma),
    infrastructureRepository: new PrismaInfrastructureRepository(prisma),
    preferenceRepository: new PrismaPreferenceRepository(prisma),
    checkDatabase: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
    onClose: () => prisma.$disconnect(),
  };
}
