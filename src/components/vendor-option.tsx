import { EntityLogo } from "@/components/entity-logo";

/** Fornecedor tal como `GET /vendors/options` o devolve. */
export interface VendorOptionData {
  id: string;
  name: string;
  logoId: string | null;
  active: boolean;
}

/** Fornecedor com o logótipo, nos selects e nas colunas de SO e SGBD. */
export function VendorOption({ vendor }: { vendor: Pick<VendorOptionData, "name" | "logoId"> }) {
  return (
    <span className="inline-flex items-center gap-2">
      <EntityLogo name={vendor.name} logoId={vendor.logoId} className="size-5 text-[8px]" />
      {vendor.name}
    </span>
  );
}
