import type { InfraType } from "@prisma/client";
import { Errors } from "../../lib/errors.js";
import type {
  InfrastructureDatabase,
  InfrastructureRepository,
  InfrastructureScope,
} from "./infrastructure.repository.js";

type Ref = { id: string; name: string };

export interface InfrastructureServer extends Ref {
  ipAddress: string;
  infraType: InfraType;
  operatingSystem: InfrastructureDatabase["server"]["operatingSystem"];
  /** Bancos de dados do serviço (ou da aplicação) neste servidor: SGBD, versão e bases hospedadas. */
  databases: Pick<InfrastructureDatabase, "id" | "name" | "isBackup" | "dbms" | "currentDbmsVersion" | "hostedDatabases">[];
}

export interface InfrastructureMap {
  /** Diagrama de um serviço ou de uma aplicação (só as bases associadas à aplicação). */
  kind: InfrastructureScope["kind"];
  subject: Ref;
  /** Ambientes com servidores do serviço (ordenados pelo nome); servidores e bancos também pelo nome. */
  environments: (Ref & { color: string; servers: InfrastructureServer[] })[];
  totals: { environments: number; servers: number; databases: number; hostedDatabases: number };
}

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, "pt", { numeric: true, sensitivity: "base" });

export class InfrastructureService {
  constructor(private readonly repository: InfrastructureRepository) {}

  /** Servidores onde o serviço (ou a aplicação) tem bancos de dados ativos, agrupados por ambiente. */
  async map(scope: InfrastructureScope): Promise<InfrastructureMap> {
    const subject = await this.repository.findScope(scope);
    if (!subject) throw Errors.notFound(scope.kind === "service" ? "SERVICE_NOT_FOUND" : "APPLICATION_NOT_FOUND");

    const databases = await this.repository.databasesFor(scope);
    const environments = new Map<string, InfrastructureMap["environments"][number]>();
    const servers = new Map<string, InfrastructureServer>();

    for (const { server, ...database } of databases) {
      let environment = environments.get(server.environment.id);
      if (!environment) {
        environment = { ...server.environment, servers: [] };
        environments.set(server.environment.id, environment);
      }
      let node = servers.get(server.id);
      if (!node) {
        const { environment: _environment, ...rest } = server;
        node = { ...rest, databases: [] };
        servers.set(server.id, node);
        environment.servers.push(node);
      }
      node.databases.push(database);
    }

    const sorted = [...environments.values()].sort(byName);
    for (const environment of sorted) {
      environment.servers.sort(byName);
      for (const server of environment.servers) server.databases.sort(byName);
    }

    return {
      kind: scope.kind,
      subject,
      environments: sorted,
      totals: {
        environments: sorted.length,
        servers: servers.size,
        databases: databases.length,
        hostedDatabases: databases.reduce((sum, database) => sum + database.hostedDatabases.length, 0),
      },
    };
  }
}
