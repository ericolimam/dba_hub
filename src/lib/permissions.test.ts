import { describe, expect, it } from "vitest";
import { MODULES } from "./session-user";
import { appliesTo, fullMatrix, grantedModules, setFlag } from "./permissions";

describe("matriz de permissões", () => {
  it("completa os módulos em falta, pela ordem do backend", () => {
    const rows = fullMatrix([{ module: "servers", canView: true, canCreate: false, canEdit: false, canDelete: false }]);
    expect(rows).toHaveLength(MODULES.length);
    expect(rows[0]?.module).toBe("environments");
    expect(grantedModules(rows).map((row) => row.module)).toEqual(["servers"]);
  });

  it("incluir, editar ou excluir marcam ver; desmarcar ver limpa tudo", () => {
    const [row] = fullMatrix();
    const edit = setFlag(row!, "canEdit", true);
    expect(edit).toMatchObject({ canView: true, canEdit: true });
    expect(setFlag(edit, "canEdit", false)).toMatchObject({ canView: true, canEdit: false });
    expect(setFlag(setFlag(edit, "canDelete", true), "canView", false)).toMatchObject({
      canView: false,
      canEdit: false,
      canDelete: false,
    });
  });

  it("módulos só de consulta (infraestrutura) só têm ver", () => {
    const row = fullMatrix().find((candidate) => candidate.module === "infrastructure")!;
    expect(appliesTo("infrastructure", "canView")).toBe(true);
    expect(appliesTo("infrastructure", "canEdit")).toBe(false);
    expect(setFlag(row, "canEdit", true)).toEqual(row);
    expect(setFlag(row, "canView", true)).toMatchObject({ canView: true, canCreate: false });
  });
});
