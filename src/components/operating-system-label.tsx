import { EntityLogo } from "@/components/entity-logo";

/** SO tal como `GET /operating-systems/options` o devolve. */
export interface OperatingSystemOptionData {
  id: string;
  name: string;
  version: string;
  logoId: string | null;
  active: boolean;
}

/** SO com o logótipo e a versão ("Windows Server 2022"), nas listas e nos selects. */
export function OperatingSystemLabel({
  os,
}: {
  os: Pick<OperatingSystemOptionData, "name" | "version" | "logoId">;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      <EntityLogo name={os.name} logoId={os.logoId} className="size-5 text-[8px]" />
      <span className="truncate">
        {os.name} <span className="text-muted-foreground">{os.version}</span>
      </span>
    </span>
  );
}
