import type { Actor } from "../auth/auth.service.js";
import type { DashboardRepository } from "./dashboard.repository.js";

interface Count {
  count: number;
}

export interface DashboardStats {
  /** Só com `databases.view`. */
  databases: {
    total: number;
    hostedDatabases: number;
    byEnvironment: ({ id: string; name: string; color: string } & Count)[];
    byDbms: ({ id: string; name: string; logoId: string | null } & Count)[];
    /** Versões atuais do SGBD em uso (sem versão registada: `version` null). */
    dbmsVersions: ({ dbms: { id: string; name: string; logoId: string | null }; version: string | null } & Count)[];
  } | null;
  /** Só com `servers.view`. */
  servers: {
    total: number;
    cores: number;
    cloud: number;
    onPrem: number;
    byOperatingSystem: ({ id: string; name: string; version: string; logoId: string | null } & Count)[];
  } | null;
}

/** Agrupa por chave e conta; ordena do maior para o menor e, em empate, pelo nome. */
function countBy<T, K>(items: T[], key: (item: T) => string, value: (item: T) => K, label: (value: K) => string) {
  const groups = new Map<string, { value: K; count: number }>();
  for (const item of items) {
    const id = key(item);
    const group = groups.get(id);
    if (group) group.count += 1;
    else groups.set(id, { value: value(item), count: 1 });
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || label(a.value).localeCompare(label(b.value), undefined, { numeric: true }))
    .map(({ value: v, count }) => ({ ...v, count }));
}

/** Indicadores do catálogo (só registos ativos). Cada secção exige ver o módulo respetivo. */
export class DashboardService {
  constructor(private readonly repository: DashboardRepository) {}

  async stats(actor: Actor): Promise<DashboardStats> {
    const [databases, servers] = await Promise.all([
      actor.permissions.has("databases.view") ? this.databaseStats() : null,
      actor.permissions.has("servers.view") ? this.serverStats() : null,
    ]);
    return { databases, servers };
  }

  private async databaseStats(): Promise<NonNullable<DashboardStats["databases"]>> {
    const [facts, environments] = await Promise.all([this.repository.databaseFacts(), this.repository.environments()]);
    const byEnvironment = countBy(
      facts,
      (fact) => fact.environment.id,
      (fact) => fact.environment,
      (environment) => environment.name,
    );
    // Ambientes ativos sem bancos de dados também aparecem (com zero)
    for (const environment of environments) {
      if (!byEnvironment.some((item) => item.id === environment.id)) byEnvironment.push({ ...environment, count: 0 });
    }
    return {
      total: facts.length,
      hostedDatabases: facts.reduce((sum, fact) => sum + fact.hostedDatabaseCount, 0),
      byEnvironment,
      byDbms: countBy(
        facts,
        (fact) => fact.dbms.id,
        (fact) => fact.dbms,
        (dbms) => dbms.name,
      ),
      dbmsVersions: countBy(
        facts,
        (fact) => `${fact.dbms.id}|${fact.currentDbmsVersion ?? ""}`,
        (fact) => ({ dbms: fact.dbms, version: fact.currentDbmsVersion }),
        (item) => `${item.dbms.name} ${item.version ?? ""}`,
      ),
    };
  }

  private async serverStats(): Promise<NonNullable<DashboardStats["servers"]>> {
    const facts = await this.repository.serverFacts();
    return {
      total: facts.length,
      cores: facts.reduce((sum, fact) => sum + fact.cpuCount * fact.coresPerSocket, 0),
      cloud: facts.filter((fact) => fact.infraType === "CLOUD").length,
      onPrem: facts.filter((fact) => fact.infraType === "ON_PREM").length,
      byOperatingSystem: countBy(
        facts,
        (fact) => fact.operatingSystem.id,
        (fact) => fact.operatingSystem,
        (os) => `${os.name} ${os.version}`,
      ),
    };
  }
}
