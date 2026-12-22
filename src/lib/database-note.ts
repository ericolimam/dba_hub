/** Nota de um banco de dados, tal como a API a devolve. */
export interface DatabaseNote {
  id: string;
  databaseId: string;
  database: { id: string; name: string };
  content: string;
  createdAt: string;
  editedAt: string | null;
  createdBy: { id: string; name: string; photoId: string | null } | null;
  /** O utilizador atual pode editar e eliminar (dono da nota ou Administrador). */
  canManage: boolean;
}

export const NOTE_MAX_LENGTH = 4000;
